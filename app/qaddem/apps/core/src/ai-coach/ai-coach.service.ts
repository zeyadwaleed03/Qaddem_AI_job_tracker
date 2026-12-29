import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { matchFailureSchema, matchRequestInputSchema, matchResultSchema, type MatchAnalysis, type MatchRequestInput } from "@qaddem/contracts";
import { Database } from "../database";
import type { Prisma } from "../generated/prisma/client";
import { isMatchRetryable, matchEngine, matchInputHash } from "./coach-client";
import { OfflineCoachClient } from "./offline-coach-client";

const matchSelect = {
  id: true,
  applicationId: true,
  cvVersionId: true,
  postingRevisionId: true,
  mode: true,
  language: true,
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
  const failure = row.job.failure ? matchFailureSchema.safeParse(row.job.failure).data ?? "PROCESSING_FAILED" : null;
  const result = row.result === null ? null : matchResultSchema.parse(row.result);
  // Prisma can load the match and its job on opposite sides of the completion commit.
  // Keep the client polling until the result and completed status are both visible.
  const status = row.job.status === "SUCCEEDED" && result === null ? "RUNNING" : row.job.status;
  return {
    id: row.id,
    applicationId: row.applicationId,
    cvVersionId: row.cvVersionId,
    cvVersionRevision: row.cvVersion.revision,
    postingRevisionId: row.postingRevisionId,
    postingRevision: row.postingRevision.revision,
    status,
    attempts: row.job.attempts,
    failure,
    retryable: row.job.status === "FAILED" && isMatchRetryable(failure),
    mode: row.mode,
    language: row.language,
    model: row.model,
    promptVersion: row.promptVersion,
    result,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class AiCoachService {
  constructor(private readonly db: Database, private readonly offline: OfflineCoachClient) {}

  async request(ownerId: string, input: MatchRequestInput): Promise<{ match: MatchAnalysis; reused: boolean; created: boolean }> {
    if (!matchRequestInputSchema.safeParse(input).success) {
      throw new BadRequestException("A match mode requires an exact posting revision and language.");
    }
    const mode = input.mode ?? "SIMULATION";
    const language = input.language ?? null;
    const { model, promptVersion } = matchEngine(mode);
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

      const inputHash = matchInputHash(extraction.extractedText, revision.text, model, promptVersion, mode, language);
      const existing = await tx.matchAnalysis.findFirst({
        where: {
          ownerId,
          applicationId: input.applicationId,
          cvVersionId: input.cvVersionId,
          postingRevisionId: revision.id,
          inputHash,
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

      if (mode === "OFFLINE" && !this.offline.enabled) throw new ConflictException("Offline model is disabled.");
      const row = await tx.matchAnalysis.create({
        data: {
          ownerId,
          applicationId: input.applicationId,
          cvVersionId: input.cvVersionId,
          postingRevisionId: revision.id,
          mode,
          language,
          model,
          promptVersion,
          inputHash,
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
        select: { id: true, mode: true, job: { select: { id: true, status: true, failure: true } } },
      });
      if (!match) throw new NotFoundException("Match not found.");
      if (!match.job) throw new Error("Match job is missing.");
      if (match.job.status !== "FAILED") throw new ConflictException("Only failed matches can be retried.");
      const failure = matchFailureSchema.safeParse(match.job.failure).data ?? null;
      if (!isMatchRetryable(failure)) throw new ConflictException("This match cannot be retried.");
      if (match.mode === "OFFLINE" && !this.offline.enabled) throw new ConflictException("Offline model is disabled.");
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
