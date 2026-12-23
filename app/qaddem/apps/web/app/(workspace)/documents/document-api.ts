import {
  documentJobsSchema, documentTextSchema, createDocumentInputSchema, documentListSchema, documentUploadSchema, documentVersionSchema,
  pdfVersionInputSchema, signedDocumentUrlSchema,
} from "@qaddem/contracts";
import { request } from "../../api";

type Upload = { kind: "create"; title: string; file: File } |
  { kind: "version"; documentId: string; file: File } |
  { kind: "retry"; versionId: string; file: File };

const post = (body?: object): RequestInit => ({
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}),
});

export const documentsApi = {
  async text(id: string, signal?: AbortSignal) {
    return documentTextSchema.parse(await request(`documents/versions/${id}/text`, { signal }));
  },
  async jobs(signal?: AbortSignal) {
    return documentJobsSchema.parse(await request("jobs", { signal }));
  },
  async retryJob(id: string) {
    await request<void>(`jobs/${id}/retry`, { method: "POST" });
  },
  async list(signal?: AbortSignal) {
    return documentListSchema.parse(await request("documents", { signal }));
  },
  async upload(upload: Upload) {
    const { file } = upload;
    const version = pdfVersionInputSchema.parse({ filename: file.name, size: file.size });
    const link = upload.kind === "create"
      ? documentUploadSchema.parse(await request("documents", post(createDocumentInputSchema.parse({ ...version, title: upload.title }))))
      : upload.kind === "version"
        ? documentUploadSchema.parse(await request(`documents/${upload.documentId}/versions`, post(version)))
        : signedDocumentUrlSchema.parse(await request(`documents/versions/${upload.versionId}/upload-link`, post()));
    return documentVersionSchema.parse(await request(link.url.slice("/api/".length), {
      method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file,
    }));
  },
  async download(id: string) {
    return signedDocumentUrlSchema.parse(await request(`documents/versions/${id}/download-link`, post()));
  },
  async deleteVersion(id: string) {
    await request<void>(`documents/versions/${id}`, { method: "DELETE" });
  },
};
