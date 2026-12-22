import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Database } from "../database";
import { Stage } from "../generated/prisma/enums";
import type { Prisma } from "../generated/prisma/client";
import type { ApplicationInput, ApplicationUpdate, ApplicationSummary, ApplicationDetail } from "@qaddem/contracts";

const summary = {
  id: true, company: true, role: true, url: true, source: true, location: true,
  cvVersionId: true, stage: true, createdAt: true, updatedAt: true, appliedAt: true,
} satisfies Prisma.ApplicationSelect;

const detail = {
  ...summary,
  postingRevisions: { select: { id: true, revision: true, text: true, createdAt: true }, orderBy: { revision: "asc" } },
  notes: { select: { id: true, text: true, createdAt: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  stageHistory: { select: { id: true, sequence: true, fromStage: true, toStage: true, createdAt: true }, orderBy: { sequence: "asc" } },
} satisfies Prisma.ApplicationSelect;

const moves: Record<Stage, readonly Stage[]> = {
  WISHLIST: ["APPLIED", "WITHDRAWN"],
  APPLIED: ["SCREENING", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"],
  SCREENING: ["INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"],
  INTERVIEW: ["OFFER", "REJECTED", "WITHDRAWN"],
  OFFER: ["REJECTED", "WITHDRAWN"],
  REJECTED: [],
  WITHDRAWN: [],
};

type SummaryRow = Prisma.ApplicationGetPayload<{ select: typeof summary }>;
type DetailRow = Prisma.ApplicationGetPayload<{ select: typeof detail }>;

function toSummary(row: SummaryRow): ApplicationSummary {
  return {
    id: row.id, company: row.company, role: row.role, url: row.url, source: row.source,
    location: row.location, cvVersionId: row.cvVersionId, stage: row.stage, allowedStages: [...moves[row.stage]],
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    appliedAt: row.appliedAt?.toISOString() ?? null,
  };
}

function toDetail(row: DetailRow): ApplicationDetail {
  return {
    ...toSummary(row),
    postingRevisions: row.postingRevisions.map(revision => ({ ...revision, createdAt: revision.createdAt.toISOString() })),
    notes: row.notes.map(note => ({ ...note, createdAt: note.createdAt.toISOString() })),
    stageHistory: row.stageHistory.map(change => ({ ...change, createdAt: change.createdAt.toISOString() })),
  };
}

@Injectable()
export class ApplicationsService {
  constructor(private readonly db: Database) {}

  async list(ownerId: string): Promise<ApplicationSummary[]> {
    const rows = await this.db.application.findMany({
      where: { ownerId }, select: summary, orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    });
    return rows.map(toSummary);
  }

  async get(ownerId: string, id: string) {
    const application = await this.db.application.findFirst({ where: { id, ownerId }, select: detail });
    if (!application) throw new NotFoundException("Application not found.");
    return toDetail(application);
  }

  async create(ownerId: string, input: ApplicationInput): Promise<ApplicationDetail> {
    const { postingText, ...fields } = input;
    const row = await this.db.application.create({
      data: {
        ...fields, ownerId, stageHistory: { create: { sequence: 1, toStage: "WISHLIST" } },
        ...(postingText ? { postingRevisions: { create: { revision: 1, text: postingText } } } : {}),
      },
      select: detail,
    });
    return toDetail(row);
  }

  // Serialize writes per owned application so concurrent edits cannot duplicate
  // revision numbers or record stage changes against stale state.
  private async lock(tx: Prisma.TransactionClient, ownerId: string, id: string) {
    const rows = await tx.$queryRaw<{ id: string; stage: Stage }[]>`
      SELECT "id", "stage" FROM "Application"
      WHERE "id" = ${id}::uuid AND "ownerId" = ${ownerId}::uuid FOR UPDATE
    `;
    if (!rows.length) throw new NotFoundException("Application not found.");
    return rows[0];
  }

  update(ownerId: string, id: string, input: ApplicationUpdate) {
    return this.db.$transaction(async tx => {
      const current = await this.lock(tx, ownerId, id);
      const { postingText, stage, cvVersionId, ...fields } = input;
      if (cvVersionId && !await tx.documentVersion.findFirst({ where: {
        id: cvVersionId, status: "STORED", document: { ownerId },
      } })) throw new NotFoundException("Document version not found.");
      const changed = stage !== undefined && stage !== current.stage;
      if (changed && !moves[current.stage].includes(stage)) {
        throw new ConflictException("This stage transition is invalid.");
      }
      const latest = postingText === undefined ? null : await tx.postingRevision.findFirst({
        where: { applicationId: id }, orderBy: { revision: "desc" },
      });
      const previousChange = changed ? await tx.stageChange.findFirst({
        where: { applicationId: id }, orderBy: { sequence: "desc" },
      }) : null;
      const row = await tx.application.update({
        where: { id, ownerId },
        data: {
          ...fields, ...(cvVersionId !== undefined ? { cvVersionId } : {}), updatedAt: new Date(),
          ...(changed ? {
            stage,
            ...(stage === "APPLIED" ? { appliedAt: new Date() } : {}),
            stageHistory: { create: { sequence: (previousChange?.sequence ?? 0) + 1, fromStage: current.stage, toStage: stage } },
          } : {}),
          ...(postingText !== undefined && postingText !== latest?.text ? {
            postingRevisions: { create: { revision: (latest?.revision ?? 0) + 1, text: postingText } },
          } : {}),
        },
        select: detail,
      });
      return toDetail(row);
    });
  }

  addNote(ownerId: string, id: string, text: string) {
    return this.db.$transaction(async tx => {
      await this.lock(tx, ownerId, id);
      const row = await tx.application.update({
        where: { id, ownerId },
        data: { updatedAt: new Date(), notes: { create: { text } } },
        select: detail,
      });
      return toDetail(row);
    });
  }

  async delete(ownerId: string, id: string) {
    const result = await this.db.application.deleteMany({ where: { id, ownerId } });
    if (result.count !== 1) throw new NotFoundException("Application not found.");
  }
}
