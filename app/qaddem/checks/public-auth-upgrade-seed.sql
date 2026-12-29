INSERT INTO "Owner" (id, email, "passwordHash")
  VALUES ('a0000000-0000-4000-8000-000000000001', 'original@example.test', 'synthetic-hash');
INSERT INTO "Session" ("tokenHash", "ownerId", "expiresAt")
  VALUES ('synthetic-session', 'a0000000-0000-4000-8000-000000000001', now() + interval '8 hours');
INSERT INTO "GoogleIdentity" (subject, "ownerId")
  VALUES ('synthetic-subject', 'a0000000-0000-4000-8000-000000000001');
