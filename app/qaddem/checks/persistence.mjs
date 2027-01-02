import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

test("restricted core persists a Wishlist entry across database recreation", (t) => {
  const project = `qaddem-test-${randomUUID()}`;
  const args = ["compose", "-p", project, "-f", "docker-compose.dev.yaml"];
  const testEnv = { ...process.env, COMPOSE_DISABLE_ENV_FILE: "true", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "",
    PUBLIC_ORIGIN: "http://localhost:3000", QADDEM_LOCAL_BETA: "0" };
  const compose = (...command) => execFileSync("docker", [...args, ...command], {
    env: testEnv, stdio: "inherit",
  });
  // Only synthetic fixture bytes are embedded in the scripts sent over stdin.
  const fixtures = Object.fromEntries(["synthetic-cv", "synthetic-cv-v2", "synthetic-scan"].map(name =>
    [name, readFileSync(`checks/fixtures/${name}.pdf`).toString("base64")]));
  const fixtureScript = name => Buffer.concat([
    Buffer.from(`const fixtures = ${JSON.stringify(fixtures)};\n`),
    readFileSync(`checks/${name}.cjs`),
  ]);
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
  // Verify the real migration against synthetic pre-1.10 job states in a scratch
  // schema and roll it back. The fixture never touches the application tables.
  execFileSync("docker", [...args, "exec", "-T", "--user", "postgres", "db",
    "psql", "-X", "-d", "qaddem", "-v", "ON_ERROR_STOP=1"], {
    env: testEnv, stdio: ["pipe", "inherit", "inherit"],
    input: Buffer.concat([
      readFileSync("checks/pdf-upgrade.sql"),
      readFileSync("apps/core/prisma/migrations/202612220005_pdf_text/migration.sql"),
      readFileSync("checks/pdf-upgrade-verify.sql"),
    ]),
  });
  execFileSync("docker", [...args, "exec", "-T", "--user", "postgres", "db",
    "psql", "-X", "-d", "qaddem", "-v", "ON_ERROR_STOP=1"], {
    env: testEnv, stdio: ["pipe", "inherit", "inherit"],
    input: [
      'BEGIN; CREATE SCHEMA match_upgrade; SET LOCAL search_path TO match_upgrade;',
      `CREATE TABLE "MatchAnalysis" (
        id text PRIMARY KEY, "inputHash" text, result jsonb,
        "ownerId" text, "applicationId" text, "cvVersionId" text, "postingRevisionId" text
      );`,
      `CREATE UNIQUE INDEX "MatchAnalysis_ownerId_applicationId_cvVersionId_postingRevisionId_key"
        ON "MatchAnalysis" ("ownerId", "applicationId", "cvVersionId", "postingRevisionId");
        INSERT INTO "MatchAnalysis" (id, "inputHash", result, "ownerId", "applicationId", "cvVersionId", "postingRevisionId")
        VALUES ('legacy', 'original-hash', '{"score":73}', 'owner', 'application', 'cv', 'posting');`,
      readFileSync("apps/core/prisma/migrations/202612290001_match_execution/migration.sql", "utf8"),
      `DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM "MatchAnalysis" WHERE id = 'legacy' AND "inputHash" = 'original-hash'
          AND result = '{"score":73}' AND mode = 'SIMULATION' AND language IS NULL) THEN
          RAISE EXCEPTION 'Legacy match identity or result changed';
        END IF;
        INSERT INTO "MatchAnalysis" (id, "inputHash", mode, language, "ownerId", "applicationId", "cvVersionId", "postingRevisionId")
          VALUES ('new', 'new-hash', 'OFFLINE', 'ar', 'owner', 'application', 'cv', 'posting');
        BEGIN
          INSERT INTO "MatchAnalysis" (id, mode) VALUES ('invalid', 'OFFLINE');
          RAISE EXCEPTION 'Offline result accepted without a language';
        EXCEPTION WHEN check_violation THEN NULL;
        END;
      END $$; ROLLBACK;`,
    ].join("\n"),
  });
  // Rehearse PB1 upgrade and rollback with the original owner, session, and
  // Google link in a disposable schema. Rollback is for pre-enrollment data.
  execFileSync("docker", [...args, "exec", "-T", "--user", "postgres", "db",
    "psql", "-X", "-d", "qaddem", "-v", "ON_ERROR_STOP=1"], {
    env: testEnv, stdio: ["pipe", "inherit", "inherit"],
    input: Buffer.concat([
      readFileSync("checks/public-auth-upgrade.sql"),
      readFileSync("apps/core/prisma/migrations/202612190001_auth/migration.sql"),
      readFileSync("apps/core/prisma/migrations/202612190002_google/migration.sql"),
      readFileSync("checks/public-auth-upgrade-seed.sql"),
      readFileSync("apps/core/prisma/migrations/202612290001_public_identity/migration.sql"),
      readFileSync("checks/public-auth-upgrade-verify.sql"),
      readFileSync("apps/core/prisma/rollbacks/202612290001_public_identity.sql"),
      Buffer.from(`DO $$ BEGIN
        IF (SELECT "singleton" FROM "Owner" WHERE email = 'original@example.test') IS DISTINCT FROM 1
          OR NOT EXISTS (SELECT 1 FROM "GoogleIdentity" WHERE subject = 'synthetic-subject')
          OR NOT EXISTS (SELECT 1 FROM "Session" WHERE "tokenHash" = 'synthetic-session')
          OR EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'pb1_rehearsal'
            AND table_name = 'Owner' AND column_name IN ('passwordHash', 'singleton') AND is_nullable = 'YES')
        THEN RAISE EXCEPTION 'PB1 rollback did not restore private enrollment'; END IF;
      END $$; ROLLBACK;`),
    ]),
  });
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
    env: testEnv, input: fixtureScript("auth"), stdio: ["pipe", "inherit", "inherit"],
  });
  execFileSync("docker", [...args, "exec", "-T", "core", "node", "-", password], {
    env: testEnv, input: readFileSync("checks/google.cjs"), stdio: ["pipe", "inherit", "inherit"],
  });
  // Start Mailpit without publishing a host port in this isolated project.
  compose("run", "--no-deps", "--use-aliases", "-d", "mailpit");
  execFileSync("docker", [...args, "exec", "-T", "-e", "QADDEM_LOCAL_BETA=1", "core", "node", "-"], {
    env: testEnv, input: readFileSync("checks/public-auth.cjs"), stdio: ["pipe", "inherit", "inherit"],
  });
  // Stop the polling worker so the deterministic queue test controls each claim.
  compose("stop", "core");
  execFileSync("docker", [...args, "run", "--rm", "--no-deps", "-T", "core", "node", "-"], {
    env: testEnv, input: fixtureScript("jobs"), stdio: ["pipe", "inherit", "inherit"],
  });
  compose("down", "--remove-orphans");
  compose("up", "--wait", "core");
  execFileSync("docker", [...args, "exec", "-T", "core", "node", "-"], {
    env: testEnv, input: fixtureScript("document-persistence"), stdio: ["pipe", "inherit", "inherit"],
  });
});
