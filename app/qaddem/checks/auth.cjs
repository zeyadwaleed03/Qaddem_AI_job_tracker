const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { Database } = require("./apps/core/dist/database.js");
const { tokenHash } = require("./apps/core/dist/auth/session.js");

const email = "owner@example.test";
const password = process.argv[2];
const origin = "http://localhost:3000";
const base = "http://web:3000/api";
const call = (path, options = {}) => fetch(base + path, options);
const post = (path, body, cookie, requestOrigin = origin) => call(path, {
  method: "POST", headers: { origin: requestOrigin, "content-type": "application/json",
    ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
});

async function verify() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      if ((await call("/healthz")).ok) break;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const db = new Database();
  try {
    for (const path of ["auth/me", "applications", "documents", "ai-coach", "discovery", "notifications", "jobs"]) {
      assert.equal((await call("/" + path)).status, 401);
    }
    const invalidOrigin = await post("/auth/login", { email, password }, undefined, "http://other.test");
    assert.equal(invalidOrigin.status, 403);
    assert.equal((await invalidOrigin.json()).message, `Invalid request origin. Open ${origin} and try again.`);
    assert.equal((await post("/auth/login", { email, password }, undefined, "http://127.0.0.1:3000")).status, 403);
    for (const credentials of [{ email: "other@example.test", password }, { email, password: "wrong-password" }]) {
      const invalidLogin = await post("/auth/login", credentials);
      assert.equal(invalidLogin.status, 401);
      assert.equal((await invalidLogin.json()).message, "Email or password is incorrect.");
    }
    const login = await post("/auth/login", { email, password });
    assert.equal(login.status, 200);
    const header = login.headers.get("set-cookie");
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    const cookie = header.split(";")[0];
    const owner = await db.owner.findUniqueOrThrow({ where: { singleton: 1 } });
    assert.notEqual(owner.passwordHash, password);
    assert.ok(await db.session.findUnique({ where: { tokenHash: tokenHash(cookie.split("=")[1]) } }));
    const me = await call("/auth/me", { headers: { cookie } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).email, email);
    assert.equal((await call("/applications", { headers: { cookie } })).status, 200);
    const expired = randomBytes(32).toString("hex");
    await db.session.create({ data: { tokenHash: tokenHash(expired), ownerId: owner.id, expiresAt: new Date(0) } });
    const expiredSession = await call("/auth/me", { headers: { cookie: "qaddem=" + expired } });
    assert.equal(expiredSession.status, 401);
    assert.equal((await expiredSession.json()).message, "Your session is invalid or expired. Sign in again.");
    assert.equal((await post("/auth/logout", {}, cookie, "http://other.test")).status, 403);
    assert.equal((await post("/auth/logout", {}, cookie)).status, 204);
    assert.equal((await call("/auth/me", { headers: { cookie } })).status, 401);
    assert.equal((await post("/auth/login", { email, password: "wrong-password" })).status, 401);
    assert.equal((await post("/auth/login", { email, password: "wrong-password" })).status, 401);
    const rateLimited = await post("/auth/login", { email, password });
    assert.equal(rateLimited.status, 429);
    assert.equal((await rateLimited.json()).message, "Too many attempts. Try again in a minute.");
    assert.equal((await post("/auth/register", { email, password })).status, 404);
  } finally {
    await db.$disconnect();
  }
}
verify();
