import { Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { Database } from "../database";
import type { Job } from "../generated/prisma/client";
import { LocalObjectStorage } from "../documents/local-object-storage";
import { hasPdfMarkers } from "../documents/pdf-integrity";

@Injectable()
export class DocumentProcessor {
  constructor(private readonly db: Database, private readonly storage: LocalObjectStorage) {}

  async process(job: Job) {
    const version = await this.db.documentVersion.findFirstOrThrow({
      where: { id: job.documentVersionId, status: "STORED", document: { ownerId: job.ownerId } },
      select: { id: true, size: true },
    });
    const bytes = await this.storage.get(version.id);
    if (bytes.length !== version.size || !hasPdfMarkers(bytes)) {
      throw new Error("PDF integrity check failed.");
    }
    return createHash("sha256").update(bytes).digest("hex");
  }
}
