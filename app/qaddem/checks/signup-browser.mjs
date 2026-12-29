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
  const press = async (key, windowsVirtualKeyCode) => {
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", { type, key, windowsVirtualKeyCode });
    }
  };
  const has = selector => evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
  const submit = () => evaluate("document.querySelector('.auth-form form').requestSubmit()");
  const password = "#new-password";
  const confirmation = "#confirm-password";
  const requirements = "#signup-password-rules";

  await size(1280, 880);
  await send("Page.navigate", { url: origin + "/signup" });
  await waitFor(`Boolean(document.querySelector("${password}"))`);
  assert.equal(await has(confirmation), false);
  assert.equal(await has(requirements), false);
  assert.equal(await evaluate('document.querySelector(".auth-form form").querySelector("button:not([type=button])").textContent'), "Create account");
  await screenshot("pb1-after-signup");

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
  await screenshot("pb1-signup-password-guidance");

  await fill(password, "A!");
  assert.equal(await has(requirements), false, "Clear the warning as soon as the requirement is met");
  assert.equal(await has(confirmation), false, "Wait for a completion action before revealing confirmation");
  await press("Enter", 13);
  await waitFor(`document.activeElement.id === "confirm-password"`);
  await screenshot("pb1-signup-confirm-password");

  await fill(confirmation, "Different!1234");
  await submit();
  await waitFor('Boolean(document.querySelector("#signup-password-mismatch"))');
  assert.equal(await evaluate("location.pathname"), "/signup");

  await evaluate('document.querySelector("#new-password").focus()');
  await send("Input.insertText", { text: "9" });
  assert.equal(await has(confirmation), false, "The edited password needs a new confirmation");
  await press("Tab", 9);
  await waitFor('Boolean(document.querySelector("#confirm-password"))');
  assert.equal(await evaluate('document.querySelector("#confirm-password").value'), "");
  const signupPassword = await evaluate('document.querySelector("#new-password").value');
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
  console.log("Verified signup password guidance, confirmation on Enter and Tab, mismatch recovery, and email verification in Chrome.");
} finally {
  socket?.close();
  chrome.kill();
  await chromeExited;
  await rm(profile, { recursive: true, force: true });
}
