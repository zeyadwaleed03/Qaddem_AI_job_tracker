import { Body, Controller, Delete, Get, Header, HttpCode, Module, Param, ParseUUIDPipe, Post, Put, Query, Req, StreamableFile } from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import { IsString, Matches } from "class-validator";
import type { RequestContext } from "../auth/session";
import { CreateDocumentDto, CreatePdfVersionDto } from "./dto/document.dto";
import { DocumentLinks } from "./document-links";
import { DocumentsService } from "./documents.service";
import { ObjectStorageModule } from "./object-storage.module";
import { JobsModule } from "../jobs/jobs.module";

class SignedLinkQueryDto {
  @IsString()
  @Matches(/^\d{1,16}$/)
  expires!: string;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  signature!: string;
}

@Controller("documents")
class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(@Req() request: RequestContext) {
    return this.documents.list(request.owner!.id);
  }

  @Post()
  create(@Req() request: RequestContext, @Body() input: CreateDocumentDto) {
    return this.documents.create(request.owner!.id, input);
  }

  @Post(":id/versions")
  addVersion(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string, @Body() input: CreatePdfVersionDto) {
    return this.documents.addVersion(request.owner!.id, id, input);
  }

  @Post("versions/:id/upload-link")
  uploadLink(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.documents.uploadLink(request.owner!.id, id);
  }

  @Get("versions/:id/text")
  text(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.documents.text(request.owner!.id, id);
  }

  @Post("versions/:id/download-link")
  downloadLink(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.documents.downloadLink(request.owner!.id, id);
  }

  @Delete("versions/:id")
  @HttpCode(204)
  removeVersion(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string) {
    return this.documents.deleteVersion(request.owner!.id, id);
  }

  @Put("versions/:id/upload")
  upload(@Req() request: RequestContext & IncomingMessage, @Param("id", ParseUUIDPipe) id: string,
    @Query() signed: SignedLinkQueryDto) {
    return this.documents.upload(request.owner!.id, id, signed.expires, signed.signature, request);
  }

  @Get("versions/:id/download")
  @Header("X-Content-Type-Options", "nosniff")
  async download(@Req() request: RequestContext, @Param("id", ParseUUIDPipe) id: string,
    @Query() signed: SignedLinkQueryDto) {
    const result = await this.documents.download(request.owner!.id, id, signed.expires, signed.signature);
    const filename = encodeURIComponent(result.filename).replace(/['()*]/g, character => "%" + character.charCodeAt(0).toString(16));
    return new StreamableFile(result.bytes, {
      type: "application/pdf", disposition: "attachment; filename*=UTF-8''" + filename, length: result.bytes.length,
    });
  }
}

@Module({ imports: [ObjectStorageModule, JobsModule], controllers: [DocumentsController], providers: [DocumentsService, DocumentLinks] })
export class DocumentsModule {}
