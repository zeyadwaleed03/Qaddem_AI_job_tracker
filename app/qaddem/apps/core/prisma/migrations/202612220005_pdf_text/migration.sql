CREATE TYPE "PdfExtractionStatus" AS ENUM ('READY', 'NO_TEXT', 'INVALID_PDF');
ALTER TABLE "Job" ADD COLUMN "extractionStatus" "PdfExtractionStatus";
ALTER TABLE "Job" ADD COLUMN "extractedText" TEXT;

-- Previous integrity-only results and active claims must be processed again.
UPDATE "Job"
SET "status" = 'QUEUED', "attempts" = 0, "availableAt" = CURRENT_TIMESTAMP,
    "leaseToken" = NULL, "leaseExpiresAt" = NULL, "checksum" = NULL, "failure" = NULL
WHERE "status" IN ('SUCCEEDED', 'RUNNING');

ALTER TABLE "Job" ADD CONSTRAINT "Job_extraction_status_check"
  CHECK (("status" = 'SUCCEEDED') = ("extractionStatus" IS NOT NULL));
ALTER TABLE "Job" ADD CONSTRAINT "Job_extraction_text_check"
  CHECK (("extractionStatus" IS NOT DISTINCT FROM 'READY'::"PdfExtractionStatus") = ("extractedText" IS NOT NULL));
GRANT UPDATE ("extractionStatus", "extractedText") ON "Job" TO qaddem_core;
