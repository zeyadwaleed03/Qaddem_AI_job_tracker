-- Keep the unique provisioning marker on the existing owner. Self-service
-- accounts omit it, so the private bootstrap command still provisions once.
ALTER TABLE "Owner"
  ALTER COLUMN "singleton" DROP DEFAULT,
  ALTER COLUMN "singleton" DROP NOT NULL,
  ALTER COLUMN "passwordHash" DROP NOT NULL;

ALTER TABLE "OAuthAttempt" ADD COLUMN "linkPasswordHash" TEXT;

CREATE TYPE "AuthChallengeKind" AS ENUM (
  'REGISTER', 'RESET', 'GOOGLE_CREATE', 'GOOGLE_CREATE_CODE',
  'GOOGLE_LINK', 'GOOGLE_LINK_PASSWORD'
);

CREATE TABLE "AuthChallenge" (
  "tokenHash" TEXT PRIMARY KEY,
  "kind" "AuthChallengeKind" NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT,
  "googleSubject" TEXT,
  "requiresEmailCode" BOOLEAN NOT NULL DEFAULT FALSE,
  "codeDigest" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "sends" INTEGER NOT NULL DEFAULT 0,
  "sentAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AuthChallenge_expiresAt_idx" ON "AuthChallenge"("expiresAt");

GRANT SELECT, INSERT, DELETE ON "AuthChallenge" TO qaddem_core;
GRANT UPDATE ("kind", "codeDigest", "attempts", "sends", "sentAt")
  ON "AuthChallenge" TO qaddem_core;
GRANT UPDATE ("passwordHash") ON "Owner" TO qaddem_core;
