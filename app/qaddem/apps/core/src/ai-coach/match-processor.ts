import { Injectable } from "@nestjs/common";
import { matchResultSchema, type MatchResult } from "@qaddem/contracts";
import { Database } from "../database";
import type { Job } from "../generated/prisma/client";
import { KeywordCoachClient, MatchProcessingError, matchEngine, matchInputHash } from "./coach-client";
import { OfflineCoachClient } from "./offline-coach-client";

@Injectable()
export class MatchProcessor {
  constructor(
    private readonly db: Database,
    private readonly keywords: KeywordCoachClient,
    private readonly offline: OfflineCoachClient,
  ) {}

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
        mode: true,
        language: true,
        model: true,
        promptVersion: true,
        inputHash: true,
        postingRevision: { select: { text: true } },
      },
    });
    if (!match) throw new MatchProcessingError("INPUT_UNAVAILABLE");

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
    if (!extraction?.extractedText) throw new MatchProcessingError("INPUT_UNAVAILABLE");
    const inputHash = matchInputHash(
      extraction.extractedText, match.postingRevision.text, match.model, match.promptVersion, match.mode, match.language,
    );
    if (inputHash !== match.inputHash) throw new MatchProcessingError("INPUT_UNAVAILABLE");
    const engine = matchEngine(match.mode);
    if (match.mode === "OFFLINE" && (engine.model !== match.model || engine.promptVersion !== match.promptVersion)) {
      throw new MatchProcessingError("INPUT_UNAVAILABLE");
    }

    const client = match.mode === "OFFLINE" ? this.offline : this.keywords;
    return matchResultSchema.parse(await client.analyze({
      cvText: extraction.extractedText,
      postingText: match.postingRevision.text,
      language: match.language ?? undefined,
    }));
  }
}
