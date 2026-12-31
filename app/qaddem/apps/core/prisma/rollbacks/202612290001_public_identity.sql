-- Run only against a stopped, backed-up rehearsal database.
-- With enrolled beta users, keep the migration and close enrollment instead.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Owner" WHERE "singleton" IS NULL OR "passwordHash" IS NULL) THEN
    RAISE EXCEPTION 'Cannot restore single-owner schema with self-service accounts';
  END IF;

  ALTER TABLE "Owner"
    ALTER COLUMN "singleton" SET DEFAULT 1,
    ALTER COLUMN "singleton" SET NOT NULL,
    ALTER COLUMN "passwordHash" SET NOT NULL;

  ALTER TABLE "OAuthAttempt" DROP COLUMN "linkPasswordHash";
  DROP TABLE "AuthChallenge";
  DROP TYPE "AuthChallengeKind";
  REVOKE UPDATE ("passwordHash") ON "Owner" FROM qaddem_core;
END $$;
