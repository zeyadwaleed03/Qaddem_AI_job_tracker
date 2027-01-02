ALTER TABLE "Document" ADD COLUMN "nextRevision" INTEGER NOT NULL DEFAULT 2;
UPDATE "Document" d
SET "nextRevision" = COALESCE((
  SELECT MAX(v."revision") + 1 FROM "DocumentVersion" v WHERE v."documentId" = d."id"
), 2);

GRANT UPDATE ("nextRevision") ON "Document" TO qaddem_core;
REVOKE UPDATE ON "DocumentVersion" FROM qaddem_core;
GRANT UPDATE ("status", "storedAt") ON "DocumentVersion" TO qaddem_core;

-- Prisma's previous index name is longer than PostgreSQL's identifier limit.
DROP INDEX "MatchAnalysis_ownerId_applicationId_cvVersionId_postingRevisionId_key";
CREATE UNIQUE INDEX "MatchAnalysis_input_identity_key"
  ON "MatchAnalysis"("ownerId", "applicationId", "cvVersionId", "postingRevisionId", "inputHash");
