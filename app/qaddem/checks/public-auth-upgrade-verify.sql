DO $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM "Owner" o JOIN "Session" s ON s."ownerId" = o.id
    JOIN "GoogleIdentity" g ON g."ownerId" = o.id
    WHERE o.id = 'a0000000-0000-4000-8000-000000000001'
      AND o."passwordHash" = 'synthetic-hash' AND o."singleton" = 1
      AND s."tokenHash" = 'synthetic-session' AND g.subject = 'synthetic-subject'
  ) THEN
    RAISE EXCEPTION 'PB1 migration changed the owner, session, or Google identity';
  END IF;
END $$;

INSERT INTO "Owner" (id, email)
  VALUES ('a0000000-0000-4000-8000-000000000002', 'google-account@example.test');
DELETE FROM "Owner" WHERE email = 'google-account@example.test';
