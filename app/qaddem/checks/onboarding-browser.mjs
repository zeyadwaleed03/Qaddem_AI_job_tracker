import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = new URL(process.env.QADDEM_SMOKE_ORIGIN ?? "http://localhost:3000");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const profile = await mkdtemp(join(tmpdir(), "qaddem-onboarding-browser-"));
const chrome = spawn(process.env.CHROME_BIN ?? "google-chrome", [
  "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { stdio: "ignore" });

const chromeExited = new Promise(resolve => { chrome.once("exit", resolve); chrome.once("error", resolve); });

async function until(check) {
  for (let attempt = 0; attempt < 80; attempt++) {
    try {
      const value = await check();
      if (value) return value;
    } catch {}
    await delay(250);
  }
  throw new Error("Browser condition timed out");
}

let socket;
try {
  const port = await until(async () => (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]);
  const target = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(item => item.type === "page"));
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", event => {
    const response = JSON.parse(event.data);
    const callback = pending.get(response.id);
    if (!callback) return;
    pending.delete(response.id);
    response.error ? callback.reject(new Error(response.error.message)) : callback.resolve(response.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error("Browser evaluation failed");
    return result.result.value;
  };
  const waitFor = expression => until(() => evaluate(expression));
  const click = async label => {
    assert.ok(await evaluate(`(() => {
      const control = [...document.querySelectorAll("button, a")].find(node => node.getBoundingClientRect().width && node.textContent.trim() === ${JSON.stringify(label)});
      if (!control) return false;
      control.click(); return true;
    })()`), label);
  };
  const fill = (selector, value) => evaluate(`document.querySelector(${JSON.stringify(selector)}).value = ${JSON.stringify(value)}`);
  const password = process.env.QADDEM_SYNTHETIC_PASSWORD;
  assert.ok(password, "Provide a synthetic owner password for the isolated browser stack");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: origin + "login" });
  await waitFor('Boolean(document.querySelector("input[name=password]"))');
  await fill('input[name=email]', "owner@example.test");
  await fill('input[name=password]', password);
  await click("Sign in");
  await waitFor('location.pathname === "/applications" && Boolean(document.querySelector("#onboarding-heading"))');
  await click("العربية");
  await waitFor('document.documentElement.dir === "rtl"');
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  await click("English");
  await waitFor('document.documentElement.dir === "ltr"');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await click("Continue");
  await click("Open Documents");
  await waitFor('location.pathname === "/documents" && Boolean(document.querySelector("#onboarding-heading"))');
  await click("Skip this step");
  await click("Open Applications");
  await waitFor('location.pathname === "/applications"');
  await click("Finish setup");
  await waitFor('!document.querySelector("#onboarding-heading")');
  await send("Page.reload");
  await waitFor('Boolean(document.querySelector("nav.workspace-nav"))');
  await delay(500);
  assert.equal(await evaluate('Boolean(document.querySelector("#onboarding-heading"))'), false);
  await send("Page.navigate", { url: origin + "settings" });
  await waitFor('document.body.innerText.includes("Open setup guide")');
  await click("Open setup guide");
  await waitFor('Boolean(document.querySelector("#onboarding-heading"))');
  await click("Skip setup");
  await waitFor('!document.querySelector("#onboarding-heading")');
  console.log("Onboarding verified: first sign-in, bilingual setup, 320px RTL, document/application navigation, completion, reload and Settings reopen/skip.");
} finally {
  socket?.close();
  chrome.kill("SIGTERM");
  await chromeExited;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
