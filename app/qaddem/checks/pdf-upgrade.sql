BEGIN;
CREATE SCHEMA qaddem_pdf_upgrade AUTHORIZATION qaddem_migrator;
SET LOCAL ROLE qaddem_migrator;
SET LOCAL search_path TO qaddem_pdf_upgrade, pg_catalog;
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');
CREATE TABLE "Job" (
  "status" "JobStatus" NOT NULL,
  "attempts" INTEGER NOT NULL,
  "availableAt" TIMESTAMP(3) NOT NULL,
  "leaseToken" UUID,
  "leaseExpiresAt" TIMESTAMP(3),
  "checksum" TEXT,
  "failure" TEXT
);
INSERT INTO "Job" VALUES
  ('SUCCEEDED', 1, NOW(), NULL, NULL, 'legacy-checksum', NULL),
  ('RUNNING', 2, NOW(), gen_random_uuid(), NOW() + INTERVAL '30 seconds', NULL, NULL),
  ('QUEUED', 1, NOW() + INTERVAL '2 seconds', NULL, NULL, NULL, 'PROCESSING_FAILED'),
  ('FAILED', 3, NOW(), NULL, NULL, NULL, 'PROCESSING_FAILED');
