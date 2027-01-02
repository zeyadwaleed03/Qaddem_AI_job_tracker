const assert = require("node:assert/strict");
const { Database } = require("./apps/core/dist/database.js");
const { LocalObjectStorage } = require("./apps/core/dist/documents/local-object-storage.js");

async function verify() {
  const db = new Database();
  try {
    const owner = await db.owner.findUniqueOrThrow({ where: { email: "owner@example.test" } });
    const document = await db.document.findFirstOrThrow({
      where: { ownerId: owner.id, title: "Synthetic CV" }, include: { versions: true },
    });
    const stored = new LocalObjectStorage();
    const expected = [Buffer.from(fixtures["synthetic-cv"], "base64"), Buffer.from(fixtures["synthetic-cv-v2"], "base64")];
    assert.equal(document.versions.length, 2);
    for (const version of document.versions) {
      assert.equal(version.status, "STORED");
      assert.deepEqual(await stored.get(version.id), expected[version.revision - 1]);
    }
    const jobs = await db.job.findMany({ where: { ownerId: owner.id, kind: "DOCUMENT_EXTRACTION" } });
    assert.equal(jobs.length, 5);
    assert.ok(jobs.every(job => job.status === "SUCCEEDED" && job.checksum));
    assert.equal(jobs.filter(job => job.extractionStatus === "READY").length, 3);
    assert.equal(jobs.filter(job => job.extractionStatus === "NO_TEXT").length, 1);
    assert.equal(jobs.filter(job => job.extractionStatus === "INVALID_PDF").length, 1);
    assert.ok(jobs.find(job => job.documentVersionId === document.versions.find(version => version.revision === 1).id).extractedText.includes("مهندس برمجيات"));
    console.log("PDF version metadata and bytes survived recreation.");
  } finally {
    await db.$disconnect();
  }
}
verify();
