CREATE TABLE "GoogleIdentity" (
  "subject" TEXT PRIMARY KEY,
  "ownerId" UUID NOT NULL UNIQUE REFERENCES "Owner"("id") ON DELETE CASCADE
);
CREATE TABLE "OAuthAttempt" (
  "stateHash" TEXT PRIMARY KEY,
  "verifier" TEXT NOT NULL,
  "nonce" TEXT NOT NULL,
  "linkSessionHash" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "OAuthAttempt_expiresAt_idx" ON "OAuthAttempt"("expiresAt");
GRANT SELECT, INSERT ON "GoogleIdentity" TO qaddem_core;
GRANT SELECT, INSERT, DELETE ON "OAuthAttempt" TO qaddem_core;
