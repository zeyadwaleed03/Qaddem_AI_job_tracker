import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = new URL(process.env.QADDEM_SMOKE_ORIGIN ?? "http://localhost:3000").origin;
const mailOrigin = new URL(process.env.QADDEM_TEST_MAIL_ORIGIN ?? "http://localhost:8025").origin;
assert.ok([origin, mailOrigin].every(value => ["localhost", "127.0.0.1"].includes(new URL(value).hostname)));
const screenshotDir = process.env.QADDEM_SIGNUP_SCREENSHOTS;
const profile = await mkdtemp(join(tmpdir(), "qaddem-pb1-browser-"));
const chrome = spawn("google-chrome", [
  "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { stdio: "ignore" });
const chromeExited = new Promise(resolve => { chrome.once("exit", resolve); chrome.once("error", resolve); });
async function until(check) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const result = await check().catch(() => false);
    if (result) return result;
    await delay(200);
  }
  throw new Error("Browser condition timed out");
}

let socket;
try {
  const port = await until(async () => (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]);
  const tab = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(item => item.type === "page"));
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const pending = new Map();
  let id = 0;
  socket.addEventListener("message", event => {
    const response = JSON.parse(event.data);
    const handlers = pending.get(response.id);
    if (!handlers) return;
    pending.delete(response.id);
    if (response.error) handlers.reject(new Error(response.error.message));
    else handlers.resolve(response.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    assert.equal(result.exceptionDetails, undefined, "Browser evaluation failed");
    return result.result.value;
  };
  const waitFor = expression => until(() => evaluate(expression));
  const screenshot = async name => {
    if (!screenshotDir) return;
    await evaluate("document.fonts.ready.then(() => true)");
    const result = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    await writeFile(join(screenshotDir, name + ".png"), Buffer.from(result.data, "base64"));
  };
  const size = (width, height) => send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  const click = selector => evaluate(`(() => {
    const control = document.querySelector(${JSON.stringify(selector)});
    control.focus();
    control.click();
  })()`);
  const fill = async (selector, value) => {
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    await send("Input.insertText", { text: value });
  };
  const has = selector => evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const submit = () => evaluate("document.querySelector('.auth-form form').requestSubmit()");
  const password = "#new-password";
  const confirmation = "#confirm-password";
  const requirements = "#signup-password-rules";
  const googleButton = ".auth-form .google-button";
  const signupLink = '.auth-form a[href="/signup"]';
  const signInLink = '.auth-form a[href="/login"]';
  const forgotLink = '.auth-form a[href="/reset-password"]';
  const assertBelow = async (lower, upper) => {
    const [lowerTop, upperBottom] = await evaluate(`[
      document.querySelector(${JSON.stringify(lower)}).getBoundingClientRect().top,
      document.querySelector(${JSON.stringify(upper)}).getBoundingClientRect().bottom,
    ]`);
    assert.ok(lowerTop >= upperBottom, `${lower} should appear below ${upper}`);
  };
  const assertRecoveryAlignment = async (edge) => {
    const difference = await evaluate(`Math.abs(
      document.querySelector(${JSON.stringify(forgotLink)}).getBoundingClientRect().${edge}
      - document.querySelector("#login-password").getBoundingClientRect().${edge}
    )`);
    assert.ok(difference < 1, `Recovery should align with the password input's ${edge} edge`);
  };

  await size(1280, 880);
  await send("Page.navigate", { url: origin + "/login" });
  await waitFor(`Boolean(document.querySelector(${JSON.stringify(signupLink)}))`);
  assert.match(await evaluate('document.querySelector(".auth-form").lastElementChild.innerText'), /New to Qaddem\?/);
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(signupLink)}).textContent`), "Sign up");
  const { enabled: googleEnabled } = await (await fetch(origin + "/api/auth/google/status")).json();
  await waitFor(`document.querySelector("${googleButton}")?.disabled === ${!googleEnabled}`);
  await assertBelow(forgotLink, "#login-password");
  await assertRecoveryAlignment("right");
  await assertBelow(signupLink, googleButton);
  await screenshot("pb1-after-sign-in");
  await size(360, 780);
  await click('button[aria-label="Switch to Arabic"]');
  await waitFor('document.documentElement.dir === "rtl"');
  await assertBelow(forgotLink, "#login-password");
  await assertRecoveryAlignment("left");
  await assertBelow(signupLink, googleButton);
  await click('button[aria-label="التبديل إلى الإنجليزية"]');
  await waitFor('document.documentElement.dir === "ltr"');
  await size(1280, 900);
  await click(signupLink);
  await waitFor(`location.pathname === "/signup" && Boolean(document.querySelector("${password}"))`);
  await waitFor(`document.querySelector("${googleButton}")?.disabled === ${!googleEnabled}`);
  assert.equal(await evaluate('document.querySelector("#public-auth-heading").textContent'), "Create an account");
  assert.match(await evaluate('document.querySelector(".auth-form").lastElementChild.innerText'), /Already have an account\?/);
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(signInLink)}).textContent`), "Sign in");
  await assertBelow(signInLink, googleButton);
  await click(signInLink);
  await waitFor(`location.pathname === "/login" && Boolean(document.querySelector(${JSON.stringify(signupLink)}))`);
  await click(signupLink);
  await waitFor(`location.pathname === "/signup" && Boolean(document.querySelector("${password}"))`);
  await waitFor(`document.querySelector("${googleButton}")?.disabled === ${!googleEnabled}`);
  assert.equal(await has(confirmation), false);
  assert.equal(await has(requirements), false);
  await assertBelow(googleButton, ".auth-form form");
  assert.equal(await evaluate('document.querySelector(".auth-form form").querySelector("button:not([type=button])").textContent'), "Create account");
  await screenshot("pb1-after-signup");

  if (googleEnabled) {
    // Test the real start endpoint without leaving the isolated stack.
    await send("Fetch.enable", { patterns: [{ urlPattern: "https://accounts.google.com/*" }] });
    let paused;
    const captureGoogle = event => {
      const message = JSON.parse(event.data);
      if (message.method === "Fetch.requestPaused") paused = message.params;
    };
    socket.addEventListener("message", captureGoogle);
    const oldDocument = await evaluate("performance.timeOrigin");
    await click(googleButton);
    const { requestId, request } = await until(async () => paused);
    const authorizationUrl = new URL(request.url);
    assert.equal(authorizationUrl.pathname, "/o/oauth2/v2/auth");
    assert.equal(authorizationUrl.searchParams.get("redirect_uri"), origin + "/api/auth/google/callback");
    assert.ok(authorizationUrl.searchParams.get("state"));
    await send("Fetch.failRequest", { requestId, errorReason: "Aborted" });
    await send("Fetch.disable");
    socket.removeEventListener("message", captureGoogle);
    await send("Page.navigate", { url: origin + "/signup" });
    await waitFor(`performance.timeOrigin !== ${oldDocument} && Boolean(document.querySelector("${password}"))`);
  }

  const email = `signup-${randomUUID().slice(0, 8)}@example.test`;
  await fill("#auth-email", email);
  await fill(password, "someweakpassword");
  assert.equal(await has(requirements), false, "Do not show requirements while initially typing");
  assert.equal(await has(confirmation), false);

  // The password visibility toggle is still part of the password field.
  await click('button[aria-label="Show password"]');
  assert.equal(await has(confirmation), false);
  assert.equal(await has(requirements), false);
  await click('button[aria-label="Hide password"]');
  await evaluate('document.querySelector("#auth-email").focus()');
  assert.equal(await has(requirements), true, "Show requirements after leaving a weak password");
  assert.equal(await has(confirmation), false);
  await assertBelow(googleButton, ".auth-form form");
  await screenshot("pb1-signup-password-guidance");

  await fill(password, "A");
  assert.equal(await has(requirements), true, "Keep guidance while the edited password is still invalid");
  assert.equal(await has(confirmation), false);
  await fill(password, "!");
  assert.equal(await has(requirements), false, "Clear guidance as soon as the password meets all rules");
  assert.equal(await has(confirmation), true, "Reveal confirmation as soon as the password is valid");
  assert.equal(await evaluate("document.activeElement.id"), "new-password");
  await assertBelow(googleButton, ".auth-form form");
  await screenshot("pb1-signup-confirm-password");

  await fill(confirmation, "Different!1234");
  await submit();
  await waitFor('Boolean(document.querySelector("#signup-password-mismatch"))');
  assert.equal(await evaluate("location.pathname"), "/signup");

  await evaluate('document.querySelector("#new-password").focus()');
  await send("Input.insertText", { text: "9" });
  assert.equal(await has(confirmation), true, "Keep confirmation visible when editing the password again");
  assert.equal(await evaluate('document.querySelector("#confirm-password").value'), "Different!1234");
  const signupPassword = await evaluate('document.querySelector("#new-password").value');
  await evaluate('document.querySelector("#confirm-password").select()');
  await fill(confirmation, signupPassword);
  await submit();
  await waitFor('location.pathname === "/auth/verify" && Boolean(document.querySelector("#email-code"))');

  const code = await until(async () => {
    const response = await fetch(mailOrigin + "/api/v1/search?" + new URLSearchParams({ query: "to:" + email }));
    const { messages } = await response.json();
    if (!messages.length) return false;
    const message = await (await fetch(mailOrigin + "/api/v1/message/" + messages[0].ID)).json();
    return /Your Qaddem code is (\d{6})\./.exec(message.Text)?.[1];
  });
  await size(360, 780);
  await click('button[aria-label="Switch to Arabic"]');
  await waitFor('document.documentElement.dir === "rtl"');
  assert.ok(await evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"));
  await fill("#email-code", code);
  await submit();
  await waitFor('location.pathname === "/applications"');
  assert.equal(await evaluate('fetch("/api/auth/me").then(response => response.json()).then(owner => owner.email)'), email);
  assert.ok(await evaluate('fetch("/api/auth/logout", { method: "POST" }).then(response => response.ok)'));
  await click('button[aria-label="التبديل إلى الإنجليزية"]');
  await waitFor('document.documentElement.dir === "ltr"');
  await size(1280, 900);
  await send("Page.navigate", { url: origin + "/signup" });
  await waitFor(`location.pathname === "/signup" && Boolean(document.querySelector("${password}"))`);
  await fill("#auth-email", email.toUpperCase());
  await fill(password, signupPassword);
  await fill(confirmation, signupPassword);
  await submit();
  await waitFor('document.querySelector(".auth-form [role=alert]")?.textContent === "An account already exists. Sign in to continue."');
  assert.equal(await evaluate("location.pathname"), "/signup");
  assert.equal(await has("#email-code"), false);
  await waitFor(`document.querySelector("${googleButton}")?.disabled === ${!googleEnabled}`);
  await screenshot("pb1-signup-existing-account");
  console.log("Verified sign-in alignment in English and Arabic, signup, email verification, and existing-account rejection in Chrome.");
} finally {
  socket?.close();
  chrome.kill();
  await chromeExited;
  await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
