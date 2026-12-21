import { Controller, Get, Module } from "@nestjs/common";

@Controller("ai-coach")
class AiCoachController {
  @Get()
  preview() {
    return { feature: "AI coach", status: "planned" };
  }
}

@Module({ controllers: [AiCoachController] })
export class AiCoachModule {}
