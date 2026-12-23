import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { MatchProcessor } from "../ai-coach/match-processor";
import { JobsService } from "./jobs.service";
import { DocumentProcessor } from "./document-processor";

@Injectable()
export class JobsWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;

  constructor(
    private readonly jobs: JobsService,
    private readonly documentProcessor: DocumentProcessor,
    private readonly matchProcessor: MatchProcessor,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      if (!this.active) this.active = this.runOnce().catch(() => {
        // A database outage leaves the claim recoverable after its lease expires.
      }).finally(() => { this.active = undefined; });
    }, 1000);
  }

  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.active;
  }

  async runOnce() {
    const job = await this.jobs.claim();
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
      } catch {
        await this.jobs.fail(job);
        return;
      }
      await this.jobs.succeedMatch(job, result);
      return;
    }
    await this.jobs.fail(job);
  }
}
