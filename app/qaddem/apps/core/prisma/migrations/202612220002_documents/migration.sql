CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'STORED');
CREATE TABLE "Document" (
  "id" UUID NOT NULL PRIMARY KEY,
  "ownerId" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Document_ownerId_idx" ON "Document"("ownerId");
CREATE TABLE "DocumentVersion" (
  "id" UUID NOT NULL PRIMARY KEY,
  "documentId" UUID NOT NULL REFERENCES "Document"("id") ON DELETE CASCADE,
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "filename" TEXT NOT NULL,
  "size" INTEGER NOT NULL CHECK ("size" > 0 AND "size" <= 5242880),
  "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "storedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "DocumentVersion_documentId_revision_key" ON "DocumentVersion"("documentId", "revision");
ALTER TABLE "Application" ADD COLUMN "cvVersionId" UUID REFERENCES "DocumentVersion"("id") ON DELETE SET NULL;
GRANT SELECT, INSERT ON "Document" TO qaddem_core;
GRANT UPDATE ("title") ON "Document" TO qaddem_core;
GRANT SELECT, INSERT, UPDATE ON "DocumentVersion" TO qaddem_core;
