ALTER TABLE "Application"
  ADD COLUMN "url" TEXT,
  ADD COLUMN "source" TEXT,
  ADD COLUMN "location" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3),
  ADD COLUMN "appliedAt" TIMESTAMP(3);

UPDATE "Application" SET "updatedAt" = "createdAt";
ALTER TABLE "Application" ALTER COLUMN "updatedAt" SET NOT NULL;

CREATE TABLE "PostingRevision" (
  "id" UUID NOT NULL PRIMARY KEY,
  "applicationId" UUID NOT NULL REFERENCES "Application"("id") ON DELETE CASCADE,
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "text" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "PostingRevision_applicationId_revision_key" ON "PostingRevision"("applicationId", "revision");

CREATE TABLE "ApplicationNote" (
  "id" UUID NOT NULL PRIMARY KEY,
  "applicationId" UUID NOT NULL REFERENCES "Application"("id") ON DELETE CASCADE,
  "text" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ApplicationNote_applicationId_createdAt_idx" ON "ApplicationNote"("applicationId", "createdAt");

CREATE TABLE "StageChange" (
  "id" UUID NOT NULL PRIMARY KEY,
  "applicationId" UUID NOT NULL REFERENCES "Application"("id") ON DELETE CASCADE,
  "sequence" INTEGER NOT NULL CHECK ("sequence" > 0),
  "fromStage" "Stage",
  "toStage" "Stage" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "StageChange_applicationId_sequence_key" ON "StageChange"("applicationId", "sequence");
INSERT INTO "StageChange" ("id", "applicationId", "sequence", "toStage", "createdAt")
  SELECT gen_random_uuid(), "id", 1, "stage", "createdAt" FROM "Application";

GRANT SELECT, INSERT ON "PostingRevision", "ApplicationNote", "StageChange" TO qaddem_core;
