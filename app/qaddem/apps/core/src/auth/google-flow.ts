import { Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { Database } from "../database";
import { localBetaEnabled } from "./local-mail";
import { GoogleProvider } from "./google";
import { issueSession, publicOrigin, RequestContext, sessionToken, tokenHash, writeSession } from "./session";

const cookieName = publicOrigin.startsWith("https:") ? "__Host-qaddem-oauth" : "qaddem-oauth";
const lifetime = 300;
const random = () => randomBytes(32).toString("hex");

export const stateCookie = (state: string, age = lifetime) =>
  `${cookieName}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` +
  (publicOrigin.startsWith("https:") ? "; Secure" : "");

@Injectable()
export class GoogleFlow {
  constructor(private readonly db: Database, private readonly provider: GoogleProvider) {}

  async start(linkSessionHash?: string, linkPasswordHash?: string) {
    const state = random();
    const verifier = random();
    const nonce = random();
    const url = this.provider.authorizationUrl(state, createHash("sha256").update(verifier).digest("base64url"), nonce);
    await this.db.$transaction([
      this.db.oAuthAttempt.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
      this.db.oAuthAttempt.create({ data: {
        stateHash: tokenHash(state), verifier, nonce, linkSessionHash, linkPasswordHash,
        expiresAt: new Date(Date.now() + lifetime * 1000),
      } }),
    ]);
    return { url, cookie: stateCookie(state) };
  }

  async finish(request: RequestContext, state: unknown, code: unknown) {
    const cookie = request.headers.cookie?.split(";").map(value => value.trim())
      .find(value => value.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
    if (typeof state !== "string" || !/^[a-f0-9]{64}$/.test(state) || cookie !== state) throw new UnauthorizedException();
    const stateHash = tokenHash(state);
    const attempt = await this.db.oAuthAttempt.findUnique({ where: { stateHash } });
    const consumed = await this.db.oAuthAttempt.deleteMany({ where: { stateHash, expiresAt: { gt: new Date() } } });
    if (!attempt || consumed.count !== 1 || typeof code !== "string" || !code || code.length > 4096) throw new UnauthorizedException();
    const identity = await this.provider.exchange(code, attempt.verifier, attempt.nonce);
    if (attempt.linkSessionHash) {
      const token = sessionToken(request);
      if (!token || tokenHash(token) !== attempt.linkSessionHash) throw new UnauthorizedException();
      if (!identity.mailboxVerifiedByGoogle) return { path: "/settings?google=unsupported-email" };
      await this.db.$transaction(async (tx) => {
        const session = await tx.session.findUnique({
          where: { tokenHash: tokenHash(token) },
          include: { owner: { include: { googleIdentity: true } } },
        });
        if (!session || session.expiresAt <= new Date() || session.owner.email !== identity.email) {
          throw new UnauthorizedException();
        }
        const owner = session.owner;
        if (owner.googleIdentity || !owner.passwordHash || owner.passwordHash !== attempt.linkPasswordHash) throw new UnauthorizedException();
        const inserted = await tx.$executeRaw`
          INSERT INTO "GoogleIdentity" ("subject", "ownerId")
          SELECT ${identity.subject}, o."id"
          FROM "Session" s JOIN "Owner" o ON o."id" = s."ownerId"
          WHERE s."tokenHash" = ${attempt.linkSessionHash}
            AND s."expiresAt" > ${new Date()}
            AND o."passwordHash" = ${owner.passwordHash}
          ON CONFLICT DO NOTHING`;
        if (inserted !== 1) throw new UnauthorizedException();
      });
      // Linking changes the identity, but the existing session still expires or
      // can be revoked independently. Never issue a new session from this flow.
      return { path: "/settings?google=linked" };
    }
    const linked = await this.db.googleIdentity.findUnique({
      where: { subject: identity.subject }, select: { ownerId: true },
    });
    if (linked) return { cookie: await issueSession(this.db, linked.ownerId, request), path: "/" };
    if (!localBetaEnabled) throw new UnauthorizedException();
    if (!identity.mailboxVerifiedByGoogle) return { path: "/login?google=unsupported-email" };
    const existing = await this.db.owner.findUnique({
      where: { email: identity.email }, select: { id: true, passwordHash: true, googleIdentity: true },
    });
    if (existing && (!existing.passwordHash || existing.googleIdentity)) throw new UnauthorizedException();

    return this.db.$transaction(async tx => {
      if (existing) {
        const [owner] = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Owner" WHERE "id" = ${existing.id}::uuid AND "email" = ${identity.email}
            AND "passwordHash" = ${existing.passwordHash} FOR UPDATE`;
        if (!owner) throw new UnauthorizedException();
        await tx.googleIdentity.create({ data: { ownerId: owner.id, subject: identity.subject } });
        return { cookie: await writeSession(tx, owner.id, request), path: "/" };
      }

      const owner = await tx.owner.create({
        data: { email: identity.email, googleIdentity: { create: { subject: identity.subject } } },
        select: { id: true },
      });
      return { cookie: await writeSession(tx, owner.id, request), path: "/" };
    });
  }
}
