import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = new URL(process.env.QADDEM_SMOKE_ORIGIN ?? "http://localhost:3000");
const expectOffline = process.env.QADDEM_EXPECT_OFFLINE === "1";
const matchAction = expectOffline ? "Run offline match" : "Compare keywords";
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const profile = await mkdtemp(join(tmpdir(), "qaddem-ai-coach-browser-"));
const chrome = spawn(process.env.CHROME_BIN ?? "google-chrome", [
  "--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { stdio: "ignore" });

const chromeExited = new Promise(resolve => { chrome.once("exit", resolve); chrome.once("error", resolve); });

async function until(check, message = "Browser condition timed out") {
  for (let attempt = 0; attempt < (expectOffline ? 340 : 100); attempt++) {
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
    clearTimeout(callback.timer);
    response.error ? callback.reject(new Error(response.error.message)) : callback.resolve(response.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error("Browser command timed out: " + method));
    }, 10_000);
    pending.set(requestId, { resolve, reject, timer });
    socket.send(JSON.stringify({ id: requestId, method, params }));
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
  const screenshot = async name => {
    const directory = process.env.QADDEM_SCREENSHOT_DIR;
    if (!directory) return;
    await evaluate("document.fonts.ready.then(() => true)");
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(join(directory, name + ".png"), Buffer.from(data, "base64"));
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
    return true;
  })()`);
  const password = process.env.QADDEM_SYNTHETIC_PASSWORD;
  assert.ok(password, "Provide a synthetic owner password for the isolated browser stack");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: origin + "login" });
  await waitFor('Boolean(document.querySelector("input[name=password]"))');
  await fill('input[name=email]', "owner@example.test");
  await fill('input[name=password]', password);
  await click("Sign in");
  await waitFor(`location.pathname === "/applications" && Boolean(document.querySelector('nav a[href="/documents"]'))`);
  const onboarding = await evaluate('fetch("/api/auth/onboarding").then(response => response.json())');
  if (!onboarding.completed) {
    await waitFor('document.body.innerText.includes("Skip setup")');
    await click("Skip setup");
    await waitFor('!document.body.innerText.includes("Set up your workspace")');
  }

  await click("Documents");
  await waitFor('location.pathname === "/documents" && Boolean(document.querySelector("input[name=title]"))');
  await fill('input[name=title]', "Synthetic AI CV");
  await setFile('input[name=file]');
  await click("Upload CV");
  await waitFor('[...document.querySelectorAll("article")].some(node => node.querySelector("h3")?.textContent.trim() === "Synthetic AI CV" && node.innerText.includes("Text ready"))', "CV text was not ready");

  await click("Applications");
  await waitFor('location.pathname === "/applications" && document.body.innerText.includes("New application")');
  await click("New application");
  await fill('input[name=company]', "Synthetic Studio");
  await fill('input[name=role]', "Platform Engineer");
  await fill('textarea[name=postingText]',
    "We need a Software Engineer with PostgreSQL, Docker and Kubernetes skills. مهندس برمجيات مطلوب.");
  await click("Create application");
  await waitFor('!document.querySelector("[data-slot=dialog-content]") && document.body.innerText.includes("Application created.") && document.body.innerText.includes("Platform Engineer")');

  await evaluate('document.querySelector(\'button[aria-label="Open Platform Engineer at Synthetic Studio"]\').click()');
  await waitFor('Boolean(document.querySelector("[data-slot=dialog-content] input[name=company]"))');
  await waitFor('[...document.querySelectorAll("[data-slot=dialog-content] select option")].some(node => node.value && node.textContent.includes("Synthetic AI CV"))');
  assert.ok(await selectOption("Synthetic AI CV", "Synthetic AI CV"));
  await waitFor('document.body.innerText.includes("CV version updated.")');
  await fill('[data-slot=dialog-content] input[name=company]', "Unsaved synthetic edit");
  await waitFor('[...document.querySelectorAll("[data-slot=dialog-content] button")].some(node => node.textContent.trim() === "Compare CV" && node.disabled)');
  await click("Reset changes");
  await waitFor('Boolean(document.querySelector(\'a[href^="/ai-coach?application="]\'))');
  await screenshot("after-application");
  await click("Compare CV");
  await waitFor('location.pathname === "/ai-coach" && new URLSearchParams(location.search).has("application")');
  await waitFor('Boolean([...document.querySelectorAll("h2")].find(node => node.textContent.includes("AI coach")))');
  await waitFor('[...document.querySelectorAll("select")].some(node => node.selectedOptions[0]?.textContent.includes("Platform Engineer"))');
  await waitFor('[...document.querySelectorAll("select")].some(node => node.selectedOptions[0]?.textContent.includes("Synthetic AI CV"))');
  await waitFor('Boolean([...document.querySelectorAll("select")].find(node => node.selectedOptions[0]?.textContent.includes("Posting revision 1")))');
  await waitFor('!document.querySelector("form button[type=submit]").disabled');
  const englishStart = performance.now();
  await click(matchAction);
  if (expectOffline) {
    assert.ok(await evaluate('fetch("/api/applications", { signal: AbortSignal.timeout(3000) }).then(response => response.ok)'),
      "Applications must remain reachable while the model runs");
  }
  await waitFor('document.body.innerText.includes("Match result") && document.body.innerText.includes("Completed")', "Match did not complete");
  await waitFor('!document.querySelector("form button[type=submit]").disabled');
  if (expectOffline) console.log(`English offline match completed in ${Math.round(performance.now() - englishStart)} ms.`);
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
    expectOffline ? "Strengths" : "Shared keywords",
    expectOffline ? "Gaps and missing skills" : "Posting keywords absent from the CV",
    "Keywords", "Evidence from the text",
    "From the CV version", "From the posting revision", "Model", "Prompt version",
    expectOffline ? "Offline AI" : "Keyword comparison",
    expectOffline ? "offline-match-v1" : "keyword-match-v1",
    "CV revision 1", "Posting revision 1",
  ]) assert.ok(result.text.toLowerCase().includes(label.toLowerCase()), label);
  assert.ok(result.evidenceCount >= 2 && result.evidenceNonEmpty);
  assert.ok(result.bdiCount >= 3);
  await screenshot(expectOffline ? "after-offline-match" : "after-keyword-comparison");

  await send("Emulation.setDeviceMetricsOverride", { width: 768, height: 900, deviceScaleFactor: 1, mobile: false });
  await waitFor('innerWidth === 768');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "Tablet overflow");
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFor('innerWidth === 320');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "English mobile overflow");
  await click(matchAction);
  await waitFor('document.body.innerText.includes("The saved result for this CV version and posting revision was reused.")', "Reuse notice was not shown");
  await evaluate('document.querySelector("button.language-switch").click()');
  await waitFor('document.documentElement.dir === "rtl" && document.body.innerText.includes("المساعد المهني") && document.body.innerText.includes("نتيجة المطابقة")');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "Arabic mobile overflow");
  assert.ok(await evaluate('document.body.innerText.includes("من نسخة السيرة الذاتية") && document.body.innerText.includes("من نسخة الإعلان")'));
  await evaluate('document.querySelector("button.theme-toggle").click()');
  await waitFor('getComputedStyle(document.documentElement).colorScheme === "dark"');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), "Arabic dark mobile overflow");
  const arabicStart = performance.now();
  await click(expectOffline ? "ابدأ المطابقة المحلية" : "قارن الكلمات المفتاحية");
  await waitFor('Boolean(document.querySelector(\'article bdi[lang="ar"]\'))', "Arabic explanation did not render");
  assert.ok(await evaluate('[...document.querySelectorAll(\'article bdi[lang="ar"]\')].some(node => /[\\u0600-\\u06ff]/.test(node.textContent))'));
  if (expectOffline) console.log(`Arabic offline match completed in ${Math.round(performance.now() - arabicStart)} ms.`);
  if (expectOffline) {
    await evaluate('document.querySelector("article").scrollIntoView({ block: "center" })');
    await screenshot("after-mobile-arabic-dark");
  }
  for (const direction of ["rtl", "ltr"]) {
    await waitFor(`document.documentElement.dir === "${direction}"`);
    for (const scheme of ["dark", "light"]) {
      if (await evaluate("getComputedStyle(document.documentElement).colorScheme") !== scheme) {
        await evaluate('document.querySelector("button.theme-toggle").click()');
        await waitFor(`getComputedStyle(document.documentElement).colorScheme === "${scheme}"`);
      }
      for (const width of [320, 768, 1440]) {
        await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
        await waitFor(`innerWidth === ${width}`);
        assert.ok(await evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"),
          `${direction} ${scheme} layout overflows at ${width}px`);
      }
    }
    if (direction === "rtl") await evaluate('document.querySelector("button.language-switch").click()');
  }
  await waitFor('document.documentElement.dir === "ltr"');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.reload");
  await waitFor('document.body.innerText.includes("Match history") && document.body.innerText.includes("Match result") && document.body.innerText.includes("Completed")', "Saved match did not reload");
  await click("Documents");
  await waitFor('location.pathname === "/documents" && document.body.innerText.includes("Synthetic AI CV")');
  await evaluate(`[...document.querySelectorAll("article")].find(node => node.querySelector("h3")?.textContent.trim() === "Synthetic AI CV")
    .querySelector('button[data-variant="destructive"]').click()`);
  await waitFor('Boolean(document.querySelector("[data-slot=alert-dialog-action]"))');
  await evaluate('document.querySelector("[data-slot=alert-dialog-action]").click()');
  await waitFor('!document.body.innerText.includes("Synthetic AI CV")');
  await evaluate(`(() => {
    const request = window.fetch.bind(window);
    window.fetch = (url, options) => url === "/api/ai-coach/matches"
      ? Promise.reject(new Error("Synthetic match-history outage"))
      : request(url, options);
  })()`);
  await evaluate('[...document.querySelectorAll("nav button")].find(node => node.textContent.trim() === "More").focus()');
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await waitFor(`Boolean(document.querySelector('a[role="menuitem"][href="/ai-coach"]'))`);
  await evaluate(`document.querySelector('a[role="menuitem"][href="/ai-coach"]').click()`);
  await waitFor('location.pathname === "/ai-coach" && document.body.innerText.includes("Match history")');
  assert.ok(await evaluate('!document.querySelector("article blockquote")'), "Deleted match evidence remained in the cache");
  console.log("AI Coach browser check verified the application shortcut, edit protection, selected CV, match mode, evidence, reuse, reload, EN/AR, themes, responsive layout and cache invalidation.");
} finally {
  socket?.close();
  chrome.kill("SIGTERM");
  await chromeExited;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
