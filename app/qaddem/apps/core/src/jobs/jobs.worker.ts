import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { MatchProcessor } from "../ai-coach/match-processor";
import { JobsService } from "./jobs.service";
import { DocumentProcessor } from "./document-processor";
import { MatchProcessingError } from "../ai-coach/coach-client";
import type { JobKind } from "../generated/prisma/client";

const workerKinds: JobKind[] = ["DOCUMENT_EXTRACTION", "MATCH_ANALYSIS"];

@Injectable()
export class JobsWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private readonly active = new Map<JobKind, Promise<void>>();

  constructor(
    private readonly jobs: JobsService,
    private readonly documentProcessor: DocumentProcessor,
    private readonly matchProcessor: MatchProcessor,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      for (const kind of workerKinds) {
        if (this.active.has(kind)) continue;
        this.active.set(kind, this.runOnce(kind).catch(() => {
          // A database outage leaves the claim recoverable after its lease expires.
        }).finally(() => { this.active.delete(kind); }));
      }
    }, 1000);
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await Promise.all(this.active.values());
  }

  async runOnce(kind?: JobKind) {
    const job = await this.jobs.claim(kind);
    if (!job) return;
    if (job.kind === "DOCUMENT_EXTRACTION") {
      let result: Awaited<ReturnType<DocumentProcessor["process"]>>;
      try {
        result = await this.documentProcessor.process(job);
      } catch {
        await this.jobs.fail(job);
        return;
      }
      await this.jobs.succeed(job, result);
      return;
    }
    if (job.kind === "MATCH_ANALYSIS") {
      let result: Awaited<ReturnType<MatchProcessor["process"]>>;
      try {
        result = await this.matchProcessor.process(job);
      } catch (error) {
        await this.jobs.fail(job, error instanceof MatchProcessingError ? error.failure : undefined);
        return;
      }
      await this.jobs.succeedMatch(job, result);
      return;
    }
    await this.jobs.fail(job);
  }
}
