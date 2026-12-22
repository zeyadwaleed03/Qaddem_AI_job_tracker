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
    const expected = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
    assert.equal(document.versions.length, 2);
    for (const version of document.versions) {
      assert.equal(version.status, "STORED");
      assert.deepEqual(await stored.get(version.id), expected);
    }
    const jobs = await db.job.findMany({ where: { ownerId: owner.id } });
    assert.equal(jobs.length, 3);
    assert.ok(jobs.every(job => job.status === "SUCCEEDED" && job.checksum));
    console.log("PDF version metadata and bytes survived recreation.");
  } finally {
    await db.$disconnect();
  }
}
verify();
