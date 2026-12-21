// Run via stdin inside the test core container. No seed endpoint or production fixture.
const assert = require("node:assert/strict");
const { Database } = require("./apps/core/dist/database.js");
const db = new Database();
const [, , mode, ownerId, id] = process.argv;
const data = { ownerId, id, company: "Synthetic Company", role: "Test Engineer" };

async function verify() {
  if (mode === "create") {
    const [permissions] = await db.$queryRaw`
      SELECT current_user AS role,
        has_schema_privilege(current_user, 'public', 'CREATE') AS ddl,
        has_table_privilege(current_user, '_prisma_migrations', 'UPDATE') AS migrations,
        has_database_privilege(current_user, 'postgres', 'CONNECT') AS other_db
    `;
    assert.deepEqual(permissions, {
      role: "qaddem_core", ddl: false, migrations: false, other_db: false,
    });
    await assert.rejects(db.$executeRaw`CREATE TABLE forbidden (id int)`, (error) =>
      error.code === "P2010" && JSON.stringify(error.meta).includes("42501")
    );
    await db.application.create({ data });
  }
  const saved = await db.application.findFirstOrThrow({
    where: { ownerId, id },
    select: { id: true, ownerId: true, company: true, role: true, stage: true },
  });
  assert.deepEqual(saved, { ...data, stage: "WISHLIST" });
}

verify().finally(() => db.$disconnect());
