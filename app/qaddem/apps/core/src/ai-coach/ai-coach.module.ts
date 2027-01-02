import { Body, Controller, Get, HttpCode, Module, Param, ParseUUIDPipe, Post, Query, Req, Res } from "@nestjs/common";
import type { RequestContext } from "../auth/session";
import { AiCoachService } from "./ai-coach.service";
import { ListMatchesQueryDto, RequestMatchDto } from "./dto/match.dto";
import { OfflineCoachClient } from "./offline-coach-client";

@Controller("ai-coach")
class AiCoachController {
  constructor(private readonly coach: AiCoachService, private readonly offline: OfflineCoachClient) {}

  @Get("availability")
  availability() {
    return this.offline.availability();
  }

  @Get("matches")
  list(@Req() request: RequestContext, @Query() query: ListMatchesQueryDto) {
    return this.coach.list(request.owner!.id, query.applicationId);
  }

  @Get("matches/:id")
  get(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.coach.get(request.owner!.id, id);
  }

  @Post("matches")
  async requestMatch(
    @Req() request: RequestContext,
    @Body() body: RequestMatchDto,
    @Res({ passthrough: true }) response: { status(code: number): void },
  ) {
    const { match, reused, created } = await this.coach.request(request.owner!.id, body);
    response.status(created ? 201 : 200);
    return { match, reused };
  }

  @Post("matches/:id/retry")
  @HttpCode(204)
  retry(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.coach.retry(request.owner!.id, id);
  }
}

@Module({ controllers: [AiCoachController], providers: [AiCoachService, OfflineCoachClient], exports: [OfflineCoachClient] })
export class AiCoachModule {}
