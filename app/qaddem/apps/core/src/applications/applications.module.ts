import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import type { RequestContext } from "../auth/session";
import { ApplicationsService } from "./applications.service";
import { CreateApplicationDto, UpdateApplicationDto, AddApplicationNoteDto } from "./dto/application.dto";

@Controller("applications")
class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  list(@Req() request: RequestContext) {
    return this.applications.list(request.owner!.id);
  }

  @Post()
  create(@Req() request: RequestContext, @Body() body: CreateApplicationDto) {
    return this.applications.create(request.owner!.id, body);
  }

  @Get(":id")
  get(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.applications.get(request.owner!.id, id);
  }

  @Patch(":id")
  update(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: UpdateApplicationDto) {
    if (!Object.values(body).some(value => value !== undefined)) throw new BadRequestException("Provide at least one field to update.");
    return this.applications.update(request.owner!.id, id, body);
  }

  @Post(":id/notes")
  note(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string, @Body() body: AddApplicationNoteDto) {
    return this.applications.addNote(request.owner!.id, id, body.text);
  }

  @Delete(":id")
  @HttpCode(204)
  delete(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.applications.delete(request.owner!.id, id);
  }
}

@Module({ controllers: [ApplicationsController], providers: [ApplicationsService] })
export class ApplicationsModule {}
