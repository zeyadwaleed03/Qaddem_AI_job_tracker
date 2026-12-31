const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { NestFactory } = require("./apps/core/node_modules/@nestjs/core");
const { AppModule } = require("./apps/core/dist/main.js");
const { Database } = require("./apps/core/dist/database.js");
const { GoogleFlow } = require("./apps/core/dist/auth/google-flow.js");
const { GoogleProvider } = require("./apps/core/dist/auth/google.js");
const { tokenHash } = require("./apps/core/dist/auth/session.js");

async function verify() {
  const app = await NestFactory.create(AppModule, { logger: false });
  const db = app.get(Database);
  const provider = app.get(GoogleProvider);
  const flow = app.get(GoogleFlow);
  const identities = {
    hosted: { email: "pb1-hosted@gmail.com", subject: "pb1-hosted", mailboxVerifiedByGoogle: true },
    external: { email: "pb1-external@example.test", subject: "pb1-external", mailboxVerifiedByGoogle: false },
    googleOnly: { email: "pb1-google@gmail.com", subject: "pb1-google", mailboxVerifiedByGoogle: true },
    externalNew: { email: "pb1-external-new@example.test", subject: "pb1-external-new", mailboxVerifiedByGoogle: false },
    workspace: { email: "pb1-workspace@example.test", subject: "pb1-workspace", mailboxVerifiedByGoogle: true },
    workspaceLink: { email: "pb1-external@example.test", subject: "pb1-workspace-link", mailboxVerifiedByGoogle: true },
  };
  provider.authorizationUrl = state => "https://example.test/authorize?state=" + state;
  provider.exchange = async code => {
    const identity = identities[code];
    assert.ok(identity);
    return identity;
  };
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();
  const origin = "http://localhost:3000";
  const password = "Synthetic!12345";
  const newPassword = "NewSynthetic!789";
  const mailpit = "http://mailpit:8025/api/v1";
  const get = (path, cookie) => fetch(base + "/auth/" + path, {
    redirect: "manual", headers: cookie ? { cookie } : {},
  });
  const post = (path, body, cookie, requestOrigin = origin) => fetch(base + "/auth/" + path, {
    method: "POST", headers: { origin: requestOrigin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  function cookie(response, name) {
    const header = response.headers.getSetCookie().find(value => value.startsWith(name + "="));
    assert.ok(header, name);
    assert.match(header, /HttpOnly/);
    return header.split(";")[0];
  }
  async function mail(email, subject) {
    const query = new URLSearchParams({ query: `to:${email}` });
    for (let attempt = 0; attempt < 30; attempt++) {
      const response = await fetch(mailpit + "/search?" + query).catch(() => null);
      if (response?.ok) {
        const search = await response.json();
        const result = search.messages.find(message => message.Subject === subject);
        if (result) {
          const message = await (await fetch(mailpit + "/message/" + result.ID)).json();
          assert.ok(message.To.some(recipient => recipient.Address === email));
          const code = /Your Qaddem code is (\d{6})\./.exec(message.Text)?.[1];
          assert.ok(code, "Mailpit message contains the verification code");
          return code;
        }
      }
      await delay(200);
    }
    assert.fail("Expected synthetic message was not delivered to Mailpit");
  }
  const register = (email, cookie) => post("register", { email, password, confirmPassword: password }, cookie);
  const verifyCode = (code, challenge) => post("challenge/verify", { code }, challenge);
  const wrongCode = code => code === "000000" ? "111111" : "000000";
  const signupSubject = "Verify your Qaddem email";
  const inboxCount = async () => (await (await fetch(mailpit + "/messages")).json()).messages.length;

  async function assertDuplicateRegistration(email) {
    const beforeMail = await inboxCount();
    const beforeChallenges = await db.authChallenge.count();
    const response = await register(email.toUpperCase());
    assert.equal(response.status, 409);
    assert.equal((await response.json()).message, "An account already exists. Sign in to continue.");
    assert.deepEqual(response.headers.getSetCookie(), []);
    assert.equal(await db.authChallenge.count(), beforeChallenges);
    assert.equal(await inboxCount(), beforeMail);
    assert.equal(await db.owner.count({ where: { email } }), 1);
  }

  async function loginGoogle(key) {
    const start = await flow.start();
    const state = new URL(start.url).searchParams.get("state");
    return get("google/callback?" + new URLSearchParams({ state, code: key }), start.cookie.split(";")[0]);
  }

  try {
    assert.deepEqual(await (await get("registration/status")).json(), { enabled: true });
    for (const weak of ["Short!A", "lowercase!1234", "NoSymbols123456"]) {
      assert.equal((await post("register", { email: identities.hosted.email, password: weak, confirmPassword: weak })).status, 400);
    }
    assert.equal((await post("register", { email: identities.hosted.email, password, confirmPassword: newPassword })).status, 400);
    assert.equal((await post("register", {
      email: identities.hosted.email, password, confirmPassword: password,
    }, undefined, "http://other.test")).status, 403);

    const pending = await register(identities.hosted.email);
    assert.equal(pending.status, 204);
    const challenge = cookie(pending, "qaddem-challenge");
    assert.equal(await db.owner.count({ where: { email: identities.hosted.email } }), 0);
    assert.equal((await get("challenge")).status, 401);
    const code = await mail(identities.hosted.email, signupSubject);
    assert.equal((await verifyCode(code)).status, 401);
    assert.equal((await verifyCode(wrongCode(code), challenge)).status, 401);
    assert.equal((await post("challenge/resend", {}, challenge)).status, 429);
    const concurrent = await Promise.all([verifyCode(code, challenge), verifyCode(code, challenge)]);
    assert.deepEqual(concurrent.map(response => response.status).sort(), [200, 401]);
    const registered = concurrent.find(response => response.ok);
    const hostedOwner = await registered.json();
    const passwordSession = cookie(registered, "qaddem");
    assert.equal(hostedOwner.email, identities.hosted.email);
    assert.equal((await verifyCode(code, challenge)).status, 401);

    const external = await register(identities.external.email);
    assert.equal(external.status, 204);
    const externalChallenge = cookie(external, "qaddem-challenge");
    const externalCode = await mail(identities.external.email, signupSubject);
    const externalRegistered = await verifyCode(externalCode, externalChallenge);
    assert.equal(externalRegistered.status, 200);
    const externalOwner = await externalRegistered.json();

    await assertDuplicateRegistration(identities.hosted.email);
    const beforeGoogle = await inboxCount();

    const hostedLinked = await loginGoogle("hosted");
    assert.equal(hostedLinked.headers.get("location"), "/");
    const googleSession = cookie(hostedLinked, "qaddem");
    assert.deepEqual(await (await get("me", googleSession)).json(), hostedOwner);
    assert.deepEqual(await (await get("google/link-status", googleSession)).json(), { available: false });
    assert.equal((await post("google/link", {}, googleSession)).status, 409);

    const unsupportedLink = await loginGoogle("external");
    assert.equal(unsupportedLink.headers.get("location"), "/login?google=unsupported-email");
    assert.ok(!unsupportedLink.headers.getSetCookie().some(value => value.startsWith("qaddem=")));
    assert.equal(await db.googleIdentity.count({ where: { ownerId: externalOwner.id } }), 0);
    const workspaceLinked = await loginGoogle("workspaceLink");
    assert.equal(workspaceLinked.headers.get("location"), "/");
    assert.deepEqual(await (await get("me", cookie(workspaceLinked, "qaddem"))).json(), externalOwner);

    const newGoogle = await loginGoogle("googleOnly");
    assert.equal(newGoogle.headers.get("location"), "/");
    const googleOnlySession = cookie(newGoogle, "qaddem");
    const googleOwner = await (await get("me", googleOnlySession)).json();
    assert.deepEqual(await (await get("google/link-status", googleOnlySession)).json(), { available: false });
    assert.equal((await db.owner.findUniqueOrThrow({ where: { id: googleOwner.id } })).passwordHash, null);
    assert.equal((await post("login", { email: googleOwner.email, password })).status, 401);
    await assertDuplicateRegistration(googleOwner.email);
    identities.googleOnly.email = "pb1-new-address@gmail.com";
    const returnLogin = await loginGoogle("googleOnly");
    assert.deepEqual(await (await get("me", cookie(returnLogin, "qaddem"))).json(), googleOwner);

    const workspaceSignup = await loginGoogle("workspace");
    assert.equal(workspaceSignup.headers.get("location"), "/");
    assert.equal((await (await get("me", cookie(workspaceSignup, "qaddem"))).json()).email, identities.workspace.email);
    const unsupportedSignup = await loginGoogle("externalNew");
    assert.equal(unsupportedSignup.headers.get("location"), "/login?google=unsupported-email");
    assert.equal(await db.owner.count({ where: { email: identities.externalNew.email } }), 0);

    assert.equal(await inboxCount(), beforeGoogle, "Google signup and linking send no mail");
    assert.equal(await db.authChallenge.count({ where: { kind: { notIn: ["REGISTER", "RESET"] } } }), 0);

    const expiredToken = "a".repeat(64);
    await db.authChallenge.create({ data: {
      kind: "REGISTER", email: "expired@example.test", tokenHash: tokenHash(expiredToken), expiresAt: new Date(0),
    } });
    assert.equal((await verifyCode("000000", "qaddem-challenge=" + expiredToken)).status, 401);

    const reset = await post("reset/start", { email: hostedOwner.email });
    assert.equal(reset.status, 204);
    const resetChallenge = cookie(reset, "qaddem-challenge");
    const resetCode = await mail(hostedOwner.email, "Reset your Qaddem password");
    assert.equal((await post("reset/finish", { code: resetCode, password: newPassword }, resetChallenge)).status, 204);
    assert.equal((await post("reset/finish", { code: resetCode, password: newPassword }, resetChallenge)).status, 401);
    for (const session of [passwordSession, googleSession]) assert.equal((await get("me", session)).status, 401);
    assert.equal((await post("login", { email: hostedOwner.email, password })).status, 401);
    const login = await post("login", { email: hostedOwner.email, password: newPassword });
    assert.equal(login.status, 200);
    assert.deepEqual(await login.json(), hostedOwner);
    const linkedLogin = await loginGoogle("hosted");
    assert.deepEqual(await (await get("me", cookie(linkedLogin, "qaddem"))).json(), hostedOwner);
    console.log("PB1 verified direct Google signup and matching links, external email rejection, and Mailpit password signup and recovery.");
  } finally {
    await app.close();
  }
}
verify().catch(error => { console.error(error); process.exitCode = 1; });
