CREATE TABLE "Owner" (
  "id" UUID NOT NULL PRIMARY KEY,
  "singleton" INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK ("singleton" = 1),
  "email" TEXT NOT NULL UNIQUE,
  "passwordHash" TEXT NOT NULL
);
CREATE TABLE "Session" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "ownerId" UUID NOT NULL REFERENCES "Owner"("id") ON DELETE CASCADE,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
GRANT SELECT, INSERT ON "Owner" TO qaddem_core;
GRANT SELECT, INSERT, DELETE ON "Session" TO qaddem_core;
