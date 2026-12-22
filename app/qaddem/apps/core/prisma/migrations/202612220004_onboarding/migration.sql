ALTER TABLE "Owner" ADD COLUMN "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false;
GRANT UPDATE ("onboardingCompleted") ON "Owner" TO qaddem_core;
