import { z } from "zod";

export const maxPdfBytes = 5 * 1024 * 1024;
export const pdfVersionInputSchema = z.object({
  filename: z.string().trim().min(1).max(255).regex(/^[^/\\\u0000-\u001f\u007f]+\.pdf$/i),
  size: z.number().int().positive().max(maxPdfBytes),
}).strict();
export type PdfVersionInput = z.infer<typeof pdfVersionInputSchema>;
export const createDocumentInputSchema = pdfVersionInputSchema.extend({ title: z.string().trim().min(1).max(200) });
export type CreateDocumentInput = z.infer<typeof createDocumentInputSchema>;
export const documentVersionSchema = z.object({
  id: z.uuid(), revision: z.number().int().positive(), filename: z.string(),
  size: z.number().int(), status: z.enum(["PENDING", "STORED"]),
  createdAt: z.iso.datetime(), storedAt: z.iso.datetime().nullable(),
});
export type DocumentVersion = z.infer<typeof documentVersionSchema>;
export const documentSchema = z.object({
  id: z.uuid(), title: z.string(), versions: z.array(documentVersionSchema),
});
export type Document = z.infer<typeof documentSchema>;
export const documentListSchema = z.array(documentSchema);
export const signedDocumentUrlSchema = z.object({
  url: z.string().startsWith("/api/documents/"),
  expiresAt: z.iso.datetime(),
});
export type SignedDocumentUrl = z.infer<typeof signedDocumentUrlSchema>;
export const documentUploadSchema = signedDocumentUrlSchema.extend({
  documentId: z.uuid(), version: documentVersionSchema,
});
export type DocumentUpload = z.infer<typeof documentUploadSchema>;

export const pdfExtractionStatusSchema = z.enum(["READY", "NO_TEXT", "INVALID_PDF"]);
export type PdfExtractionStatus = z.infer<typeof pdfExtractionStatusSchema>;
export const documentTextSchema = z.discriminatedUnion("status", [
  z.object({ versionId: z.uuid(), status: z.literal("READY"), text: z.string().min(1).max(250_000) }),
  z.object({ versionId: z.uuid(), status: z.literal("NO_TEXT"), text: z.null() }),
  z.object({ versionId: z.uuid(), status: z.literal("INVALID_PDF"), text: z.null() }),
]);
export type DocumentText = z.infer<typeof documentTextSchema>;
