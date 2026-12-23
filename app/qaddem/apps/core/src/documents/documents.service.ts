import { BadRequestException, ConflictException, Injectable, NotFoundException, PayloadTooLargeException, UnsupportedMediaTypeException } from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import { Database } from "../database";
import { JobsService } from "../jobs/jobs.service";
import type { DocumentVersion as VersionRow } from "../generated/prisma/client";
import type { CreateDocumentInput, PdfVersionInput, Document, DocumentVersion, DocumentUpload, DocumentText } from "@qaddem/contracts";
import { DocumentLinks } from "./document-links";
import { LocalObjectStorage } from "./local-object-storage";
import { hasPdfMarkers } from "./pdf-integrity";

const maxPdfBytes = 5 * 1024 * 1024;

function serializeVersion(row: VersionRow): DocumentVersion {
  return {
    id: row.id, revision: row.revision, filename: row.filename, size: row.size, status: row.status,
    createdAt: row.createdAt.toISOString(), storedAt: row.storedAt?.toISOString() ?? null,
  };
}

async function readPdf(request: IncomingMessage, expected: number) {
  if (request.headers["content-type"] !== "application/pdf") {
    throw new UnsupportedMediaTypeException("Upload an application/pdf file.");
  }
  const declared = request.headers["content-length"];
  if (declared && Number(declared) > maxPdfBytes) throw new PayloadTooLargeException();
  if (declared && Number(declared) !== expected) throw new BadRequestException("PDF size does not match the reservation.");
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    length += bytes.length;
    if (length > maxPdfBytes) throw new PayloadTooLargeException();
    if (length > expected) throw new BadRequestException("PDF size does not match the reservation.");
    chunks.push(bytes);
  }
  const bytes = Buffer.concat(chunks);
  if (bytes.length !== expected) throw new BadRequestException("PDF size does not match the reservation.");
  if (!hasPdfMarkers(bytes)) {
    throw new BadRequestException("Invalid PDF header or end marker.");
  }
  return bytes;
}

@Injectable()
export class DocumentsService {
  constructor(private readonly db: Database, private readonly links: DocumentLinks, private readonly storage: LocalObjectStorage, private readonly jobs: JobsService) {}

  async list(ownerId: string): Promise<Document[]> {
    const rows = await this.db.document.findMany({
      where: { ownerId }, include: { versions: { orderBy: { revision: "desc" } } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(row => ({ id: row.id, title: row.title, versions: row.versions.map(serializeVersion) }));
  }

  private reservation(ownerId: string, row: VersionRow): DocumentUpload {
    return { documentId: row.documentId, version: serializeVersion(row), ...this.links.create("upload", ownerId, row.id) };
  }

  async create(ownerId: string, input: CreateDocumentInput): Promise<DocumentUpload> {
    const { title, filename, size } = input;
    const document = await this.db.document.create({
      data: { ownerId, title, versions: { create: { revision: 1, filename, size } } },
      include: { versions: true },
    });
    return this.reservation(ownerId, document.versions[0]);
  }

  async addVersion(ownerId: string, documentId: string, input: PdfVersionInput): Promise<DocumentUpload> {
    const row = await this.db.$transaction(async tx => {
      const owned = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Document" WHERE "id" = ${documentId}::uuid AND "ownerId" = ${ownerId}::uuid FOR UPDATE`;
      if (!owned.length) throw new NotFoundException("Document not found.");
      const previous = await tx.documentVersion.findFirst({ where: { documentId }, orderBy: { revision: "desc" } });
      return tx.documentVersion.create({ data: { documentId, revision: (previous?.revision ?? 0) + 1, filename: input.filename, size: input.size } });
    });
    return this.reservation(ownerId, row);
  }

  private async version(ownerId: string, id: string) {
    const row = await this.db.documentVersion.findFirst({ where: { id, document: { ownerId } } });
    if (!row) throw new NotFoundException("Document version not found.");
    return row;
  }

  async uploadLink(ownerId: string, id: string) {
    const version = await this.version(ownerId, id);
    if (version.status !== "PENDING") throw new ConflictException("This PDF version has already been stored.");
    return this.links.create("upload", ownerId, id);
  }

  async text(ownerId: string, id: string): Promise<DocumentText> {
    await this.version(ownerId, id);
    const job = await this.db.job.findFirst({
      where: { ownerId, kind: "DOCUMENT_EXTRACTION", documentVersionId: id, status: "SUCCEEDED", documentVersion: { document: { ownerId } } },
      select: { extractionStatus: true, extractedText: true },
    });
    if (job?.extractionStatus === "READY" && job.extractedText) {
      return { versionId: id, status: "READY", text: job.extractedText };
    }
    if (job?.extractionStatus === "NO_TEXT" || job?.extractionStatus === "INVALID_PDF") {
      return { versionId: id, status: job.extractionStatus, text: null };
    }
    throw new ConflictException("PDF text processing is pending or failed.");
  }

  async downloadLink(ownerId: string, id: string) {
    const version = await this.version(ownerId, id);
    if (version.status !== "STORED") throw new ConflictException("PDF upload is pending.");
    return this.links.create("download", ownerId, id);
  }

  async upload(ownerId: string, id: string, expires: string, signature: string, request: IncomingMessage): Promise<DocumentVersion> {
    this.links.verify("upload", ownerId, id, expires, signature);
    const version = await this.version(ownerId, id);
    if (version.status !== "PENDING") throw new ConflictException("This PDF version has already been stored.");
    const bytes = await readPdf(request, version.size);
    return this.db.$transaction(async tx => {
      const rows = await tx.$queryRaw<{ status: "PENDING" | "STORED" }[]>`
        SELECT v."status" FROM "DocumentVersion" v JOIN "Document" d ON d."id" = v."documentId"
        WHERE v."id" = ${id}::uuid AND d."ownerId" = ${ownerId}::uuid FOR UPDATE OF v
      `;
      if (!rows.length) throw new NotFoundException("Document version not found.");
      if (rows[0].status !== "PENDING") throw new ConflictException("This PDF version has already been stored.");
      await this.storage.put(id, bytes);
      const stored = await tx.documentVersion.update({ where: { id }, data: { status: "STORED", storedAt: new Date() } });
      await this.jobs.enqueue(tx, ownerId, id);
      return serializeVersion(stored);
    });
  }

  async download(ownerId: string, id: string, expires: string, signature: string) {
    this.links.verify("download", ownerId, id, expires, signature);
    const version = await this.version(ownerId, id);
    if (version.status !== "STORED") throw new ConflictException("PDF upload is pending.");
    return { filename: version.filename, bytes: await this.storage.get(id) };
  }

  async deleteVersion(ownerId: string, id: string) {
    const deleted = await this.db.$transaction(async tx => {
      const owned = await tx.documentVersion.findFirst({
        where: { id, document: { ownerId } },
        select: { id: true, documentId: true, revision: true, status: true },
      });
      if (!owned) throw new NotFoundException("Document version not found.");

      await tx.$executeRaw`SELECT "id" FROM "Document" WHERE "id" = ${owned.documentId}::uuid AND "ownerId" = ${ownerId}::uuid FOR UPDATE`;
      await tx.documentVersion.delete({ where: { id: owned.id } });

      const remaining = await tx.documentVersion.findMany({
        where: { documentId: owned.documentId },
        select: { id: true },
        orderBy: [{ revision: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      });

      if (remaining.length === 0) {
        await tx.document.delete({ where: { id: owned.documentId } });
      } else {
        const offset = remaining.length + 1000;
        for (const [index, version] of remaining.entries()) {
          await tx.documentVersion.update({ where: { id: version.id }, data: { revision: offset + index + 1 } });
        }
        for (const [index, version] of remaining.entries()) {
          await tx.documentVersion.update({ where: { id: version.id }, data: { revision: index + 1 } });
        }
      }

      return owned;
    });

    if (deleted.status === "STORED") {
      await this.storage.delete(deleted.id);
    }
  }
}
