import { z } from "zod";

export const jobStatusSchema = z.enum(["QUEUED", "RUNNING", "SUCCEEDED", "FAILED"]);
export const documentJobSchema = z.object({
  id: z.uuid(),
  documentVersionId: z.uuid(),
  status: jobStatusSchema,
  attempts: z.number().int().min(0).max(3),
  failure: z.enum(["PROCESSING_FAILED", "LEASE_EXPIRED"]).nullable(),
});
export type DocumentJob = z.infer<typeof documentJobSchema>;
export const documentJobsSchema = z.array(documentJobSchema);
