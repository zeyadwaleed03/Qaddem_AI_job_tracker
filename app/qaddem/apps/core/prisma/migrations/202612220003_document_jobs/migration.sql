CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');
CREATE TABLE "Job" (
  "id" UUID NOT NULL PRIMARY KEY,
  "ownerId" UUID NOT NULL REFERENCES "Owner"("id") ON DELETE CASCADE,
  "documentVersionId" UUID NOT NULL REFERENCES "DocumentVersion"("id") ON DELETE CASCADE,
  "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" BETWEEN 0 AND 3),
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "leaseToken" UUID,
  "leaseExpiresAt" TIMESTAMP(3),
  "checksum" TEXT,
  "failure" TEXT
);
CREATE UNIQUE INDEX "Job_documentVersionId_key" ON "Job"("documentVersionId");
CREATE INDEX "Job_status_availableAt_idx" ON "Job"("status", "availableAt");
CREATE INDEX "Job_status_leaseExpiresAt_idx" ON "Job"("status", "leaseExpiresAt");
CREATE INDEX "Job_ownerId_idx" ON "Job"("ownerId");

INSERT INTO "Job" ("id", "ownerId", "documentVersionId")
SELECT gen_random_uuid(), d."ownerId", v."id"
FROM "DocumentVersion" v JOIN "Document" d ON d."id" = v."documentId"
JOIN "Owner" o ON o."id" = d."ownerId"
WHERE v."status" = 'STORED';

GRANT SELECT, INSERT ON "Job" TO qaddem_core;
GRANT UPDATE ("status", "attempts", "availableAt", "leaseToken", "leaseExpiresAt", "checksum", "failure") ON "Job" TO qaddem_core;
