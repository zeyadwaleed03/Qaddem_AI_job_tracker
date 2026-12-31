const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { Database } = require("./apps/core/dist/database.js");
const { tokenHash } = require("./apps/core/dist/auth/session.js");

const email = "owner@example.test";
const password = process.argv[2];
const origin = "http://localhost:3000";
const base = "http://web:3000/api";
const call = (path, options = {}) => fetch(base + path, options);
const post = (path, body, cookie, requestOrigin = origin) => call(path, {
  method: "POST", headers: { origin: requestOrigin, "content-type": "application/json",
    ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
});

async function verify() {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      if ((await call("/healthz")).ok) break;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const db = new Database();
  try {
    for (const path of ["auth/me", "auth/onboarding", "applications", "documents", "ai-coach", "discovery", "notifications", "jobs"]) {
      assert.equal((await call("/" + path)).status, 401);
    }
    const invalidOrigin = await post("/auth/login", { email, password }, undefined, "http://other.test");
    assert.equal(invalidOrigin.status, 403);
    assert.equal((await invalidOrigin.json()).message, `Invalid request origin. Open ${origin} and try again.`);
    assert.equal((await post("/auth/login", { email, password }, undefined, "http://127.0.0.1:3000")).status, 403);
    for (const credentials of [{ email: "other@example.test", password }, { email, password: "wrong-password" }]) {
      const invalidLogin = await post("/auth/login", credentials);
      assert.equal(invalidLogin.status, 401);
      assert.equal((await invalidLogin.json()).message, "Email or password is incorrect.");
    }
    const login = await post("/auth/login", { email, password });
    assert.equal(login.status, 200);
    const header = login.headers.get("set-cookie");
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    const cookie = header.split(";")[0];
    const owner = await db.owner.findUniqueOrThrow({ where: { singleton: 1 } });
    assert.notEqual(owner.passwordHash, password);
    assert.ok(await db.session.findUnique({ where: { tokenHash: tokenHash(cookie.split("=")[1]) } }));
    const me = await call("/auth/me", { headers: { cookie } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).email, email);
    assert.equal((await post("/auth/onboarding/complete", {}, undefined)).status, 401);
    assert.equal((await post("/auth/onboarding/complete", {}, cookie, "http://other.test")).status, 403);
    const onboarding = await call("/auth/onboarding", { headers: { cookie } });
    assert.equal(onboarding.status, 200);
    assert.deepEqual(await onboarding.json(), { completed: false });
    for (let attempt = 0; attempt < 2; attempt++) {
      const completed = await post("/auth/onboarding/complete", {}, cookie);
      assert.equal(completed.status, 200);
      assert.deepEqual(await completed.json(), { completed: true });
    }
    assert.equal((await db.owner.findUniqueOrThrow({ where: { id: owner.id }, select: { onboardingCompleted: true } })).onboardingCompleted, true);
    const [ownerGrants] = await db.$queryRawUnsafe(
      `SELECT has_column_privilege(current_user, '"Owner"', 'onboardingCompleted', 'UPDATE') AS onboarding,
              has_column_privilege(current_user, '"Owner"', 'passwordHash', 'UPDATE') AS password_hash,
              has_column_privilege(current_user, '"Owner"', 'email', 'UPDATE') AS email,
              has_column_privilege(current_user, '"Owner"', 'singleton', 'UPDATE') AS provisioning_marker`);
    assert.equal(ownerGrants.onboarding, true);
    assert.equal(ownerGrants.password_hash, true);
    assert.equal(ownerGrants.email, false);
    assert.equal(ownerGrants.provisioning_marker, false);
    const scope = { cookie, origin, "content-type": "application/json" };
    const applicationRequest = (path, method = "GET", body) => call("/applications" + path, {
      method, headers: scope, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const foreign = await db.application.findFirstOrThrow({ where: { ownerId: { not: owner.id } } });
    for (const [path, method, body] of [
      ["/" + foreign.id, "GET"],
      ["/" + foreign.id, "PATCH", { role: "Unauthorized edit" }],
      ["/" + foreign.id + "/notes", "POST", { text: "Unauthorized note" }],
      ["/" + foreign.id, "DELETE"],
    ]) {
      assert.equal((await applicationRequest(path, method, body)).status, 404);
    }
    assert.equal((await db.application.findUniqueOrThrow({ where: { id: foreign.id } })).role, foreign.role);
    const initialList = await applicationRequest("");
    assert.equal(initialList.status, 200);
    assert.deepEqual(await initialList.json(), []);
    for (const invalid of [
      { company: "", role: "Engineer" },
      { company: "Synthetic", role: "Engineer", ownerId: foreign.ownerId },
      { company: "Synthetic", role: "Engineer", url: "javascript:alert(1)" },
      { company: "Synthetic", role: "Engineer", stage: "APPLIED" },
    ]) assert.equal((await applicationRequest("", "POST", invalid)).status, 400);
    const created = await applicationRequest("", "POST", {
      company: "Synthetic Studio", role: "Test Engineer", url: "https://example.test/job",
      source: "Manual", location: "Remote", postingText: "First synthetic posting",
    });
    assert.equal(created.status, 201);
    const entry = await created.json();
    const path = "/" + entry.id;
    assert.equal(entry.stage, "WISHLIST");
    assert.deepEqual(entry.stageHistory.map(change => change.toStage), ["WISHLIST"]);
    assert.deepEqual(entry.postingRevisions.map(revision => revision.text), ["First synthetic posting"]);
    assert.equal((await applicationRequest(path, "PATCH", { stage: "OFFER" })).status, 409);
    assert.equal((await applicationRequest(path, "PATCH", { stage: "invented" })).status, 400);
    for (const invalid of [{}, { company: null }, { postingText: null }, { stage: null }, { ownerId: foreign.ownerId }]) {
      assert.equal((await applicationRequest(path, "PATCH", invalid)).status, 400);
    }
    assert.equal((await applicationRequest(path + "/notes", "POST", { text: "   " })).status, 400);
    assert.equal((await applicationRequest(path, "PATCH", { stage: "APPLIED", role: "Updated Engineer" })).status, 200);
    const concurrent = await Promise.all([
      applicationRequest(path, "PATCH", { postingText: "Second synthetic posting" }),
      applicationRequest(path, "PATCH", { postingText: "Third synthetic posting" }),
    ]);
    assert.deepEqual(concurrent.map(response => response.status), [200, 200]);
    assert.equal((await applicationRequest(path + "/notes", "POST", { text: "Synthetic follow-up" })).status, 201);
    const detail = await (await applicationRequest(path)).json();
    assert.equal(detail.role, "Updated Engineer");
    assert.ok(detail.appliedAt);
    assert.deepEqual(detail.stageHistory.map(change => [change.fromStage, change.toStage]), [
      [null, "WISHLIST"], ["WISHLIST", "APPLIED"],
    ]);
    assert.deepEqual(detail.postingRevisions.map(revision => revision.revision), [1, 2, 3]);
    assert.equal(detail.notes[0].text, "Synthetic follow-up");
    const list = await (await applicationRequest("")).json();
    assert.deepEqual(list.map(item => item.id), [entry.id]);
    assert.equal((await applicationRequest(path, "DELETE")).status, 204);
    assert.equal((await applicationRequest(path)).status, 404);
    assert.equal(await db.postingRevision.count({ where: { applicationId: entry.id } }), 0);
    assert.equal(await db.applicationNote.count({ where: { applicationId: entry.id } }), 0);
    assert.equal(await db.stageChange.count({ where: { applicationId: entry.id } }), 0);
    console.log("Application CRUD, revision concurrency, history, validation and owner isolation verified.");
    const documentRequest = (path, method = "GET", body) => call("/documents" + path, {
      method, headers: scope, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const pdf = Buffer.from(fixtures["synthetic-cv"], "base64");
    const pdf2 = Buffer.from(fixtures["synthetic-cv-v2"], "base64");
    const foreignDocument = await db.document.create({ data: {
      ownerId: foreign.ownerId, title: "Foreign CV",
      versions: { create: { revision: 1, filename: "foreign.pdf", size: pdf.length, status: "STORED" } },
    }, include: { versions: true } });
    const foreignVersion = foreignDocument.versions[0];
    assert.deepEqual(await (await documentRequest("")).json(), []);
    assert.equal((await documentRequest("/versions/" + foreignVersion.id + "/download-link", "POST")).status, 404);
    assert.equal((await documentRequest("/versions/" + foreignVersion.id + "/text")).status, 404);
    assert.equal((await documentRequest("/versions/" + foreignVersion.id + "/upload-link", "POST")).status, 404);
    assert.equal((await documentRequest("/" + foreignDocument.id + "/versions", "POST", { filename: "new.pdf", size: pdf.length })).status, 404);
    for (const invalid of [
      { title: "CV", filename: "../unsafe.pdf", size: pdf.length },
      { title: "CV", filename: "test.pdf", size: 5 * 1024 * 1024 + 1 },
      { title: "CV", filename: "test.pdf", size: "123" },
      { title: "CV", filename: "test.pdf", size: pdf.length, ownerId: foreign.ownerId },
    ]) assert.equal((await documentRequest("", "POST", invalid)).status, 400);

    const reserved = await documentRequest("", "POST", { title: "Synthetic CV", filename: "cv.pdf", size: pdf.length });
    assert.equal(reserved.status, 201);
    const reservation = await reserved.json();
    const versionPath = "/versions/" + reservation.version.id;
    assert.equal((await documentRequest(versionPath + "/download-link", "POST")).status, 409);
    assert.equal((await documentRequest(versionPath + "/text")).status, 409);
    const uploadPdf = (url, bytes, type = "application/pdf") => call(url.slice("/api".length), {
      method: "PUT", headers: { cookie, origin, "content-type": type }, body: bytes,
    });
    assert.equal((await uploadPdf(reservation.url, pdf, "text/plain")).status, 415);
    assert.equal((await uploadPdf(reservation.url, Buffer.alloc(pdf.length, 65))).status, 400);
    assert.equal((await uploadPdf(reservation.url, pdf.subarray(1))).status, 400);
    const tampered = reservation.url.replace(/signature=./, "signature=g");
    assert.equal((await uploadPdf(tampered, pdf)).status, 400);
    const savedVersion = await uploadPdf(reservation.url, pdf);
    assert.equal(savedVersion.status, 200);
    assert.equal((await savedVersion.json()).status, "STORED");
    assert.equal((await uploadPdf(reservation.url, pdf)).status, 409);
    const downloadLink = await documentRequest(versionPath + "/download-link", "POST");
    assert.equal(downloadLink.status, 201);
    const link = await downloadLink.json();
    const downloaded = await call(link.url.slice("/api".length), { headers: { cookie } });
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.headers.get("content-type"), "application/pdf");
    assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()), pdf);
    assert.equal((await call(link.url.slice("/api".length))).status, 401);

    const appForCv = await (await applicationRequest("", "POST", { company: "Synthetic", role: "CV attachment" })).json();
    const appPath = "/" + appForCv.id;
    assert.equal((await applicationRequest(appPath, "PATCH", { cvVersionId: foreignVersion.id })).status, 404);
    assert.equal((await applicationRequest(appPath, "PATCH", { cvVersionId: reservation.version.id })).status, 200);
    const next = await (await documentRequest("/" + reservation.documentId + "/versions", "POST", { filename: "cv-v2.pdf", size: pdf2.length })).json();
    assert.equal(next.version.revision, 2);
    assert.equal((await applicationRequest(appPath, "PATCH", { cvVersionId: next.version.id })).status, 404);
    assert.equal((await uploadPdf(next.url, pdf2)).status, 200);
    assert.equal((await (await applicationRequest(appPath)).json()).cvVersionId, reservation.version.id);
    const docList = await (await documentRequest("")).json();
    assert.deepEqual(docList.map(item => item.id), [reservation.documentId]);
    assert.deepEqual(docList[0].versions.map(item => item.revision), [2, 1]);
    assert.equal((await applicationRequest(appPath, "PATCH", { cvVersionId: null })).status, 200);

    const { DocumentLinks } = require("./apps/core/dist/documents/document-links.js");
    const signer = new DocumentLinks();
    const expiredLink = new URL(signer.create("download", owner.id, reservation.version.id, Date.now() - 600000).url, origin);
    assert.throws(() => signer.verify("download", owner.id, reservation.version.id,
      expiredLink.searchParams.get("expires"), expiredLink.searchParams.get("signature")), error => error.status === 403);
    const currentLink = new URL(signer.create("upload", owner.id, reservation.version.id).url, origin);
    for (const [operation, identity, version] of [
      ["download", owner.id, reservation.version.id], ["upload", foreign.ownerId, reservation.version.id],
      ["upload", owner.id, next.version.id],
    ]) assert.throws(() => signer.verify(operation, identity, version,
      currentLink.searchParams.get("expires"), currentLink.searchParams.get("signature")), error => error.status === 403);
    // The upload transaction creates exactly one durable job per stored version.
    let jobs;
    for (let attempt = 0; attempt < 30; attempt++) {
      jobs = await (await call("/jobs", { headers: scope })).json();
      if (jobs.length === 2 && jobs.every(job => job.status === "SUCCEEDED")) break;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.equal(jobs.length, 2);
    assert.ok(jobs.every(job => job.status === "SUCCEEDED" && job.attempts === 1 && job.failure === null));
    assert.deepEqual(new Set(jobs.map(job => job.documentVersionId)), new Set([reservation.version.id, next.version.id]));
    assert.equal((await call("/jobs/" + jobs[0].id + "/retry", { method: "POST", headers: scope })).status, 409);
    assert.equal((await call("/jobs/" + randomUUID() + "/retry", { method: "POST", headers: scope })).status, 404);
    assert.equal((await call("/jobs/" + jobs[0].id + "/retry", { method: "POST", headers: { origin } })).status, 401);
    await db.job.update({ where: { id: jobs[0].id }, data: { status: "FAILED", attempts: 3, failure: "PROCESSING_FAILED", checksum: null, extractionStatus: null, extractedText: null } });
    assert.equal((await call("/jobs/" + jobs[0].id + "/retry", { method: "POST", headers: scope })).status, 204);
    for (let attempt = 0; attempt < 30; attempt++) {
      jobs = await (await call("/jobs", { headers: scope })).json();
      if (jobs.every(job => job.status === "SUCCEEDED")) break;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.ok(jobs.every(job => job.status === "SUCCEEDED" && job.attempts === 1));
    assert.ok(jobs.every(job => job.extractionStatus === "READY" && !("extractedText" in job)));
    const firstText = await (await documentRequest(versionPath + "/text")).json();
    const secondText = await (await documentRequest("/versions/" + next.version.id + "/text")).json();
    assert.equal(firstText.versionId, reservation.version.id);
    assert.equal(secondText.versionId, next.version.id);
    assert.equal(firstText.status, "READY");
    assert.ok(firstText.text.includes("Software Engineer - PostgreSQL"));
    assert.ok(firstText.text.includes("مهندس برمجيات"));
    assert.ok(secondText.text.includes("Platform Engineer - Kubernetes"));
    assert.ok(secondText.text.includes("مهندس نظم"));
    assert.equal((await call("/documents" + versionPath + "/text")).status, 401);
    console.log("Owner-scoped bilingual text previews preserve distinct version results.");
    console.log("Document uploads produced exactly one completed background job per version.");
    console.log("Private PDF upload/download, versions, attachment, expiry, replay and owner isolation verified.");
    const expired = randomBytes(32).toString("hex");
    await db.session.create({ data: { tokenHash: tokenHash(expired), ownerId: owner.id, expiresAt: new Date(0) } });
    const expiredSession = await call("/auth/me", { headers: { cookie: "qaddem=" + expired } });
    assert.equal(expiredSession.status, 401);
    assert.equal((await expiredSession.json()).message, "Your session is invalid or expired. Sign in again.");
    assert.equal((await post("/auth/logout", {}, cookie, "http://other.test")).status, 403);
    assert.equal((await post("/auth/logout", {}, cookie)).status, 204);
    assert.equal((await call("/auth/me", { headers: { cookie } })).status, 401);
    assert.equal((await post("/auth/login", { email, password: "wrong-password" })).status, 401);
    assert.equal((await post("/auth/login", { email, password: "wrong-password" })).status, 401);
    const rateLimited = await post("/auth/login", { email, password });
    assert.equal(rateLimited.status, 429);
    assert.equal((await rateLimited.json()).message, "Too many attempts. Try again in a minute.");
    assert.deepEqual(await (await call("/auth/registration/status")).json(), { enabled: false });
    const syntheticPassword = "Synthetic!12345";
    assert.equal((await post("/auth/register", {
      email, password: syntheticPassword, confirmPassword: syntheticPassword,
    })).status, 404);
    assert.equal((await post("/auth/reset/start", { email })).status, 404);
  } finally {
    await db.$disconnect();
  }
}
verify();
