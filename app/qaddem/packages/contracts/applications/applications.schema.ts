import { z } from "zod";

export const applicationStageSchema = z.enum([
  "WISHLIST", "APPLIED", "SCREENING", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN",
]);
export type ApplicationStage = z.infer<typeof applicationStageSchema>;

export const applicationInputSchema = z.object({
  company: z.string().trim().min(1).max(200),
  role: z.string().trim().min(1).max(200),
  url: z.string().trim().max(2048).url().refine(value => {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
    } catch { return false; }
  }).nullable().optional(),
  source: z.string().trim().min(1).max(200).nullable().optional(),
  location: z.string().trim().min(1).max(200).nullable().optional(),
  postingText: z.string().trim().min(1).max(50_000).optional(),
}).strict();
export type ApplicationInput = z.infer<typeof applicationInputSchema>;
export const applicationUpdateSchema = applicationInputSchema.partial()
  .extend({ stage: applicationStageSchema.optional(), cvVersionId: z.uuid().nullable().optional() })
  .refine(value => Object.keys(value).length > 0, "Provide at least one field to update.");
export type ApplicationUpdate = z.infer<typeof applicationUpdateSchema>;
export const applicationNoteInputSchema = z.object({ text: z.string().trim().min(1).max(10_000) }).strict();
export type ApplicationNoteInput = z.infer<typeof applicationNoteInputSchema>;

export const applicationSummarySchema = z.object({
  id: z.uuid(), company: z.string(), role: z.string(),
  url: z.string().nullable(), source: z.string().nullable(), location: z.string().nullable(),
  cvVersionId: z.uuid().nullable(),
  stage: applicationStageSchema, allowedStages: z.array(applicationStageSchema), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
  appliedAt: z.iso.datetime().nullable(),
});
export type ApplicationSummary = z.infer<typeof applicationSummarySchema>;
export const applicationListSchema = z.array(applicationSummarySchema);
export const applicationDetailSchema = applicationSummarySchema.extend({
  postingRevisions: z.array(z.object({ id: z.uuid(), revision: z.number().int(), text: z.string(), createdAt: z.iso.datetime() })),
  notes: z.array(z.object({ id: z.uuid(), text: z.string(), createdAt: z.iso.datetime() })),
  stageHistory: z.array(z.object({ id: z.uuid(), sequence: z.number().int(), fromStage: applicationStageSchema.nullable(), toStage: applicationStageSchema, createdAt: z.iso.datetime() })),
});
export type ApplicationDetail = z.infer<typeof applicationDetailSchema>;
