import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = new URL(process.env.QADDEM_SMOKE_ORIGIN ?? "http://localhost:3000");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const profile = await mkdtemp(join(tmpdir(), "qaddem-theme-browser-"));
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
  const emulate = value => send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value }],
  });
  const theme = () => evaluate("document.documentElement.dataset.theme");
  const background = () => evaluate("getComputedStyle(document.body).backgroundColor");
  const toggle = async value => {
    const label = value === "light" ? "Switch to light mode" : "Switch to dark mode";
    await until(() => evaluate(`document.querySelector("button.theme-toggle").getAttribute("aria-label") === ${JSON.stringify(label)}`));
    await evaluate('document.querySelector("button.theme-toggle").click()');
    await until(async () => await theme() === value);
  };
  await emulate("light");
  await send("Page.navigate", { url: origin + "login" });
  await until(() => evaluate('Boolean(document.querySelector("input[type=password]"))'));
  assert.equal(await theme(), "system");
  assert.ok(await evaluate('Boolean(document.querySelector(".auth-intro"))'));
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".auth-intro")).backgroundColor'), "rgba(0, 0, 0, 0)");
  await until(() => evaluate('Boolean(document.querySelector(".google-mark img")?.naturalWidth)'));
  assert.ok(await evaluate('document.querySelector(".google-mark img").getAttribute("alt") === ""'));
  assert.ok(await evaluate('Boolean(document.querySelector(".field-with-icon svg"))'));
  await evaluate('document.querySelector("input[name=password]").value = "synthetic-password"');
  await evaluate(`document.querySelector('button[aria-label="Show password"]').click()`);
  assert.equal(await evaluate('document.querySelector("input[name=password]").type'), "text");
  assert.equal(await evaluate('document.querySelector("input[name=password]").value'), "synthetic-password");
  await evaluate(`document.querySelector('button[aria-label="Hide password"]').click()`);
  assert.equal(await evaluate('document.querySelector("input[name=password]").type'), "password");
  await evaluate('document.querySelector("input[name=password]").value = ""');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".site-header")).position'), "sticky");
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 1, mobile: false });
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  await evaluate('document.querySelector("main").style.minHeight = "150vh"; window.scrollTo(0, 300)');
  await until(() => evaluate('window.scrollY > 100'));
  assert.equal(await evaluate('document.querySelector(".site-header").getBoundingClientRect().top'), 0);
  await send("Emulation.clearDeviceMetricsOverride");
  const light = await background();
  await emulate("dark");
  await until(async () => await background() !== light);
  const dark = await background();
  await toggle("light");
  assert.equal(await background(), light);
  await toggle("dark");
  assert.equal(await background(), dark);
  await send("Page.reload");
  await until(() => evaluate('Boolean(document.querySelector("input[type=password]"))'));
  assert.equal(await theme(), "dark");
  await emulate("light");
  assert.equal(await background(), dark);
  await toggle("light");
  assert.equal(await background(), light);
  await emulate("dark");
  assert.equal(await background(), light);
  assert.equal(await evaluate('document.querySelectorAll("select option[value=system]").length'), 0);
  console.log("Browser theme switching, reload persistence and live system preferences passed.");
} finally {
  socket?.close();
  chrome.kill("SIGTERM");
  await chromeExited;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
