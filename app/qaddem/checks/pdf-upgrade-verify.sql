DO $$
BEGIN
  IF (SELECT count(*) FROM "Job" WHERE "status" = 'QUEUED' AND "attempts" = 0
      AND "leaseToken" IS NULL AND "leaseExpiresAt" IS NULL
      AND "checksum" IS NULL AND "extractionStatus" IS NULL AND "extractedText" IS NULL) <> 2 THEN
    RAISE EXCEPTION 'Legacy completed or running jobs were not requeued';
  END IF;
  IF (SELECT count(*) FROM "Job" WHERE "status" = 'QUEUED' AND "attempts" = 1) <> 1 OR
     (SELECT count(*) FROM "Job" WHERE "status" = 'FAILED' AND "attempts" = 3) <> 1 THEN
    RAISE EXCEPTION 'Existing queued or failed attempts changed';
  END IF;
  BEGIN
    UPDATE "Job" SET "status" = 'SUCCEEDED' WHERE "status" = 'QUEUED';
    RAISE EXCEPTION 'Old integrity-only completion was accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END $$;
ROLLBACK;
