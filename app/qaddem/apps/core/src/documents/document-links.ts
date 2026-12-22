import { ForbiddenException, Injectable } from "@nestjs/common";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { SignedDocumentUrl } from "@qaddem/contracts";

type Operation = "upload" | "download";

@Injectable()
export class DocumentLinks {
  private readonly key = randomBytes(32);

  private signature(operation: Operation, ownerId: string, versionId: string, expires: number) {
    return createHmac("sha256", this.key).update([operation, ownerId, versionId, expires].join(":")).digest("hex");
  }

  create(operation: Operation, ownerId: string, versionId: string, now = Date.now()): SignedDocumentUrl {
    const expires = now + 5 * 60_000;
    const signature = this.signature(operation, ownerId, versionId, expires);
    return {
      url: `/api/documents/versions/${versionId}/${operation}?expires=${expires}&signature=${signature}`,
      expiresAt: new Date(expires).toISOString(),
    };
  }

  verify(operation: Operation, ownerId: string, versionId: string, expires: string, signature: string, now = Date.now()) {
    const deadline = Number(expires);
    if (!Number.isSafeInteger(deadline) || deadline <= now || !/^[a-f0-9]{64}$/.test(signature)) {
      throw new ForbiddenException("Invalid or expired document link.");
    }
    const expected = this.signature(operation, ownerId, versionId, deadline);
    if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex"))) {
      throw new ForbiddenException("Invalid or expired document link.");
    }
  }
}
