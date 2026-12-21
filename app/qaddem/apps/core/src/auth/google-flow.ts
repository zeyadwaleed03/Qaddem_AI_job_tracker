import { Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { Database } from "../database";
import { GoogleProvider } from "./google";
import { issueSession, publicOrigin, RequestContext, sessionToken, tokenHash } from "./session";

const cookieName = publicOrigin.startsWith("https:") ? "__Host-qaddem-oauth" : "qaddem-oauth";
const lifetime = 300;
const random = () => randomBytes(32).toString("hex");

export const stateCookie = (state: string, age = lifetime) =>
  `${cookieName}=${state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` +
  (publicOrigin.startsWith("https:") ? "; Secure" : "");

@Injectable()
export class GoogleFlow {
  constructor(private readonly db: Database, private readonly provider: GoogleProvider) {}

  async start(linkSessionHash?: string) {
    const state = random();
    const verifier = random();
    const nonce = random();
    const url = this.provider.authorizationUrl(state, createHash("sha256").update(verifier).digest("base64url"), nonce);
    await this.db.$transaction([
      this.db.oAuthAttempt.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
      this.db.oAuthAttempt.create({ data: {
        stateHash: tokenHash(state), verifier, nonce, linkSessionHash,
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
      await this.db.$transaction(async (tx) => {
        const session = await tx.session.findUnique({
          where: { tokenHash: tokenHash(token) },
          include: { owner: { include: { googleIdentity: true } } },
        });
        if (!session || session.expiresAt <= new Date() || session.owner.email !== identity.email) {
          throw new UnauthorizedException();
        }
        const owner = session.owner;
        if (owner.googleIdentity && owner.googleIdentity.subject !== identity.subject) throw new UnauthorizedException();
        if (!owner.googleIdentity) await tx.googleIdentity.create({ data: { subject: identity.subject, ownerId: owner.id } });
      }, { isolationLevel: "Serializable" });
      // Linking changes the identity, but the existing session still expires or
      // can be revoked independently. Never issue a new session from this flow.
      return;
    }
    const owner = await this.db.owner.findUnique({ where: { singleton: 1 }, include: { googleIdentity: true } });
    if (!owner || owner.email !== identity.email || owner.googleIdentity?.subject !== identity.subject) throw new UnauthorizedException();
    return issueSession(this.db, owner.id, request);
  }
}
