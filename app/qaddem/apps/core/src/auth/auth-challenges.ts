import { BadRequestException, ConflictException, HttpException, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { AuthChallengeStatus, GoogleConfirmInput, RegistrationInput, ResetPasswordInput, SessionIdentity } from "@qaddem/contracts";
import { Database } from "../database";
import { Prisma, type AuthChallenge } from "../generated/prisma/client";
import type { GoogleIdentity } from "./google";
import { LocalMail, requireLocalBeta } from "./local-mail";
import { hashPassword, verifyPassword } from "./password";
import { authCookie, publicOrigin, readTokenCookie, RequestContext, tokenHash, writeSession } from "./session";

const lifetime = 15 * 60;
const cookieName = publicOrigin.startsWith("https:") ? "__Host-qaddem-challenge" : "qaddem-challenge";
const maxAttempts = 5;
const maxSends = 3;
const resendDelay = 30_000;
const ownerSelect = { id: true, email: true } as const;
const codeHash = (token: string, code: string) => createHmac("sha256", token).update(code).digest("hex");
const invalidChallenge = () => new UnauthorizedException("The code or request is invalid or expired. Start again or check your code.");
type ChallengeInput = Pick<AuthChallenge, "kind" | "email"> &
  Partial<Pick<AuthChallenge, "passwordHash" | "googleSubject" | "requiresEmailCode">>;
type SignedIn = { owner: SessionIdentity; cookie: string };

export const challengeCookie = (value: string, age = lifetime) => authCookie(cookieName, value, age);

@Injectable()
export class AuthChallenges {
  constructor(private readonly db: Database, private readonly mail: LocalMail) {}

  private getToken(request: RequestContext) {
    requireLocalBeta();
    const token = readTokenCookie(request, cookieName);
    if (!token) throw invalidChallenge();
    return token;
  }

  private async read(token: string) {
    const challenge = await this.db.authChallenge.findUnique({ where: { tokenHash: tokenHash(token) } });
    if (!challenge || challenge.expiresAt <= new Date() || challenge.attempts >= maxAttempts) throw invalidChallenge();
    return challenge;
  }

  async status(request: RequestContext): Promise<AuthChallengeStatus> {
    const { kind, email, requiresEmailCode } = await this.read(this.getToken(request));
    return { kind, email, requiresEmailCode };
  }

  private async start(input: ChallengeInput, request: RequestContext) {
    requireLocalBeta();
    const token = randomBytes(32).toString("hex");
    const previous = readTokenCookie(request, cookieName);
    const now = new Date();
    const [, challenge] = await this.db.$transaction([
      this.db.authChallenge.deleteMany({ where: { OR: [
        { expiresAt: { lte: now } },
        ...(previous ? [{ tokenHash: tokenHash(previous) }] : []),
      ] } }),
      this.db.authChallenge.create({ data: { ...input, tokenHash: tokenHash(token),
        expiresAt: new Date(now.getTime() + lifetime * 1000),
      } }),
    ]);
    return { token, challenge };
  }

  private async send(challenge: AuthChallenge, token: string, kind = challenge.kind) {
    const now = new Date();
    if (challenge.sends >= maxSends || (challenge.sentAt && now.getTime() - challenge.sentAt.getTime() < resendDelay)) {
      throw new HttpException("Please wait before requesting another code.", 429);
    }
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const updated = await this.db.authChallenge.updateMany({
      where: { tokenHash: challenge.tokenHash, expiresAt: { gt: now }, attempts: { lt: maxAttempts },
        kind: challenge.kind, sends: challenge.sends },
      data: { kind, codeDigest: codeHash(token, code), sends: { increment: 1 }, sentAt: now },
    });
    if (!updated.count) throw invalidChallenge();

    const recovery = kind === "RESET";
    try {
      if (recovery ? Boolean(challenge.passwordHash) :
        kind !== "REGISTER" || !await this.db.owner.findUnique({ where: { email: challenge.email }, select: { id: true } })) {
        await this.mail.sendCode(challenge.email, code, recovery);
      }
    } catch (error) {
      // A recovery response must not reveal which addresses have a password.
      if (recovery) return;
      // Leave the previous step retryable when delivery fails.
      await this.db.authChallenge.updateMany({
        where: { tokenHash: challenge.tokenHash, codeDigest: codeHash(token, code) },
        data: { kind: challenge.kind, codeDigest: challenge.codeDigest, sentAt: challenge.sentAt },
      });
      throw error;
    }
  }

  async register(input: RegistrationInput, request: RequestContext) {
    requireLocalBeta();
    if (input.password !== input.confirmPassword) throw new BadRequestException("Passwords do not match.");
    const pending = await this.start({
      kind: "REGISTER", email: input.email.trim().toLowerCase(), passwordHash: await hashPassword(input.password),
    }, request);
    await this.send(pending.challenge, pending.token);
    return challengeCookie(pending.token);
  }

  async reset(email: string, request: RequestContext) {
    requireLocalBeta();
    email = email.trim().toLowerCase();
    const owner = await this.db.owner.findUnique({ where: { email }, select: { passwordHash: true } });
    const pending = await this.start({ kind: "RESET", email, passwordHash: owner?.passwordHash }, request);
    await this.send(pending.challenge, pending.token);
    return challengeCookie(pending.token);
  }

  async resend(request: RequestContext) {
    const token = this.getToken(request);
    const challenge = await this.read(token);
    if (!challenge.codeDigest) throw invalidChallenge();
    await this.send(challenge, token);
  }

  async startGoogle(identity: GoogleIdentity, request: RequestContext) {
    const owner = await this.db.owner.findUnique({
      where: { email: identity.email }, include: { googleIdentity: true },
    });
    if (owner && (!owner.passwordHash || owner.googleIdentity)) throw new UnauthorizedException();
    const pending = await this.start({
      kind: owner ? (identity.mailboxVerifiedByGoogle ? "GOOGLE_LINK" : "GOOGLE_LINK_PASSWORD") : "GOOGLE_CREATE",
      email: identity.email,
      googleSubject: identity.subject,
      requiresEmailCode: !owner && !identity.mailboxVerifiedByGoogle,
    }, request);
    return challengeCookie(pending.token);
  }

  private async checkCode(challenge: AuthChallenge, token: string, code: string) {
    const digest = codeHash(token, code);
    if (challenge.codeDigest && timingSafeEqual(Buffer.from(digest, "hex"), Buffer.from(challenge.codeDigest, "hex"))) return;
    await this.db.authChallenge.updateMany({
      where: { tokenHash: challenge.tokenHash, codeDigest: challenge.codeDigest, attempts: { lt: maxAttempts },
        expiresAt: { gt: new Date() } },
      data: { attempts: { increment: 1 } },
    });
    throw invalidChallenge();
  }

  private async consume(tx: Prisma.TransactionClient, challenge: AuthChallenge) {
    const claimed = await tx.authChallenge.deleteMany({
      where: { tokenHash: challenge.tokenHash, kind: challenge.kind, codeDigest: challenge.codeDigest,
        attempts: { lt: maxAttempts }, expiresAt: { gt: new Date() } },
    });
    if (claimed.count !== 1) throw invalidChallenge();
  }

  private async create(challenge: AuthChallenge, request: RequestContext): Promise<SignedIn> {
    try {
      return await this.db.$transaction(async tx => {
        await this.consume(tx, challenge);
        const owner = await tx.owner.create({
          data: {
            email: challenge.email, passwordHash: challenge.passwordHash,
            ...(challenge.googleSubject ? { googleIdentity: { create: { subject: challenge.googleSubject } } } : {}),
          },
          select: ownerSelect,
        });
        return { owner, cookie: await writeSession(tx, owner.id, request) };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An account already exists. Sign in to continue.");
      }
      throw error;
    }
  }

  async verify(code: string, request: RequestContext) {
    const token = this.getToken(request);
    const challenge = await this.read(token);
    if (challenge.kind !== "REGISTER" && challenge.kind !== "GOOGLE_CREATE_CODE") throw invalidChallenge();
    await this.checkCode(challenge, token, code);
    return this.create(challenge, request);
  }

  async finishReset(input: ResetPasswordInput, request: RequestContext) {
    const token = this.getToken(request);
    const challenge = await this.read(token);
    if (challenge.kind !== "RESET" || !challenge.passwordHash) throw invalidChallenge();
    await this.checkCode(challenge, token, input.code);
    const passwordHash = await hashPassword(input.password);
    await this.db.$transaction(async tx => {
      await this.consume(tx, challenge);
      const owner = await tx.owner.findUnique({ where: { email: challenge.email }, select: { id: true } });
      if (!owner) throw invalidChallenge();
      const changed = await tx.owner.updateMany({
        where: { id: owner.id, passwordHash: challenge.passwordHash }, data: { passwordHash },
      });
      if (changed.count !== 1) throw invalidChallenge();
      await tx.session.deleteMany({ where: { ownerId: owner.id } });
    });
  }

  async confirmGoogle(input: GoogleConfirmInput, request: RequestContext): Promise<SignedIn | null> {
    const token = this.getToken(request);
    const challenge = await this.read(token);
    if (challenge.kind === "GOOGLE_CREATE") {
      if (!challenge.requiresEmailCode) return this.create(challenge, request);
      await this.send(challenge, token, "GOOGLE_CREATE_CODE");
      return null;
    }

    const subject = challenge.googleSubject;
    if (!subject || (challenge.kind !== "GOOGLE_LINK" && challenge.kind !== "GOOGLE_LINK_PASSWORD")) throw invalidChallenge();
    const owner = await this.db.owner.findUnique({
      where: { email: challenge.email }, include: { googleIdentity: true },
    });
    if (!owner?.passwordHash || owner.googleIdentity) throw invalidChallenge();
    if (challenge.kind === "GOOGLE_LINK_PASSWORD" &&
      (!input.password || !await verifyPassword(input.password, owner.passwordHash))) {
      await this.db.authChallenge.updateMany({ where: { tokenHash: challenge.tokenHash, attempts: { lt: maxAttempts } },
        data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException("Password confirmation failed. Enter your current password and try again.");
    }
    try {
      return await this.db.$transaction(async tx => {
        await this.consume(tx, challenge);
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Owner" WHERE "id" = ${owner.id}::uuid
            AND "passwordHash" = ${owner.passwordHash} FOR UPDATE`;
        if (!locked.length) throw invalidChallenge();
        await tx.googleIdentity.create({ data: { ownerId: owner.id, subject } });
        return { owner: { id: owner.id, email: owner.email }, cookie: await writeSession(tx, owner.id, request) };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw invalidChallenge();
      throw error;
    }
  }
}
