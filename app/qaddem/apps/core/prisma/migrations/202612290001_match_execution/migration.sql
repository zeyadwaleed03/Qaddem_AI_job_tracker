CREATE TYPE "MatchMode" AS ENUM ('SIMULATION', 'KEYWORDS', 'OFFLINE');
CREATE TYPE "MatchLanguage" AS ENUM ('en', 'ar');

ALTER TABLE "MatchAnalysis"
  ADD COLUMN "mode" "MatchMode" NOT NULL DEFAULT 'SIMULATION',
  ADD COLUMN "language" "MatchLanguage",
  ADD CONSTRAINT "MatchAnalysis_mode_language_check"
    CHECK (("mode" = 'SIMULATION') = ("language" IS NULL));

DROP INDEX IF EXISTS "MatchAnalysis_ownerId_applicationId_cvVersionId_postingRevisionId_key";
CREATE UNIQUE INDEX IF NOT EXISTS "MatchAnalysis_input_identity_key"
  ON "MatchAnalysis" ("ownerId", "applicationId", "cvVersionId", "postingRevisionId", "inputHash");
