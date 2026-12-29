const assert = require("node:assert/strict");
const { NestFactory } = require("./apps/core/node_modules/@nestjs/core");
const { AppModule } = require("./apps/core/dist/main.js");
const { GoogleProvider } = require("./apps/core/dist/auth/google.js");
const { AuthChallenges } = require("./apps/core/dist/auth/auth-challenges.js");
const { Database } = require("./apps/core/dist/database.js");
const { GoogleFlow } = require("./apps/core/dist/auth/google-flow.js");
const { tokenHash } = require("./apps/core/dist/auth/session.js");

async function verifyProviderContract() {
  // Synthetic settings and mocked Google verification only in this test process.
  process.env.GOOGLE_CLIENT_ID = "synthetic-client";
  process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
  const provider = new GoogleProvider();
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  const { OAuth2Client } = require("./apps/core/node_modules/google-auth-library");
  const originalVerify = OAuth2Client.prototype.verifyIdToken;
  const originalFetch = globalThis.fetch;
  let payload = { sub: "subject", email: "owner@example.test", email_verified: true, nonce: "nonce" };
  try {
    globalThis.fetch = async (url, options) => {
      assert.equal(url, "https://oauth2.googleapis.com/token");
      assert.equal(options.body.get("code_verifier"), "verifier");
      assert.equal(options.body.get("redirect_uri"), "http://localhost:3000/api/auth/google/callback");
      return new Response(JSON.stringify({ id_token: "synthetic-id-token" }), { status: 200 });
    };
    OAuth2Client.prototype.verifyIdToken = async (options) => {
      assert.equal(options.audience, "synthetic-client");
      assert.equal(options.idToken, "synthetic-id-token");
      return { getPayload: () => payload };
    };
    assert.deepEqual(await provider.exchange("code", "verifier", "nonce"), {
      subject: "subject", email: "owner@example.test", mailboxVerifiedByGoogle: false,
    });
    for (const verified of [{ email: "owner@gmail.com" }, { email: "owner@example.test", hd: "example.test" }]) {
      payload = { ...payload, ...verified };
      assert.equal((await provider.exchange("code", "verifier", "nonce")).mailboxVerifiedByGoogle, true);
    }
    payload = { ...payload, email_verified: false };
    await assert.rejects(provider.exchange("code", "verifier", "nonce"));
    payload = { ...payload, email_verified: true, nonce: "wrong" };
    await assert.rejects(provider.exchange("code", "verifier", "nonce"));
    OAuth2Client.prototype.verifyIdToken = async () => { throw new Error("Invalid signature"); };
    await assert.rejects(provider.exchange("code", "verifier", "nonce"));
  } finally {
    globalThis.fetch = originalFetch;
    OAuth2Client.prototype.verifyIdToken = originalVerify;
  }
}

async function verify() {
  await verifyProviderContract();
  const app = await NestFactory.create(AppModule, { logger: false });
  const provider = app.get(GoogleProvider);
  const db = app.get(Database);
  const flow = app.get(GoogleFlow);
  provider.enabled = () => true;
  const attempts = new Map();
  provider.authorizationUrl = (state, challenge, nonce) => {
    attempts.set(nonce, challenge);
    return "https://example.test/authorize?state=" + state;
  };
  provider.exchange = async (code, verifier, nonce) => {
    const expected = require("node:crypto").createHash("sha256").update(verifier).digest("base64url");
    assert.equal(expected, attempts.get(nonce));
    if (code === "bad") throw new Error("Provider rejected code");
    if (code === "unlisted") return { subject: "unlisted", email: "other@example.test", mailboxVerifiedByGoogle: false };
    return { subject: code === "other-subject" ? "other" : "google-owner", email: "owner@example.test", mailboxVerifiedByGoogle: false };
  };
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();
  const origin = "http://localhost:3000";
  const call = (path, options) => fetch(base + path, { redirect: "manual", ...options });
  const post = (path, body, cookie) => call(path, {
    method: "POST", headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const start = async (path, body = {}, cookie) => {
    const response = await post(path, body, cookie);
    assert.equal(response.status, 200);
    const state = new URL((await response.json()).url).searchParams.get("state");
    return { state, cookie: response.headers.get("set-cookie").split(";")[0] };
  };
  const callback = (flow, code, session) => call("/auth/google/callback?state=" + flow.state + "&code=" + code, {
    headers: { cookie: [flow.cookie, session].filter(Boolean).join("; ") },
  });
  const directStart = async () => {
    const result = await flow.start();
    return { state: new URL(result.url).searchParams.get("state"), cookie: result.cookie.split(";")[0] };
  };
  try {
    assert.equal((await callback(await directStart(), "valid")).headers.get("location"), "/?google=failed");
    assert.equal((await post("/auth/google/link", { password: process.argv[2] })).status, 401);
    const password = process.argv[2];
    const login = await post("/auth/login", { email: "owner@example.test", password });
    assert.equal(login.status, 200);
    let session = login.headers.get("set-cookie").split(";")[0];
    assert.equal((await post("/auth/google/link", { password: "wrong" }, session)).status, 401);
    const owner = await db.owner.findUniqueOrThrow({ where: { singleton: 1 } });
    const sessionCount = await db.session.count();
    // Pause a link after reading its valid session, then revoke that session
    // through the normal logout endpoint before allowing the callback to finish.
    const sessionHash = tokenHash(session.split("=")[1]);
    const race = await start("/auth/google/link", { password }, session);
    const raceState = race.state;
    const sessionRead = Promise.withResolvers();
    const resumeLink = Promise.withResolvers();
    const pausedDb = db.$extends({ query: { session: {
      async findUnique({ args, query }) {
        const result = await query(args);
        sessionRead.resolve();
        await resumeLink.promise;
        return result;
      },
    } } });
    const pausedFlow = new GoogleFlow(pausedDb, provider, app.get(AuthChallenges));
    const pendingLink = pausedFlow.finish({ method: "GET", headers: {
      cookie: race.cookie + "; " + session,
    } }, raceState, "valid");
    try {
      await Promise.race([sessionRead.promise, pendingLink.then(() => {
        throw new Error("Link completed before checking the session");
      })]);
      assert.equal((await post("/auth/logout", {}, session)).status, 204);
    } finally {
      resumeLink.resolve();
      await assert.rejects(pendingLink, { status: 401 });
    }
    assert.equal(await db.session.findUnique({ where: { tokenHash: sessionHash } }), null);
    assert.equal(await db.session.count(), sessionCount - 1);
    assert.equal((await call("/auth/me", { headers: { cookie: session } })).status, 401);
    assert.equal(await db.googleIdentity.count(), 0);
    const revokedLink = await flow.start(sessionHash, owner.passwordHash);
    assert.equal((await callback({
      state: new URL(revokedLink.url).searchParams.get("state"),
      cookie: revokedLink.cookie.split(";")[0],
    }, "valid", session)).headers.get("location"), "/?google=failed");
    const again = await post("/auth/login", { email: owner.email, password });
    assert.equal(again.status, 200);
    session = again.headers.get("set-cookie").split(";")[0];
    const currentSessionHash = tokenHash(session.split("=")[1]);
    const unmatched = await flow.start(currentSessionHash, owner.passwordHash);
    assert.equal((await callback({
      state: new URL(unmatched.url).searchParams.get("state"),
      cookie: unmatched.cookie.split(";")[0],
    }, "unlisted", session)).headers.get("location"), "/?google=failed");
    const linkedFlow = await flow.start(currentSessionHash, owner.passwordHash);
    const link = { state: new URL(linkedFlow.url).searchParams.get("state"), cookie: linkedFlow.cookie.split(";")[0] };

    const linked = await callback(link, "valid", session);
    assert.equal(linked.headers.get("location"), "/");
    assert.ok(!linked.headers.getSetCookie().some(c => c.startsWith("qaddem=")));
    assert.equal((await call("/auth/me", { headers: { cookie: session } })).status, 200);
    assert.equal((await callback(link, "valid", session)).headers.get("location"), "/?google=failed");
    assert.equal(await db.googleIdentity.count(), 1);
    const signIn = await directStart();
    assert.equal((await callback({ ...signIn, cookie: "" }, "valid")).headers.get("location"), "/?google=failed");
    const success = await callback(signIn, "valid");
    assert.equal(success.headers.get("location"), "/");
    const newSession = success.headers.getSetCookie().find(c => c.startsWith("qaddem=")).split(";")[0];
    assert.equal((await call("/auth/me", { headers: { cookie: newSession } })).status, 200);
    const denied = await start("/auth/google/start");
    assert.equal((await callback(denied, "unlisted")).headers.get("location"), "/?google=failed");
    // Exercise a rejected provider response using a fresh state from the same flow service.
    assert.equal((await callback(await directStart(), "bad")).headers.get("location"), "/?google=failed");
    assert.equal((await callback(await directStart(), "other-subject")).headers.get("location"), "/?google=failed");
    const expiredState = require("node:crypto").randomBytes(32).toString("hex");
    await db.oAuthAttempt.create({ data: {
      stateHash: tokenHash(expiredState),
      verifier: "expired", nonce: "expired", expiresAt: new Date(0),
    } });
    assert.equal((await callback({ state: expiredState, cookie: "qaddem-oauth=" + expiredState }, "valid")).headers.get("location"), "/?google=failed");
    assert.equal(await db.googleIdentity.count(), 1);
    console.log("Google OAuth link, login, replay, callback failure and revocation verified with fake provider.");
  } finally {
    await app.close();
  }
}
verify().catch(error => { console.error(error.stack); process.exitCode = 1; });
