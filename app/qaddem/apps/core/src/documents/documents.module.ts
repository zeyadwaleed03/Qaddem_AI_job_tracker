import { Controller, Get, Module } from "@nestjs/common";

@Controller("documents")
class DocumentsController {
  @Get()
  preview() {
    return { feature: "CV library", status: "planned" };
  }
}

@Module({ controllers: [DocumentsController] })
export class DocumentsModule {}
