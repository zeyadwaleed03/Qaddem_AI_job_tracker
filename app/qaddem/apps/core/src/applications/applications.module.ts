import { Controller, Get, Module } from "@nestjs/common";

@Controller("applications")
class ApplicationsController {
  @Get()
  preview() {
    return { feature: "Applications", status: "planned" };
  }
}

@Module({ controllers: [ApplicationsController] })
export class ApplicationsModule {}
