import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { matchResultSchema, type MatchAnalysis, type MatchRequestInput } from "@qaddem/contracts";
import { Database } from "../database";
import type { Prisma } from "../generated/prisma/client";
import { matchInputHash, matchModel, matchPromptVersion } from "./coach-client";

const matchSelect = {
  id: true,
  applicationId: true,
  cvVersionId: true,
  postingRevisionId: true,
  model: true,
  promptVersion: true,
  createdAt: true,
  completedAt: true,
  result: true,
  cvVersion: { select: { revision: true } },
  postingRevision: { select: { revision: true } },
  job: { select: { status: true, attempts: true, failure: true } },
} satisfies Prisma.MatchAnalysisSelect;

type MatchRow = Prisma.MatchAnalysisGetPayload<{ select: typeof matchSelect }>;

function serialize(row: MatchRow): MatchAnalysis {
  if (!row.job) throw new Error("Match job is missing.");
  return {
    id: row.id,
    applicationId: row.applicationId,
    cvVersionId: row.cvVersionId,
    cvVersionRevision: row.cvVersion.revision,
    postingRevisionId: row.postingRevisionId,
    postingRevision: row.postingRevision.revision,
    status: row.job.status,
    attempts: row.job.attempts,
    failure: row.job.failure === "LEASE_EXPIRED" ? "LEASE_EXPIRED" : row.job.failure ? "PROCESSING_FAILED" : null,
    model: row.model,
    promptVersion: row.promptVersion,
    result: row.result === null ? null : matchResultSchema.parse(row.result),
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class AiCoachService {
  constructor(private readonly db: Database) {}

  async request(ownerId: string, input: MatchRequestInput): Promise<{ match: MatchAnalysis; reused: boolean; created: boolean }> {
    return this.db.$transaction(async tx => {
      const owned = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Application"
        WHERE "id" = ${input.applicationId}::uuid AND "ownerId" = ${ownerId}::uuid
        FOR UPDATE
      `;
      if (!owned.length) throw new NotFoundException("Application not found.");

      const cvVersion = await tx.documentVersion.findFirst({
        where: { id: input.cvVersionId, document: { ownerId } },
        select: { id: true, status: true },
      });
      if (!cvVersion) throw new NotFoundException("Document version not found.");
      if (cvVersion.status !== "STORED") throw new ConflictException("CV version is not stored yet.");

      const extraction = await tx.job.findFirst({
        where: {
          kind: "DOCUMENT_EXTRACTION",
          ownerId,
          documentVersionId: input.cvVersionId,
          status: "SUCCEEDED",
          extractionStatus: "READY",
          extractedText: { not: null },
          documentVersion: { status: "STORED", document: { ownerId } },
        },
        select: { extractedText: true },
      });
      if (!extraction?.extractedText) throw new ConflictException("CV version text is not ready.");

      const revision = input.postingRevisionId
        ? await tx.postingRevision.findFirst({
          where: {
            id: input.postingRevisionId,
            applicationId: input.applicationId,
            application: { ownerId },
          },
          select: { id: true, text: true },
        })
        : await tx.postingRevision.findFirst({
          where: { applicationId: input.applicationId, application: { ownerId } },
          orderBy: { revision: "desc" },
          select: { id: true, text: true },
        });
      if (!revision) {
        if (input.postingRevisionId) throw new NotFoundException("Posting revision not found.");
        throw new ConflictException("Add posting text to this application before requesting a match.");
      }

      const existing = await tx.matchAnalysis.findFirst({
        where: {
          ownerId,
          applicationId: input.applicationId,
          cvVersionId: input.cvVersionId,
          postingRevisionId: revision.id,
        },
        select: matchSelect,
      });
      if (existing) {
        const match = serialize(existing);
        return {
          match,
          reused: match.status === "SUCCEEDED" && match.result !== null,
          created: false,
        };
      }

      const row = await tx.matchAnalysis.create({
        data: {
          ownerId,
          applicationId: input.applicationId,
          cvVersionId: input.cvVersionId,
          postingRevisionId: revision.id,
          model: matchModel,
          promptVersion: matchPromptVersion,
          inputHash: matchInputHash(extraction.extractedText, revision.text),
          job: { create: { ownerId, kind: "MATCH_ANALYSIS" } },
        },
        select: matchSelect,
      });
      return { match: serialize(row), reused: false, created: true };
    });
  }

  async list(ownerId: string, applicationId?: string): Promise<MatchAnalysis[]> {
    const rows = await this.db.matchAnalysis.findMany({
      where: { ownerId, ...(applicationId ? { applicationId } : {}) },
      select: matchSelect,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    return rows.map(serialize);
  }

  async get(ownerId: string, id: string): Promise<MatchAnalysis> {
    const row = await this.db.matchAnalysis.findFirst({ where: { id, ownerId }, select: matchSelect });
    if (!row) throw new NotFoundException("Match not found.");
    return serialize(row);
  }

  async retry(ownerId: string, id: string): Promise<void> {
    await this.db.$transaction(async tx => {
      const match = await tx.matchAnalysis.findFirst({
        where: { id, ownerId },
        select: { id: true, job: { select: { id: true, status: true } } },
      });
      if (!match) throw new NotFoundException("Match not found.");
      if (!match.job) throw new Error("Match job is missing.");
      if (match.job.status !== "FAILED") throw new ConflictException("Only failed matches can be retried.");
      const updated = await tx.job.updateMany({
        where: { id: match.job.id, ownerId, kind: "MATCH_ANALYSIS", status: "FAILED" },
        data: {
          status: "QUEUED", attempts: 0, availableAt: new Date(), failure: null,
          leaseToken: null, leaseExpiresAt: null,
        },
      });
      if (!updated.count) throw new ConflictException("Only failed matches can be retried.");
    });
  }
}
