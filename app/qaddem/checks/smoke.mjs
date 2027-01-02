import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const origin = process.env.QADDEM_SMOKE_ORIGIN ?? "http://localhost:3000";

const config = execFileSync("docker", [
  "compose", "-f", "docker-compose.dev.yaml", "config", "--format", "json",
], { env: { ...process.env, COMPOSE_DISABLE_ENV_FILE: "true", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" } });
const { services } = JSON.parse(config);

test("only web publishes a host port and it is loopback-only", () => {
  const bindings = Object.entries(services).flatMap(([name, service]) =>
    (service.ports ?? []).map(({ host_ip, published }) => [name, host_ip, published]),
  );
  assert.deepEqual(bindings, [["web", "127.0.0.1", "3000"]]);
  for (const service of Object.values(services)) {
    assert.notEqual(service.network_mode, "host");
  }
});

test("offline inference is opt-in and isolated to the private coach network", () => {
  assert.equal(services["coach-model"], undefined);
  const offline = JSON.parse(execFileSync("docker", [
    "compose", "-f", "docker-compose.dev.yaml", "-f", "docker-compose.offline.yaml", "config", "--format", "json",
  ], { env: {
    ...process.env, COMPOSE_DISABLE_ENV_FILE: "true", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
    QADDEM_OFFLINE_MODEL_FILE: "/synthetic-model/qwen3.gguf",
  } }));
  assert.equal(offline.networks["coach-private"].internal, true);
  assert.equal(offline.services.core.environment.QADDEM_OFFLINE_COACH, "1");
  assert.deepEqual(Object.keys(offline.services["coach-model"].networks), ["coach-private"]);
  assert.equal(offline.services.web.networks["coach-private"], undefined);
  assert.deepEqual(offline.services["coach-model"].ports ?? [], []);
  const [modelFile] = offline.services["coach-model"].volumes;
  assert.equal(modelFile.read_only, true);
  assert.equal(modelFile.target, "/models/qwen3.gguf");
});

test("Compose injects OAuth environment file values only into core", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "qaddem-oauth-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = join(directory, "synthetic.conf");
  writeFileSync(file, "GOOGLE_CLIENT_ID=synthetic-client\nGOOGLE_CLIENT_SECRET=synthetic-secret\nPUBLIC_ORIGIN=http://localhost:3000\n", { mode: 0o600 });
  const env = { ...process.env };
  for (const key of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "PUBLIC_ORIGIN", "COMPOSE_ENV_FILES", "COMPOSE_DISABLE_ENV_FILE"]) delete env[key];
  const resolved = JSON.parse(execFileSync("docker", ["compose", "--env-file", file,
    "-f", "docker-compose.dev.yaml", "config", "--format", "json"], { env }));
  assert.equal(resolved.services.core.environment.GOOGLE_CLIENT_ID, "synthetic-client");
  assert.equal(resolved.services.core.environment.GOOGLE_CLIENT_SECRET, "synthetic-secret");
  for (const [name, service] of Object.entries(resolved.services)) {
    if (name !== "core") {
      assert.equal(service.environment?.GOOGLE_CLIENT_ID, undefined);
      assert.equal(service.environment?.GOOGLE_CLIENT_SECRET, undefined);
    }
  }
});

test("the Qaddem page displays both names without exposing service probes in the footer", async () => {
  const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Qaddem · Local workspace<\/title>/);
  assert.match(html, /<span lang="ar" dir="rtl">قدّم<\/span>/);
  assert.match(html, /<h1[^>]*>Qaddem<\/h1>/);
  assert.doesNotMatch(html, /href="\/healthz"/);
  assert.doesNotMatch(html, /href="\/api\/healthz"/);
});

test("all workspace routes serve a session gate before displaying the private workspace", async () => {
  for (const path of ["login", "dashboard", "applications", "documents", "ai-coach", "discovery", "notifications", "settings"]) {
    const response = await fetch(`${origin}/${path}`, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /Checking your session/, path);
    assert.doesNotMatch(html, /<nav[^>]*aria-label="Workspace"/, path);
  }
  assert.equal((await fetch(`${origin}/unknown-route`)).status, 404);
});

test("locale cookie renders Arabic RTL on first response and rejects unsupported values", async () => {
  for (const [cookie, language, direction, status] of [
    ["ar", "ar", "rtl", "جارٍ التحقق من جلستك"],
    ["en", "en", "ltr", "Checking your session"],
    ["unsupported", "en", "ltr", "Checking your session"],
  ]) {
    const response = await fetch(origin + "/login", {
      headers: { cookie: "qaddem-locale=" + cookie },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, new RegExp(`<html lang="${language}" dir="${direction}"`));
    assert.ok(html.includes(status), language);
    assert.ok(html.includes(language === "ar" ? "التبديل إلى الإنجليزية" : "Switch to Arabic"));
  }
});

test("theme preference is normalized and rendered before hydration", async () => {
  for (const [cookie, theme] of [
    [undefined, "system"], ["invalid", "system"], ["system", "system"], ["light", "light"], ["dark", "dark"],
  ]) {
    const response = await fetch(origin + "/login", {
      headers: { cookie: cookie ? `qaddem-theme=${cookie}; qaddem-locale=ar` : "qaddem-locale=ar" },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, new RegExp(`<html lang="ar" dir="rtl" data-theme="${theme}"`));
    assert.match(html, /<button[^>]*class="[^"]*theme-toggle[^"]*"/);
    assert.doesNotMatch(html, /<option[^>]*value="system"/);
  }
});

test("server-rendered header uses shared shadcn controls in both languages", async () => {
  for (const locale of ["en", "ar"]) {
    const response = await fetch(origin + "/login", {
      headers: { cookie: "qaddem-locale=" + locale },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<header[^>]*class="[^"]*sticky[^"]*"/);
    assert.match(html, /<button[^>]*class="[^"]*theme-toggle[^"]*"/);
    assert.match(html, /<button[^>]*data-slot="button"/);
    assert.ok(html.includes(locale === "ar" ? "التبديل إلى الوضع الداكن" : "Switch to dark mode"));
  }
});

test("production stylesheet contains compiled Ink & Olive design tokens", async () => {
  const page = await fetch(origin, { signal: AbortSignal.timeout(5000) });
  const html = await page.text();
  const stylesheets = [...html.matchAll(/href="([^"]+\.css(?:\?[^"]*)?)"/g)];
  assert.ok(stylesheets.length > 0, "Expected a production CSS asset");
  const assets = await Promise.all(stylesheets.map(async ([, path]) => {
    const url = new URL(path, origin);
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200);
    return { url, css: await response.text() };
  }));
  const css = assets.map((asset) => asset.css).join("\n");
  // The production optimizer may lower light-dark() to custom properties.
  const background = css.match(/--q-background:\s*([^;}]+)/i)?.[1];
  assert.ok(background, "Expected the background token");
  assert.match(background, /#faf9f6/i);
  assert.match(background, /#141a15/i);
  assert.match(css, /background-color:\s*var\(--q-primary\)/);
  assert.doesNotMatch(css, /@apply\b|@theme\b/);
  for (const family of ["IBM Plex Sans", "IBM Plex Sans Arabic", "Source Serif 4", "Noto Naskh Arabic"]) {
    assert.ok(css.includes(family), family);
  }
  const fontUrls = assets.flatMap(({ css, url }) =>
    [...css.matchAll(/url\(["']?([^)"']+\.woff2)["']?\)/g)].map(([, path]) => new URL(path, url)));
  assert.ok(fontUrls.length >= 4, "Expected locally bundled WOFF2 fonts");
  for (const url of fontUrls) {
    assert.equal(url.origin, origin);
    const font = await fetch(url, { signal: AbortSignal.timeout(5000) });
    assert.equal(font.status, 200, url.pathname);
  }
});

for (const [path, service] of [["/healthz", "web"], ["/api/healthz", "core"]]) {
  test(`${path} returns ${service} health through the web origin`, async () => {
    const response = await fetch(origin + path, { signal: AbortSignal.timeout(5000) });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { service, status: "ok" });
  });
}

test("PostgreSQL has no network and web has no database socket", () => {
  assert.equal(services.db.network_mode, "none");
  const clients = Object.entries(services)
    .filter(([, service]) => service.volumes?.some((v) => v.source === "postgres-socket"))
    .map(([name]) => name).sort();
  assert.deepEqual(clients, ["core", "db", "migrate"]);
});

test("onboarding status is private", async () => {
  assert.equal((await fetch(origin + "/api/auth/onboarding")).status, 401);
  const response = await fetch(origin + "/api/auth/onboarding/complete", {
    method: "POST", headers: { origin },
  });
  assert.equal(response.status, 401);
});

test("the web proxy enforces authentication", async () => {
  for (const path of ["applications", "documents", "jobs", "ai-coach/availability", "ai-coach/matches"]) {
    const response = await fetch(origin + "/api/" + path);
    assert.equal(response.status, 401, path);
  }
});

test("internal readiness is not published through web", async () => {
  assert.equal((await fetch(origin + "/api/readyz")).status, 404);
});

test("Google status is public without exposing provider configuration", async () => {
  const response = await fetch(origin + "/api/auth/google/status");
  assert.equal(response.status, 200);
  const status = await response.json();
  assert.deepEqual(Object.keys(status), ["enabled"]);
  assert.equal(typeof status.enabled, "boolean");
});

test("private document bytes are mounted only by core", () => {
  const clients = Object.entries(services).filter(([, service]) =>
    service.volumes?.some(volume => volume.source === "document-objects")).map(([name]) => name);
  assert.deepEqual(clients, ["core"]);
});
