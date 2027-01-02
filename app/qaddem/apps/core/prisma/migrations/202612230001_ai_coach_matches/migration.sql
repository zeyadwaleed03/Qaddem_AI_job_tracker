-- Generalize durable jobs for AI match analysis and store validated fake match results.
CREATE TYPE "JobKind" AS ENUM ('DOCUMENT_EXTRACTION', 'MATCH_ANALYSIS');

ALTER TABLE "Job" ALTER COLUMN "documentVersionId" DROP NOT NULL;
ALTER TABLE "Job" ADD COLUMN "kind" "JobKind" NOT NULL DEFAULT 'DOCUMENT_EXTRACTION';
ALTER TABLE "Job" ADD COLUMN "matchAnalysisId" UUID;

CREATE TABLE "MatchAnalysis" (
  "id" UUID NOT NULL PRIMARY KEY,
  "ownerId" UUID NOT NULL REFERENCES "Owner"("id") ON DELETE CASCADE,
  "applicationId" UUID NOT NULL REFERENCES "Application"("id") ON DELETE CASCADE,
  "cvVersionId" UUID NOT NULL REFERENCES "DocumentVersion"("id") ON DELETE CASCADE,
  "postingRevisionId" UUID NOT NULL REFERENCES "PostingRevision"("id") ON DELETE CASCADE,
  "model" TEXT NOT NULL,
  "promptVersion" TEXT NOT NULL,
  "inputHash" TEXT NOT NULL,
  "result" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "MatchAnalysis_result_completed_check" CHECK (("result" IS NOT NULL) = ("completedAt" IS NOT NULL))
);

CREATE UNIQUE INDEX "MatchAnalysis_ownerId_applicationId_cvVersionId_postingRevisionId_key"
  ON "MatchAnalysis"("ownerId", "applicationId", "cvVersionId", "postingRevisionId");
CREATE INDEX "MatchAnalysis_ownerId_applicationId_createdAt_idx"
  ON "MatchAnalysis"("ownerId", "applicationId", "createdAt");

ALTER TABLE "Job" ADD CONSTRAINT "Job_matchAnalysisId_fkey"
  FOREIGN KEY ("matchAnalysisId") REFERENCES "MatchAnalysis"("id") ON DELETE CASCADE;
CREATE UNIQUE INDEX "Job_matchAnalysisId_key" ON "Job"("matchAnalysisId");

ALTER TABLE "Job" ADD CONSTRAINT "Job_target_check" CHECK (
  ("kind" = 'DOCUMENT_EXTRACTION' AND "documentVersionId" IS NOT NULL AND "matchAnalysisId" IS NULL)
  OR ("kind" = 'MATCH_ANALYSIS' AND "documentVersionId" IS NULL AND "matchAnalysisId" IS NOT NULL)
);

-- Extraction results belong only to document extraction jobs.
ALTER TABLE "Job" DROP CONSTRAINT "Job_extraction_status_check";
ALTER TABLE "Job" DROP CONSTRAINT "Job_extraction_text_check";
ALTER TABLE "Job" ADD CONSTRAINT "Job_extraction_status_check" CHECK (
  CASE WHEN "kind" = 'DOCUMENT_EXTRACTION'
    THEN (("status" = 'SUCCEEDED') = ("extractionStatus" IS NOT NULL))
    ELSE "extractionStatus" IS NULL
  END
);
ALTER TABLE "Job" ADD CONSTRAINT "Job_extraction_text_check" CHECK (
  "kind" <> 'DOCUMENT_EXTRACTION'
  OR (("extractionStatus" IS NOT DISTINCT FROM 'READY'::"PdfExtractionStatus") = ("extractedText" IS NOT NULL))
);

GRANT SELECT, INSERT ON "MatchAnalysis" TO qaddem_core;
GRANT UPDATE ("result", "completedAt") ON "MatchAnalysis" TO qaddem_core;
