import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const origin = new URL(process.env.QADDEM_SMOKE_ORIGIN ?? "http://localhost:3000");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
const profile = await mkdtemp(join(tmpdir(), "qaddem-applications-browser-"));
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
  const waitFor = async expression => {
    try { return await until(() => evaluate(expression)); }
    catch { throw new Error("Browser assertion timed out: " + expression); }
  };
  const click = async label => {
    const found = await evaluate(`(() => {
      const item = [...document.querySelectorAll("button, a")].find(node => node.getBoundingClientRect().width && node.textContent.trim() === ${JSON.stringify(label)});
      if (!item) return false;
      item.click(); return true;
    })()`);
    assert.ok(found, label);
  };
  const clickSelector = async selector => {
    const found = await evaluate(`(() => {
      const item = document.querySelector(${JSON.stringify(selector)});
      if (!item) return false;
      item.focus(); item.click(); return true;
    })()`);
    assert.ok(found, selector);
  };
  const openStageMenu = async (trigger = 'article button[aria-haspopup="menu"]') => {
    await evaluate(`document.querySelector(${JSON.stringify(trigger)}).focus()`);
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await waitFor('Boolean(document.querySelector(\'[role="menu"] [role="menuitemradio"]\'))');
  };
  const fill = (selector, value) => evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, ${JSON.stringify(value)});
    element.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  const password = process.env.QADDEM_SYNTHETIC_PASSWORD;
  assert.ok(password, "Provide a synthetic owner password for the isolated review stack");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: origin + "login" });
  await waitFor('Boolean(document.querySelector("input[type=password]"))');
  await fill('input[name=email]', "owner@example.test");
  await fill('input[name=password]', password);
  await click("Sign in");
  await waitFor('location.pathname === "/applications"');
  await waitFor(`document.querySelector('nav a[href="/applications"]')?.getAttribute("aria-current") === "page"`);
  await evaluate('document.querySelector("main").style.minHeight = "160vh"; window.scrollTo(0, 300)');
  await waitFor('scrollY > 100');
  assert.equal(await evaluate('document.querySelector(".site-header").getBoundingClientRect().top'), 0);
  await evaluate('window.scrollTo(0,0); document.querySelector("main").style.minHeight = ""');
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFor(`document.querySelector('button[aria-label="Open navigation"]')?.getBoundingClientRect().width > 0`);
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  await evaluate(`document.querySelector('button[aria-label="Open navigation"]').focus()`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await waitFor('Boolean(document.querySelector("[role=menu]"))');
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor('!document.querySelector("[role=menu]")');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await click("Documents");
  await waitFor('location.pathname === "/documents" && document.body.innerText.includes("Upload CV")');
  const pdfPath = fileURLToPath(new URL("./fixtures/synthetic-cv.pdf", import.meta.url));
  const pdfPath2 = fileURLToPath(new URL("./fixtures/synthetic-cv-v2.pdf", import.meta.url));
  const setFile = async (selector, path = pdfPath) => {
    const root = await send("DOM.getDocument");
    const { nodeId } = await send("DOM.querySelector", { nodeId: root.root.nodeId, selector });
    assert.ok(nodeId, selector);
    await send("DOM.setFileInputFiles", { nodeId, files: [path] });
  };
  await fill('input[name=title]', "Synthetic CV");
  await setFile('input[name=file]');
  await click("Upload CV");
  await waitFor('document.body.innerText.includes("Version 1") && document.body.innerText.includes("Stored")');
  await setFile('article input[name=file]', pdfPath2);
  await click("Upload new version");
  await waitFor('document.body.innerText.includes("Version 2") && document.querySelectorAll("article li").length === 2 && !document.body.innerText.includes("Upload pending")');
  await waitFor('[...document.querySelectorAll("article li")].filter(node => node.innerText.includes("Text ready")).length === 2');
  await click("Preview extracted text");
  await waitFor('document.body.innerText.includes("Platform Engineer - Kubernetes") && document.body.innerText.includes("مهندس نظم")');
  await click("Hide text");
  await evaluate(`(() => {
    const version = [...document.querySelectorAll("article li")].find(node => node.innerText.includes("Version 1"));
    [...version.querySelectorAll("button")].find(button => button.textContent.trim() === "Preview extracted text").click();
  })()`);
  await waitFor('document.body.innerText.includes("Software Engineer - PostgreSQL") && document.body.innerText.includes("مهندس برمجيات")');
  assert.ok(await evaluate('[...document.querySelectorAll("section p[dir=auto]")].some(node => node.textContent.includes("مهندس برمجيات") && getComputedStyle(node).direction === "rtl")'));
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFor('innerWidth === 320');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  await evaluate('document.querySelector("button.language-switch").click()');
  await waitFor('document.documentElement.dir === "rtl" && document.body.innerText.includes("مهندس برمجيات")');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  await evaluate('document.querySelector("button.language-switch").click()');
  await waitFor('document.documentElement.dir === "ltr"');
  await send("Emulation.setDeviceMetricsOverride", { width: 768, height: 900, deviceScaleFactor: 1, mobile: false });
  await waitFor('innerWidth === 768');
  await evaluate('document.querySelector("button.theme-toggle").click()');
  await waitFor('document.documentElement.dataset.theme === "dark"');
  assert.ok(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
  await evaluate('document.querySelector("button.theme-toggle").click()');
  await waitFor('document.documentElement.dataset.theme === "light"');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  if (process.env.QADDEM_PREVIEW_SCREENSHOT) {
    await evaluate(`document.querySelector('section[aria-label="Preview extracted text"]').scrollIntoView({block:"center"})`);
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(process.env.QADDEM_PREVIEW_SCREENSHOT, Buffer.from(screenshot.data, "base64"));
  }
  await click("Hide text");
  await click("Applications");
  await waitFor('location.pathname === "/applications" && document.body.innerText.includes("New application")');
  await click("New application");
  await waitFor(`(() => {
    const dialog = document.querySelector("[role=dialog]");
    const header = dialog?.querySelector("[data-slot=dialog-header]");
    const title = header?.querySelector("[data-slot=dialog-title]");
    const close = header?.querySelector("[data-slot=dialog-close]");
    const scroll = dialog?.querySelector("[data-slot=dialog-scroll]");
    if (!title || !close || !scroll?.querySelector("input[name=company]")) return false;
    const center = element => element.getBoundingClientRect().top + element.getBoundingClientRect().height / 2;
    return title.innerText.trim() === "New Application"
      && getComputedStyle(title).fontSize === "24px"
      && close.offsetWidth >= 48
      && close.querySelector("svg").getBoundingClientRect().width >= 23
      && Math.abs(center(title) - center(close)) < 1
      && header.getBoundingClientRect().bottom <= scroll.getBoundingClientRect().top + 1
      && !document.body.innerText.includes("Fields marked with * are required.");
  })()`);
  if (process.env.QADDEM_CREATE_SCREENSHOT) {
    await waitFor('getComputedStyle(document.querySelector("[role=dialog]")).opacity === "1"');
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(process.env.QADDEM_CREATE_SCREENSHOT, Buffer.from(screenshot.data, "base64"));
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFor('document.querySelector("[role=dialog]").getBoundingClientRect().width <= innerWidth && document.documentElement.scrollWidth <= innerWidth');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await click("Create application");
  await waitFor('document.body.innerText.includes("Company is required.") && document.body.innerText.includes("Role is required.") && document.querySelector("input[name=company]")?.getAttribute("aria-invalid") === "true" && document.querySelector("input[name=company]")?.getAttribute("aria-describedby") === "application-company-error" && document.querySelector("input[name=role]")?.getAttribute("aria-invalid") === "true"');
  await fill('input[name=company]', "Synthetic Studio");
  await fill('input[name=role]', "Frontend Engineer");
  await fill('input[name=location]', "Cairo");
  await fill('input[name=url]', "not-a-url");
  await click("Create application");
  await waitFor('document.body.innerText.includes("Enter a valid http or https URL without a username or password.") && !document.querySelector("article")');
  await fill('input[name=url]', "");
  await fill('textarea[name=postingText]', "Synthetic posting");
  await click("Create application");
  await waitFor('!document.querySelector("[data-slot=dialog-content]") && document.body.innerText.includes("Application created.") && Boolean(document.querySelector("article"))');
  await waitFor(`(() => {
    const article = document.querySelector("article");
    const role = article?.querySelector("h3 bdi");
    const company = article?.querySelector("p bdi");
    const stage = article?.querySelector('button[aria-haspopup="menu"]');
    const deleteButton = [...(article?.querySelectorAll("button") ?? [])].find(button => button.textContent.trim() === "Delete application");
    return Boolean(article && role && company && stage && deleteButton)
      && getComputedStyle(role).textTransform === "capitalize"
      && getComputedStyle(company).textTransform === "capitalize"
      && getComputedStyle(article.querySelector("h3")).fontSize === "18px"
      && getComputedStyle(article.querySelector("h3")).fontWeight === "600"
      && getComputedStyle(article.querySelector("p")).fontSize === "14px"
      && stage.nextElementSibling === deleteButton
      && stage.offsetWidth >= 128 && stage.offsetHeight >= 44
      && getComputedStyle(stage).fontSize === "16px"
      && stage.getBoundingClientRect().left > role.getBoundingClientRect().right
      && article.querySelector("p").textContent.includes("Cairo")
      && deleteButton.dataset.variant === "destructive";
  })()`);
  if (process.env.QADDEM_LIST_CARD_SCREENSHOT) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(process.env.QADDEM_LIST_CARD_SCREENSHOT, Buffer.from(screenshot.data, "base64"));
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFor(`(() => {
    const card = document.querySelector("article");
    const remove = card?.querySelector('button[data-variant="destructive"]');
    return Boolean(remove) && remove.getBoundingClientRect().right <= card.getBoundingClientRect().right
      && document.documentElement.scrollWidth <= innerWidth;
  })()`);
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const overlayFixture = await evaluate(`(async () => {
    const response = await fetch("/api/applications", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ company: "Overlay Fixture", role: "Platform Engineer" }),
    });
    if (!response.ok) throw new Error("Could not create overlay fixture");
    return (await response.json()).id;
  })()`);
  await send("Page.reload");
  await waitFor('document.querySelectorAll("article button[aria-haspopup=menu]").length === 2');
  const overlayTrigger = `article:has(button[id="application-card-open-${overlayFixture}"]) button[aria-haspopup="menu"]`;
  await evaluate(`document.querySelector(${JSON.stringify(overlayTrigger)}).scrollIntoView({ block: "center" })`);
  await openStageMenu(overlayTrigger);
  await waitFor(`(() => {
    const menu = document.querySelector('[role="menu"]');
    const underlying = document.querySelector('button[aria-label="Open Frontend Engineer at Synthetic Studio"]').closest("article");
    const item = menu?.querySelector('[aria-checked="true"]');
    if (!menu || item?.textContent.trim() !== "Wishlist" || getComputedStyle(menu).opacity !== "1") return false;
    const menuBox = menu.getBoundingClientRect();
    const cardBox = underlying.getBoundingClientRect();
    const top = Math.max(menuBox.top, cardBox.top);
    const bottom = Math.min(menuBox.bottom, cardBox.bottom);
    const context = document.createElement("canvas").getContext("2d");
    context.fillStyle = getComputedStyle(menu).backgroundColor;
    context.fillRect(0, 0, 1, 1);
    return bottom > top && menu.contains(document.elementFromPoint(menuBox.left + 15, (top + bottom) / 2))
      && context.getImageData(0, 0, 1, 1).data[3] === 255;
  })()`);
  if (process.env.QADDEM_STAGE_SCREENSHOT) {
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(process.env.QADDEM_STAGE_SCREENSHOT, Buffer.from(screenshot.data, "base64"));
  }
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor('!document.querySelector(\'[role="menu"]\') && document.activeElement?.matches(\'article button[aria-haspopup="menu"]\')');
  assert.equal(await evaluate(`(async () => (await fetch("/api/applications/" + ${JSON.stringify(overlayFixture)}, { method: "DELETE" })).status)()`), 204);
  await send("Page.reload");
  await waitFor('document.querySelectorAll("article button[aria-haspopup=menu]").length === 1');
  await clickSelector('button[aria-label="Open Frontend Engineer at Synthetic Studio"]');
  await waitFor(`(() => {
    const dialog = document.querySelector("[data-slot=dialog-content]");
    const header = dialog?.querySelector("[data-slot=dialog-header]");
    const title = header?.querySelector("[data-slot=dialog-title]");
    const close = header?.querySelector("[data-slot=dialog-close]");
    const scroll = dialog?.querySelector("[data-slot=dialog-scroll]");
    const company = dialog?.querySelector("input[name=company]");
    const role = dialog?.querySelector("input[name=role]");
    if (!dialog || !header || !title || !close || !scroll || !company || !role) return false;
    const center = element => element.getBoundingClientRect().top + element.getBoundingClientRect().height / 2;
    return title.textContent.trim() === "Application Details"
      && parseFloat(getComputedStyle(title).fontSize) > 20
      && close.offsetWidth >= 48
      && close.querySelector("svg").getBoundingClientRect().width >= 23
      && Math.abs(center(title) - center(close)) < 1
      && header.getBoundingClientRect().bottom <= scroll.getBoundingClientRect().top + 1
      && scroll.contains(company)
      && getComputedStyle(dialog).overflowY === "hidden"
      && getComputedStyle(scroll).overflowY === "auto"
      && company.value === "Synthetic Studio"
      && role.value === "Frontend Engineer"
      && getComputedStyle(company).textTransform === "capitalize"
      && getComputedStyle(role).textTransform === "capitalize"
      && !dialog.querySelector("button[aria-label^='Delete']");
  })()`);
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await waitFor(`(() => {
    const dialog = document.querySelector("[data-slot=dialog-content]");
    const header = dialog?.querySelector("[data-slot=dialog-header]");
    const scroll = dialog?.querySelector("[data-slot=dialog-scroll]");
    return Boolean(header && scroll) && !scroll.contains(header)
      && scroll.scrollHeight > scroll.clientHeight
      && dialog.getBoundingClientRect().width <= innerWidth
      && document.documentElement.scrollWidth <= innerWidth;
  })()`);
  assert.ok(await evaluate(`(() => {
    const header = document.querySelector("[data-slot=dialog-header]");
    const scroll = document.querySelector("[data-slot=dialog-scroll]");
    const top = header.getBoundingClientRect().top;
    scroll.scrollTop = 100;
    const fixedHeader = scroll.scrollTop > 0 && header.getBoundingClientRect().top === top;
    scroll.scrollTop = 0;
    return fixedHeader;
  })()`));
  await send("Emulation.setDeviceMetricsOverride", { width: 768, height: 820, deviceScaleFactor: 1, mobile: false });
  await waitFor('document.querySelector("[role=dialog]").getBoundingClientRect().width <= innerWidth && document.documentElement.scrollWidth <= innerWidth');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  if (process.env.QADDEM_DETAILS_SCREENSHOT) {
    await waitFor('getComputedStyle(document.querySelector("[role=dialog]")).opacity === "1"');
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(process.env.QADDEM_DETAILS_SCREENSHOT, Buffer.from(screenshot.data, "base64"));
  }
  await waitFor('Boolean([...document.querySelectorAll("select option")].find(option => option.textContent.includes("Synthetic CV")) )');
  await evaluate(`(() => {
    const select = [...document.querySelectorAll("select")].find(node => [...node.options].some(option => option.textContent.includes("Synthetic CV")));
    const option = [...select.options].find(item => item.textContent.includes("Revision 1"));
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await waitFor('Boolean([...document.querySelectorAll("select")].find(node => node.selectedOptions[0]?.textContent.includes("Synthetic CV")))');
  await fill('textarea[name=postingText]', "");
  await waitFor('document.body.innerText.includes("Posting text cannot be cleared once a revision has been saved.") && [...document.querySelectorAll("button")].find(node => node.textContent.trim() === "Save changes")?.disabled === true');
  await fill('input[name=company]', "Synthetic Studio Updated");
  await waitFor('[...document.querySelectorAll("button")].find(node => node.textContent.trim() === "Save changes")?.disabled === true');
  await fill('textarea[name=postingText]', "Synthetic posting updated");
  await waitFor('!document.body.innerText.includes("Posting text cannot be cleared once a revision has been saved.") && [...document.querySelectorAll("button")].find(node => node.textContent.trim() === "Save changes")?.disabled === false');
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["*api/applications/*"] });
  await click("Save changes");
  await waitFor('document.querySelectorAll("[data-slot=alert-description], [data-slot=toast-viewport] p").length === 2 && [...document.querySelectorAll("[data-slot=alert-description], [data-slot=toast-viewport] p")].every(node => node.textContent.includes("Unable to reach Qaddem"))');
  await send("Network.setBlockedURLs", { urls: [] });
  await click("Save changes");
  await waitFor('!document.querySelector("[data-slot=dialog-content] [data-slot=alert]") && document.body.innerText.includes("Changes saved.") && document.body.innerText.includes("Revision 2")');
  await click("Close");
  await waitFor('!document.querySelector("[data-slot=dialog-content]")');
  await click("Board");
  await waitFor('Boolean(document.querySelector(\'article button[aria-haspopup="menu"]\'))');
  await openStageMenu();
  await evaluate(`[...document.querySelectorAll('[role="menuitemradio"]')].find(item => item.textContent.trim() === "Applied").click()`);
  await waitFor('!document.querySelector(\'[role="menu"]\') && Boolean(document.querySelector("[data-slot=alert-dialog-content]")) && document.body.innerText.includes("Change stage?")');
  await click("Move stage");
  await waitFor('!document.querySelector("[data-slot=alert-dialog-content]") && document.querySelector(\'article button[aria-haspopup="menu"]\')?.textContent.trim() === "Applied" && document.querySelector("article")?.closest("section")?.querySelector("h3")?.textContent.includes("Applied")');
  await clickSelector('button[aria-label="Open Frontend Engineer at Synthetic Studio Updated"]');
  await waitFor('Boolean(document.querySelector("[data-slot=dialog-content]")) && document.body.innerText.includes("Stage history")');
  await fill('textarea:not([name])', "Synthetic follow-up");
  await click("Add note");
  await waitFor('document.body.innerText.includes("Synthetic follow-up") && document.body.innerText.includes("Note added.")');
  await send("Page.reload");
  await waitFor('document.body.innerText.includes("Frontend Engineer")');
  await clickSelector('button[aria-label="Open Frontend Engineer at Synthetic Studio Updated"]');
  await waitFor('Boolean(document.querySelector("[data-slot=dialog-content]")) && document.body.innerText.includes("Synthetic follow-up")');
  assert.ok(await evaluate('document.body.innerText.includes("Wishlist → Applied")'));
  await waitFor('Boolean([...document.querySelectorAll("select")].find(node => node.selectedOptions[0]?.textContent.includes("Synthetic CV") && node.selectedOptions[0]?.textContent.includes("Revision 1")))');
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor('!document.querySelector("[data-slot=dialog-content]") && document.activeElement?.getAttribute("aria-label") === "Open Frontend Engineer at Synthetic Studio Updated"');
  await evaluate('document.cookie = "qaddem-locale=ar; Path=/"; document.cookie = "qaddem-theme=dark; Path=/"');
  await send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.reload");
  await waitFor('document.documentElement.dir === "rtl" && document.documentElement.dataset.theme === "dark" && Boolean(document.querySelector(\'article button[id^="application-card-open-"]\'))');
  await clickSelector('article button[id^="application-card-open-"]');
  await waitFor(`(() => {
    const dialog = document.querySelector("[role=dialog]");
    const title = dialog?.querySelector("[data-slot=dialog-title]");
    const close = dialog?.querySelector("[data-slot=dialog-close]");
    const scroll = dialog?.querySelector("[data-slot=dialog-scroll]");
    return title?.textContent.trim() === "تفاصيل الطلب" && close && scroll
      && close.getBoundingClientRect().right < title.getBoundingClientRect().left
      && scroll.clientHeight < scroll.scrollHeight && document.documentElement.scrollWidth <= innerWidth;
  })()`);
  await evaluate('document.cookie = "qaddem-locale=en; Path=/"; document.cookie = "qaddem-theme=light; Path=/"');
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.reload");
  await waitFor('document.documentElement.dir === "ltr" && document.body.innerText.includes("Frontend Engineer") && Boolean(document.querySelector("input:not([name])"))');
  await fill('input:not([name])', "missing synthetic result");
  await waitFor('document.body.innerText.includes("No matching applications")');
  await fill('input:not([name])', "Frontend");
  await waitFor('document.body.innerText.includes("Frontend Engineer")');
  await clickSelector('button[aria-label="Delete Frontend Engineer at Synthetic Studio Updated"]');
  await waitFor('Boolean(document.querySelector("[data-slot=alert-dialog-action]")) && document.body.innerText.includes("posting revisions")');
  await evaluate('document.querySelector("[data-slot=alert-dialog-action]").click()');
  await waitFor('!document.querySelector("[data-slot=alert-dialog-content]") && document.body.innerText.includes("No matching applications") && document.body.innerText.includes("Application deleted.")');
  await click("Documents");
  await waitFor('location.pathname === "/documents" && document.body.innerText.includes("Synthetic CV") && Boolean(document.querySelector("article input[name=file]"))');
  await setFile('article input[name=file]', fileURLToPath(new URL("./fixtures/synthetic-scan.pdf", import.meta.url)));
  await click("Upload new version");
  await waitFor('document.body.innerText.includes("No readable text. Upload a text-based PDF.")');
  const invalidPath = join(profile, "malformed.pdf");
  await writeFile(invalidPath, "%PDF-1.4\n%%EOF\n");
  await setFile('article input[name=file]', invalidPath);
  await click("Upload new version");
  await waitFor('document.body.innerText.includes("PDF unreadable or password-protected. Upload a new version.")');
  console.log("Browser PDF upload, bilingual text previews, versioning, scanned/malformed guidance, CV attachment, application creation, board transition, notes, reload, search and deletion passed.");
} finally {
  socket?.close();
  chrome.kill("SIGKILL");
  await chromeExited;
  await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
}
