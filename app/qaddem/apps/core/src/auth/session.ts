import { createHash, randomBytes } from "node:crypto";

export const sessionAge = 8 * 60 * 60;
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export const publicOrigin = process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";
export const cookieName = publicOrigin.startsWith("https:") ? "__Host-qaddem" : "qaddem";

export interface RequestContext {
  method: string;
  headers: Record<string, string | undefined>;
  owner?: { id: string; email: string };
}

export function sessionToken(request: RequestContext) {
  const cookie = request.headers.cookie?.split(";").map((value) => value.trim())
    .find((value) => value.startsWith(cookieName + "="));
  const token = cookie?.slice(cookieName.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}

export function sessionCookie(token: string, age: number) {
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` +
    (publicOrigin.startsWith("https:") ? "; Secure" : "");
}

export async function issueSession(db: import("../database").Database, ownerId: string, request: RequestContext) {
  const token = randomBytes(32).toString("hex");
  const previous = sessionToken(request);
  await db.$transaction([
    db.session.deleteMany({ where: { OR: [
      { expiresAt: { lte: new Date() } },
      ...(previous ? [{ tokenHash: tokenHash(previous) }] : []),
    ] } }),
    db.session.create({ data: { tokenHash: tokenHash(token), ownerId,
      expiresAt: new Date(Date.now() + sessionAge * 1000) } }),
  ]);
  return sessionCookie(token, sessionAge);
}
