const assert = require("node:assert/strict");
const { createHash, randomUUID } = require("node:crypto");
const { Database } = require("./apps/core/dist/database.js");
const { JobsService } = require("./apps/core/dist/jobs/jobs.service.js");
const { JobsWorker } = require("./apps/core/dist/jobs/jobs.worker.js");
const { DocumentProcessor } = require("./apps/core/dist/jobs/document-processor.js");
const { LocalObjectStorage } = require("./apps/core/dist/documents/local-object-storage.js");

async function verify() {
  const db = new Database();
  const jobs = new JobsService(db);
  const storage = new LocalObjectStorage();
  const worker = new JobsWorker(jobs, new DocumentProcessor(db, storage));
  const pdf = Buffer.from(fixtures["synthetic-cv"], "base64");
  const staleResult = { checksum: "stale", status: "READY", text: "stale" };
  try {
    const owner = await db.owner.findUniqueOrThrow({ where: { singleton: 1 }, select: { id: true } });
    const document = await db.document.create({
      data: { ownerId: owner.id, title: "Queue recovery fixture", versions: {
        create: { revision: 1, filename: "recovery.pdf", size: pdf.length, status: "STORED" },
      } },
      include: { versions: true },
    });
    const versionId = document.versions[0].id;
    await db.$transaction(async tx => {
      assert.equal((await jobs.enqueue(tx, owner.id, versionId)).count, 1);
      assert.equal((await jobs.enqueue(tx, owner.id, versionId)).count, 0);
    });
    const claims = (await Promise.all([jobs.claim(), jobs.claim()])).filter(Boolean);
    assert.equal(claims.length, 1);
    const first = claims[0];
    assert.equal(first.documentVersionId, versionId);
    assert.equal(first.attempts, 1);
    assert.deepEqual(await jobs.list(randomUUID()), []);
    await assert.rejects(jobs.retry(randomUUID(), first.id), error => error.status === 404);
    await assert.rejects(db.$executeRaw`UPDATE "Job" SET "ownerId" = "ownerId" WHERE "id" = ${first.id}::uuid`);
    await assert.rejects(db.$executeRaw`DELETE FROM "Job" WHERE "id" = ${first.id}::uuid`);

    // A stopped process loses its lease. A different claim fences its stale result.
    await db.job.update({ where: { id: first.id }, data: { leaseExpiresAt: new Date(0) } });
    const second = await jobs.claim();
    assert.equal(second.id, first.id);
    assert.equal(second.attempts, 2);
    assert.notEqual(second.leaseToken, first.leaseToken);
    assert.equal((await jobs.succeed(first, staleResult)).count, 0);
    assert.equal((await jobs.fail(first)).count, 0);
    await jobs.fail(second);
    assert.equal(await jobs.claim(), undefined, "retry must wait for backoff");
    await db.job.update({ where: { id: first.id }, data: { availableAt: new Date(0) } });
    await worker.runOnce(); // Missing object causes the third processing attempt to fail.
    let row = await db.job.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(row.status, "FAILED");
    assert.equal(row.attempts, 3);
    assert.equal(row.failure, "PROCESSING_FAILED");
    assert.equal(await jobs.claim(), undefined);

    await jobs.retry(owner.id, first.id);
    // Simulate failure of the final leased attempt during a second processing cycle.
    await db.job.update({ where: { id: first.id }, data: { attempts: 2 } });
    const finalClaim = await jobs.claim();
    await db.job.update({ where: { id: first.id }, data: { leaseExpiresAt: new Date(0) } });
    assert.equal(finalClaim.attempts, 3);
    assert.equal(await jobs.claim(), undefined);
    row = await db.job.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(row.status, "FAILED");
    assert.equal(row.failure, "LEASE_EXPIRED");
    assert.equal((await jobs.succeed(finalClaim, staleResult)).count, 0);

    await storage.put(versionId, pdf);
    await jobs.retry(owner.id, first.id);
    await worker.runOnce();
    row = await db.job.findUniqueOrThrow({ where: { id: first.id } });
    assert.equal(row.status, "SUCCEEDED");
    assert.equal(row.attempts, 1);
    assert.equal(row.checksum, createHash("sha256").update(pdf).digest("hex"));
    assert.equal(await jobs.claim(), undefined);
    assert.equal(await db.job.count({ where: { documentVersionId: versionId } }), 1);
    assert.equal(row.extractionStatus, "READY");
    assert.ok(row.extractedText.includes("مهندس برمجيات"));
    for (const [name, bytes, expected] of [
      ["scanned", Buffer.from(fixtures["synthetic-scan"], "base64"), "NO_TEXT"],
      ["malformed", Buffer.from("%PDF-1.4\n%%EOF\n"), "INVALID_PDF"],
    ]) {
      const fixture = await db.document.create({
        data: { ownerId: owner.id, title: name, versions: {
          create: { revision: 1, filename: name + ".pdf", size: bytes.length, status: "STORED" },
        } }, include: { versions: true },
      });
      const id = fixture.versions[0].id;
      await storage.put(id, bytes);
      await db.$transaction(tx => jobs.enqueue(tx, owner.id, id));
      await worker.runOnce();
      const result = await db.job.findUniqueOrThrow({ where: { documentVersionId: id } });
      assert.equal(result.status, "SUCCEEDED");
      assert.equal(result.attempts, 1);
      assert.equal(result.extractionStatus, expected);
      assert.equal(result.extractedText, null);
    }
    console.log("Scanned and malformed PDFs produce distinct terminal extraction statuses.");
    console.log("Atomic claims, bounded retries, lease recovery, replay fencing, ownership and failed-job retry verified.");
  } finally {
    await db.$disconnect();
  }
}
verify();
