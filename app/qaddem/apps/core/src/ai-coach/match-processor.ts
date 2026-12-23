import { Injectable } from "@nestjs/common";
import { matchResultSchema, type MatchResult } from "@qaddem/contracts";
import { Database } from "../database";
import type { Job } from "../generated/prisma/client";
import { CoachClient, matchInputHash } from "./coach-client";

@Injectable()
export class MatchProcessor {
  constructor(private readonly db: Database, private readonly coach: CoachClient) {}

  async process(job: Job): Promise<MatchResult> {
    if (job.kind !== "MATCH_ANALYSIS" || !job.matchAnalysisId) {
      throw new Error("Invalid match job.");
    }
    const match = await this.db.matchAnalysis.findFirst({
      where: {
        id: job.matchAnalysisId,
        ownerId: job.ownerId,
        application: { ownerId: job.ownerId },
        cvVersion: { document: { ownerId: job.ownerId } },
        postingRevision: { application: { ownerId: job.ownerId } },
      },
      select: {
        cvVersionId: true,
        model: true,
        promptVersion: true,
        inputHash: true,
        postingRevision: { select: { text: true } },
      },
    });
    if (!match) throw new Error("Match input not found.");

    const extraction = await this.db.job.findFirst({
      where: {
        kind: "DOCUMENT_EXTRACTION",
        ownerId: job.ownerId,
        documentVersionId: match.cvVersionId,
        status: "SUCCEEDED",
        extractionStatus: "READY",
        extractedText: { not: null },
        documentVersion: { status: "STORED", document: { ownerId: job.ownerId } },
      },
      select: { extractedText: true },
    });
    if (!extraction?.extractedText) throw new Error("CV text is unavailable.");
    const inputHash = matchInputHash(
      extraction.extractedText, match.postingRevision.text, match.model, match.promptVersion,
    );
    if (inputHash !== match.inputHash) throw new Error("Match input changed.");

    return matchResultSchema.parse(await this.coach.analyze({
      cvText: extraction.extractedText,
      postingText: match.postingRevision.text,
    }));
  }
}
