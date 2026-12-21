import { Controller, Get, Module } from "@nestjs/common";

@Controller("discovery")
class DiscoveryController {
  @Get()
  preview() {
    return { feature: "Discovery", status: "planned" };
  }
}

@Module({ controllers: [DiscoveryController] })
export class DiscoveryModule {}
