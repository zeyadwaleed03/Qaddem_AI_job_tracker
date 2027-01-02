import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { DocumentJob, MatchFailure, MatchResult } from "@qaddem/contracts";
import type { PdfTextResult } from "../documents/pdf-text";
import { Database } from "../database";
import type { Job, JobKind, Prisma } from "../generated/prisma/client";

const maxAttempts = 3;
const leaseSeconds = 30;
const matchLeaseSeconds = 90;

function serialize(job: Pick<Job, "id" | "status" | "attempts" | "failure" | "extractionStatus"> & { documentVersionId: string }): DocumentJob {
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
      data: { ownerId, kind: "DOCUMENT_EXTRACTION", documentVersionId },
      skipDuplicates: true,
    });
  }

  async list(ownerId: string): Promise<DocumentJob[]> {
    const jobs = await this.db.job.findMany({
      where: {
        ownerId, kind: "DOCUMENT_EXTRACTION", documentVersionId: { not: null },
        documentVersion: { document: { ownerId } },
      },
      select: { id: true, documentVersionId: true, status: true, attempts: true, failure: true, extractionStatus: true },
    });
    return jobs.flatMap(job => job.documentVersionId
      ? [serialize({ ...job, documentVersionId: job.documentVersionId })]
      : []);
  }

  async retry(ownerId: string, id: string) {
    const where = {
      id, ownerId, kind: "DOCUMENT_EXTRACTION" as const,
      documentVersion: { status: "STORED" as const, document: { ownerId } },
    };
    const updated = await this.db.job.updateMany({
      where: { ...where, status: "FAILED" },
      data: { status: "QUEUED", attempts: 0, availableAt: new Date(), failure: null, checksum: null, extractionStatus: null, extractedText: null },
    });
    if (updated.count) return;
    if (!await this.db.job.findFirst({ where, select: { id: true } })) throw new NotFoundException("Job not found.");
    throw new ConflictException("Only failed jobs can be retried.");
  }

  async claim(kind?: JobKind): Promise<Job | undefined> {
    // Exhausted claims must become visible for review even when the previous process died.
    await this.db.job.updateMany({
      where: { kind, status: "RUNNING", attempts: maxAttempts, leaseExpiresAt: { lte: new Date() } },
      data: { status: "FAILED", failure: "LEASE_EXPIRED", leaseToken: null, leaseExpiresAt: null },
    });
    const token = randomUUID();
    const rows = await this.db.$queryRaw<Job[]>`
      WITH candidate AS (
        SELECT "id" FROM "Job"
        WHERE "attempts" < ${maxAttempts}
          AND (${kind ?? null}::"JobKind" IS NULL OR "kind" = ${kind ?? null}::"JobKind")
          AND (("status" = 'QUEUED' AND "availableAt" <= CURRENT_TIMESTAMP)
            OR ("status" = 'RUNNING' AND "leaseExpiresAt" <= CURRENT_TIMESTAMP))
        ORDER BY "availableAt", "id" LIMIT 1 FOR UPDATE SKIP LOCKED
      )
      UPDATE "Job" j SET "status" = 'RUNNING', "attempts" = j."attempts" + 1,
        "leaseToken" = ${token}::uuid,
        "leaseExpiresAt" = CURRENT_TIMESTAMP
          + CASE WHEN j."kind" = 'MATCH_ANALYSIS'
              THEN ${matchLeaseSeconds}::int ELSE ${leaseSeconds}::int
            END * INTERVAL '1 second',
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
      where: { ...this.activeClaim(job), kind: "DOCUMENT_EXTRACTION" },
      data: { status: "SUCCEEDED", checksum: result.checksum, extractionStatus: result.status, extractedText: result.text, leaseToken: null, leaseExpiresAt: null, failure: null },
    });
  }

  async succeedMatch(job: Job, result: MatchResult) {
    if (job.kind !== "MATCH_ANALYSIS" || !job.matchAnalysisId) return { count: 0 };
    return this.db.$transaction(async tx => {
      const updated = await tx.job.updateMany({
        where: { ...this.activeClaim(job), kind: "MATCH_ANALYSIS" },
        data: { status: "SUCCEEDED", leaseToken: null, leaseExpiresAt: null, failure: null },
      });
      if (!updated.count) return { count: 0 };
      const stored = await tx.matchAnalysis.updateMany({
        where: { id: job.matchAnalysisId!, ownerId: job.ownerId },
        data: { result: result as Prisma.InputJsonValue, completedAt: new Date() },
      });
      if (!stored.count) throw new Error("Match analysis not found.");
      return { count: stored.count };
    });
  }

  async fail(job: Job, failure: MatchFailure = "PROCESSING_FAILED") {
    const shouldRetryAutomatically = failure === "PROCESSING_FAILED" && job.attempts < maxAttempts;
    return this.db.job.updateMany({
      where: this.activeClaim(job),
      data: {
        status: shouldRetryAutomatically ? "QUEUED" : "FAILED",
        availableAt: new Date(Date.now() + 1000 * 2 ** job.attempts),
        leaseToken: null, leaseExpiresAt: null, failure,
      },
    });
  }
}
