const test = require("node:test");
const assert = require("node:assert/strict");

const { app, start } = require("../server");

test("application endpoints and not-found behavior", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const healthResponse = await fetch(`${baseUrl}/healthz`);
  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), { status: "ok" });

  const readyResponse = await fetch(`${baseUrl}/readyz`);
  assert.equal(readyResponse.status, 503);
  assert.deepEqual(await readyResponse.json(), { status: "starting" });

  const rootResponse = await fetch(`${baseUrl}/`);
  assert.equal(rootResponse.status, 200);
  assert.match(await rootResponse.text(), /Beautiful Landing Page/);

  const missingResponse = await fetch(`${baseUrl}/missing`);
  assert.equal(missingResponse.status, 404);
  assert.deepEqual(await missingResponse.json(), { error: "not_found" });
});

test("start marks the application ready", async (t) => {
  process.env.PORT = "0";
  const server = start();
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());

  const readyResponse = await fetch(
    `http://127.0.0.1:${server.address().port}/readyz`,
  );
  assert.equal(readyResponse.status, 200);
  assert.deepEqual(await readyResponse.json(), { status: "ready" });
});
