import { createHash, randomBytes } from "node:crypto";
import type { Database } from "../database";
import type { Prisma } from "../generated/prisma/client";

export const sessionAge = 8 * 60 * 60;
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export const publicOrigin = process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";
export const cookieName = publicOrigin.startsWith("https:") ? "__Host-qaddem" : "qaddem";

export interface RequestContext {
  method: string;
  headers: Record<string, string | undefined>;
  owner?: { id: string; email: string };
}

export function readTokenCookie(request: RequestContext, name: string) {
  const cookie = request.headers.cookie?.split(";").map((value) => value.trim())
    .find((value) => value.startsWith(name + "="));
  const token = cookie?.slice(name.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}

export function sessionToken(request: RequestContext) {
  return readTokenCookie(request, cookieName);
}

export function authCookie(name: string, token: string, age: number) {
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` +
    (publicOrigin.startsWith("https:") ? "; Secure" : "");
}

export function sessionCookie(token: string, age: number) {
  return authCookie(cookieName, token, age);
}

export async function writeSession(tx: Prisma.TransactionClient, ownerId: string, request: RequestContext) {
  const token = randomBytes(32).toString("hex");
  const previous = sessionToken(request);
  await tx.session.deleteMany({ where: { OR: [
    { expiresAt: { lte: new Date() } },
    ...(previous ? [{ tokenHash: tokenHash(previous) }] : []),
  ] } });
  await tx.session.create({ data: { tokenHash: tokenHash(token), ownerId,
    expiresAt: new Date(Date.now() + sessionAge * 1000) } });
  return sessionCookie(token, sessionAge);
}

export function issueSession(db: Database, ownerId: string, request: RequestContext) {
  return db.$transaction(tx => writeSession(tx, ownerId, request));
}
