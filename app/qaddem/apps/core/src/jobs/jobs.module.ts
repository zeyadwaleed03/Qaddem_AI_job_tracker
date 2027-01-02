import { Controller, Get, HttpCode, Module, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import type { RequestContext } from "../auth/session";
import { ObjectStorageModule } from "../documents/object-storage.module";
import { AiCoachModule } from "../ai-coach/ai-coach.module";
import { KeywordCoachClient } from "../ai-coach/coach-client";
import { MatchProcessor } from "../ai-coach/match-processor";
import { DocumentProcessor } from "./document-processor";
import { JobsService } from "./jobs.service";
import { JobsWorker } from "./jobs.worker";

@Controller("jobs")
class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  list(@Req() request: RequestContext) {
    return this.jobs.list(request.owner!.id);
  }

  @Post(":id/retry")
  @HttpCode(204)
  retry(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.jobs.retry(request.owner!.id, id);
  }
}

@Module({
  imports: [ObjectStorageModule, AiCoachModule],
  controllers: [JobsController],
  providers: [JobsService, DocumentProcessor, MatchProcessor, KeywordCoachClient, JobsWorker],
  exports: [JobsService],
})
export class JobsModule {}
