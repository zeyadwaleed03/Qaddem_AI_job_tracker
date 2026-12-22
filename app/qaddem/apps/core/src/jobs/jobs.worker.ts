import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { JobsService } from "./jobs.service";
import { DocumentProcessor } from "./document-processor";

@Injectable()
export class JobsWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;

  constructor(private readonly jobs: JobsService, private readonly processor: DocumentProcessor) {}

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
    let result: Awaited<ReturnType<DocumentProcessor["process"]>>;
    try {
      result = await this.processor.process(job);
    } catch {
      await this.jobs.fail(job);
      return;
    }
    await this.jobs.succeed(job, result);
  }
}
