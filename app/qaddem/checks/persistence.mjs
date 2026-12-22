import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

test("restricted core persists a Wishlist entry across database recreation", (t) => {
  const project = `qaddem-test-${randomUUID()}`;
  const args = ["compose", "-p", project, "-f", "docker-compose.dev.yaml"];
  const testEnv = { ...process.env, COMPOSE_DISABLE_ENV_FILE: "true", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
    PUBLIC_ORIGIN: "http://localhost:3000" };
  const compose = (...command) => execFileSync("docker", [...args, ...command], {
    env: testEnv, stdio: "inherit",
  });
  const owner = randomUUID();
  const id = randomUUID();
  const check = (mode) => execFileSync("docker", [
    ...args, "exec", "-T", "core", "node", "-", mode, owner, id,
  ], { env: testEnv, input: readFileSync("checks/wishlist.cjs"), stdio: ["pipe", "inherit", "inherit"] });
  const checkDatabaseHealthLogs = () => {
    const logs = execFileSync("docker", [...args, "logs", "--no-color", "db"], {
      env: testEnv, encoding: "utf8",
    });
    assert.ok(!logs.includes("Peer authentication failed"), "Database startup emitted a peer authentication failure");
  };

  // Only this randomly named test project has its volumes removed.
  t.after(() => compose("down", "--remove-orphans", "--volumes", "--rmi", "local"));
  compose("up", "--build", "--wait", "core");
  checkDatabaseHealthLogs();
  compose("exec", "-T", "core", "node", "-e", `
    const assert = require("node:assert/strict");
    delete process.env.PUBLIC_ORIGIN;
    assert.equal(require("./apps/core/dist/auth/session.js").publicOrigin, "http://localhost:3000");
  `);
  check("create");
  compose("stop", "db");
  compose("exec", "-T", "core", "node", "--input-type=module", "-e", `
    import assert from "node:assert/strict";
    for (const [path, status] of [["healthz", 200], ["readyz", 503]]) {
      const response = await fetch("http://127.0.0.1:3001/" + path, {
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(response.status, status);
    }
  `);
  compose("down");
  compose("up", "--wait", "core");
  checkDatabaseHealthLogs();
  check("read");
  const password = randomUUID();
  execFileSync("docker", [...args, "exec", "-T", "core", "node", "apps/core/dist/auth/provision.js"], {
    env: testEnv, input: JSON.stringify({ email: "owner@example.test", password }),
    stdio: ["pipe", "inherit", "inherit"],
  });
  // A second account cannot be provisioned.
  const second = spawnSync("docker", [...args, "exec", "-T", "core", "node", "apps/core/dist/auth/provision.js"], {
    env: testEnv, input: JSON.stringify({ email: "second@example.test", password }),
  });
  assert.equal(second.status, 1);
  compose("run", "--no-deps", "--use-aliases", "-d", "web");
  execFileSync("docker", [...args, "exec", "-T", "core", "node", "-", password], {
    env: testEnv, input: readFileSync("checks/auth.cjs"), stdio: ["pipe", "inherit", "inherit"],
  });
  execFileSync("docker", [...args, "exec", "-T", "core", "node", "-", password], {
    env: testEnv, input: readFileSync("checks/google.cjs"), stdio: ["pipe", "inherit", "inherit"],
  });
  // Stop the polling worker so the deterministic queue test controls each claim.
  compose("stop", "core");
  execFileSync("docker", [...args, "run", "--rm", "--no-deps", "-T", "core", "node", "-"], {
    env: testEnv, input: readFileSync("checks/jobs.cjs"), stdio: ["pipe", "inherit", "inherit"],
  });
  compose("down", "--remove-orphans");
  compose("up", "--wait", "core");
  execFileSync("docker", [...args, "exec", "-T", "core", "node", "-"], {
    env: testEnv, input: readFileSync("checks/document-persistence.cjs"), stdio: ["pipe", "inherit", "inherit"],
  });
});
