import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { DocumentJob } from "@qaddem/contracts";
import type { PdfTextResult } from "../documents/pdf-text";
import { Database } from "../database";
import type { Job, Prisma } from "../generated/prisma/client";

const maxAttempts = 3;
const leaseSeconds = 30;

type JobSummary = Pick<Job, "id" | "documentVersionId" | "status" | "attempts" | "failure" | "extractionStatus">;

function serialize(job: JobSummary): DocumentJob {
  return {
    id: job.id, documentVersionId: job.documentVersionId, status: job.status,
    attempts: job.attempts, extractionStatus: job.extractionStatus,
    failure: job.failure === "LEASE_EXPIRED" ? "LEASE_EXPIRED" : job.failure ? "PROCESSING_FAILED" : null,
  };
}

@Injectable()
export class JobsService {
  constructor(private readonly db: Database) {}

  enqueue(tx: Prisma.TransactionClient, ownerId: string, documentVersionId: string) {
    return tx.job.createMany({
      data: { ownerId, documentVersionId },
      skipDuplicates: true,
    });
  }

  async list(ownerId: string): Promise<DocumentJob[]> {
    const jobs = await this.db.job.findMany({
      where: { ownerId, documentVersion: { document: { ownerId } } },
      select: { id: true, documentVersionId: true, status: true, attempts: true, failure: true, extractionStatus: true },
    });
    return jobs.map(serialize);
  }

  async retry(ownerId: string, id: string) {
    const where = { id, ownerId, documentVersion: { status: "STORED" as const, document: { ownerId } } };
    const updated = await this.db.job.updateMany({
      where: { ...where, status: "FAILED" },
      data: { status: "QUEUED", attempts: 0, availableAt: new Date(), failure: null, checksum: null, extractionStatus: null, extractedText: null },
    });
    if (updated.count) return;
    if (!await this.db.job.findFirst({ where, select: { id: true } })) throw new NotFoundException("Job not found.");
    throw new ConflictException("Only failed jobs can be retried.");
  }

  async claim(): Promise<Job | undefined> {
    // Exhausted claims must become visible for review even when the previous process died.
    await this.db.job.updateMany({
      where: { status: "RUNNING", attempts: maxAttempts, leaseExpiresAt: { lte: new Date() } },
      data: { status: "FAILED", failure: "LEASE_EXPIRED", leaseToken: null, leaseExpiresAt: null },
    });
    const token = randomUUID();
    const rows = await this.db.$queryRaw<Job[]>`
      WITH candidate AS (
        SELECT "id" FROM "Job"
        WHERE "attempts" < ${maxAttempts}
          AND (("status" = 'QUEUED' AND "availableAt" <= CURRENT_TIMESTAMP)
            OR ("status" = 'RUNNING' AND "leaseExpiresAt" <= CURRENT_TIMESTAMP))
        ORDER BY "availableAt", "id" LIMIT 1 FOR UPDATE SKIP LOCKED
      )
      UPDATE "Job" j SET "status" = 'RUNNING', "attempts" = j."attempts" + 1,
        "leaseToken" = ${token}::uuid,
        "leaseExpiresAt" = CURRENT_TIMESTAMP + ${leaseSeconds} * INTERVAL '1 second',
        "failure" = NULL
      FROM candidate WHERE j."id" = candidate."id" RETURNING j.*
    `;
    return rows[0];
  }

  private activeClaim(job: Job) {
    return { id: job.id, status: "RUNNING" as const, leaseToken: job.leaseToken, leaseExpiresAt: { gt: new Date() } };
  }

  async succeed(job: Job, result: PdfTextResult & { checksum: string }) {
    return this.db.job.updateMany({
      where: this.activeClaim(job),
      data: { status: "SUCCEEDED", checksum: result.checksum, extractionStatus: result.status, extractedText: result.text, leaseToken: null, leaseExpiresAt: null, failure: null },
    });
  }

  async fail(job: Job) {
    return this.db.job.updateMany({
      where: this.activeClaim(job),
      data: {
        status: job.attempts >= maxAttempts ? "FAILED" : "QUEUED",
        availableAt: new Date(Date.now() + 1000 * 2 ** job.attempts),
        leaseToken: null, leaseExpiresAt: null, failure: "PROCESSING_FAILED",
      },
    });
  }
}
