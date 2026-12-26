import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = new URL(process.env.QADDEM_SMOKE_ORIGIN ?? "http://localhost:3000");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const profile = await mkdtemp(join(tmpdir(), "qaddem-ai-coach-browser-"));
const chrome = spawn(process.env.CHROME_BIN ?? "google-chrome", [
  "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { stdio: "ignore" });

const chromeExited = new Promise(resolve => { chrome.once("exit", resolve); chrome.once("error", resolve); });

async function until(check, message = "Browser condition timed out") {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const value = await check();
      if (value) return value;
    } catch {}
    await delay(250);
  }
  throw new Error(message);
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
  const waitFor = async (expression, message) => {
    try { return await until(() => evaluate(expression), message); }
    catch { throw new Error(message ?? "Browser assertion timed out: " + expression); }
  };
  const click = async label => {
    const found = await evaluate(`(() => {
      const item = [...document.querySelectorAll("button, a")].find(node =>
        node.getBoundingClientRect().width && node.textContent.trim() === ${JSON.stringify(label)});
      if (!item) return false;
      item.click(); return true;
    })()`);
    assert.ok(found, label);
  };
  const fill = (selector, value) => evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, ${JSON.stringify(value)});
    element.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  const setFile = async selector => {
    const root = await send("DOM.getDocument");
    const { nodeId } = await send("DOM.querySelector", { nodeId: root.root.nodeId, selector });
    assert.ok(nodeId, selector);
    await send("DOM.setFileInputFiles", {
      nodeId,
      files: [fileURLToPath(new URL("./fixtures/synthetic-cv.pdf", import.meta.url))],
    });
  };
  const selectOption = (title, optionText) => evaluate(`(() => {
    const select = [...document.querySelectorAll("select")].find(node =>
      [...node.options].some(option => option.textContent.includes(${JSON.stringify(title)})));
    if (!select) return false;
    const option = [...select.options].find(item =>
      item.value && item.textContent.includes(${JSON.stringify(optionText)}));
    if (!option) return false;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, option.value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return select.value === option.value;
  })()`);
  const password = process.env.QADDEM_SYNTHETIC_PASSWORD;
  assert.ok(password, "Provide a synthetic owner password for the isolated browser stack");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: origin + "login" });
  await waitFor('Boolean(document.querySelector("input[name=password]"))');
  await fill('input[name=email]', "owner@example.test");
  await fill('input[name=password]', password);
  await click("Sign in");
  await waitFor('location.pathname === "/applications"');

  await send("Page.navigate", { url: origin + "documents" });
  await waitFor('Boolean(document.querySelector("input[name=file]"))');
  await fill('input[name=title]', "Synthetic AI CV");
  await setFile('input[name=file]');
  await click("Upload CV");
  await waitFor('document.body.innerText.includes("Version 1") && document.body.innerText.includes("Text ready")', "CV text was not ready");

  await send("Page.navigate", { url: origin + "applications" });
  await waitFor('document.body.innerText.includes("New application")');
  await click("New application");
  await fill('input[name=company]', "Synthetic Studio");
  await fill('input[name=role]', "Platform Engineer");
  await fill('textarea[name=postingText]',
    "We need a Software Engineer with PostgreSQL, Docker and Kubernetes skills. مهندس برمجيات مطلوب.");
  await click("Create application");
  await waitFor('!document.querySelector("[data-slot=dialog-content]") && document.body.innerText.includes("Application created.") && document.body.innerText.includes("Platform Engineer")');

  await send("Page.navigate", { url: origin + "ai-coach" });
  await waitFor('Boolean([...document.querySelectorAll("h2")].find(node => node.textContent.includes("AI coach")))');
  await waitFor('Boolean([...document.querySelectorAll("select option")].find(option => option.textContent.includes("Platform Engineer")))');
  assert.ok(await selectOption("Platform Engineer", "Platform Engineer"));
  await waitFor('Boolean([...document.querySelectorAll("select option")].find(option => option.textContent.includes("Synthetic AI CV")))');
  assert.ok(await selectOption("Synthetic AI CV", "CV revision 1"));
  await waitFor('Boolean([...document.querySelectorAll("select")].find(node => node.selectedOptions[0]?.textContent.includes("Posting revision 1")))');
  await waitFor('!document.querySelector("form button[type=submit]").disabled');
  await click("Request match");
  await waitFor('document.body.innerText.includes("Match result") && document.body.innerText.includes("Completed")', "Match did not complete");
  const result = await evaluate(`(() => {
    const text = document.body.innerText;
    const score = document.querySelector("article .font-serif")?.textContent.trim();
    const evidence = document.querySelectorAll("article blockquote p[dir=auto]");
    const bdi = document.querySelectorAll("article bdi");
    return {
      text,
      score: Number(score),
      evidenceCount: evidence.length,
      evidenceNonEmpty: [...evidence].every(node => node.textContent.trim().length > 0),
      bdiCount: bdi.length,
    };
  })()`);
  assert.ok(Number.isInteger(result.score) && result.score >= 0 && result.score <= 100, "Invalid rendered score");
  for (const label of [
    "Strengths", "Gaps and missing skills", "Keywords", "Evidence from the text",
    "From the CV version", "From the posting revision", "Model", "Prompt version",
    "fake-deterministic-coach-v1", "match-v1", "This fake match is fully local",
    "CV revision 1", "Posting revision 1",
  ]) assert.ok(result.text.toLowerCase().includes(label.toLowerCase()), label);
  assert.ok(result.evidenceCount >= 2 && result.evidenceNonEmpty);
  assert.ok(result.bdiCount >= 3);

  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFor('innerWidth === 320');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "English mobile overflow");
  await click("Request match");
  await waitFor('document.body.innerText.includes("The saved result for this CV version and posting revision was reused.")', "Reuse notice was not shown");
  await evaluate('document.querySelector("button.language-switch").click()');
  await waitFor('document.documentElement.dir === "rtl" && document.body.innerText.includes("المساعد المهني") && document.body.innerText.includes("نتيجة المطابقة")');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "Arabic mobile overflow");
  assert.ok(await evaluate('document.body.innerText.includes("من نسخة السيرة الذاتية") && document.body.innerText.includes("من نسخة الإعلان")'));
  await evaluate('document.querySelector("button.language-switch").click()');
  await waitFor('document.documentElement.dir === "ltr"');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.reload");
  await waitFor('document.body.innerText.includes("Match history") && document.body.innerText.includes("Match result") && document.body.innerText.includes("Completed")', "Saved match did not reload");
  console.log("AI coach browser check verified a queued fake match, score/evidence/gap metadata, reuse notice, saved reload history, EN/AR RTL and 320px layout.");
} finally {
  socket?.close();
  chrome.kill("SIGTERM");
  await chromeExited;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
