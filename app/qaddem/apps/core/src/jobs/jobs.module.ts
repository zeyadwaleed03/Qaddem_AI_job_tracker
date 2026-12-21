import { Controller, Get, Module } from "@nestjs/common";

@Controller("jobs")
class JobsController {
  @Get()
  preview() {
    return { feature: "Background jobs", status: "planned" };
  }
}

@Module({ controllers: [JobsController] })
export class JobsModule {}
