import { z } from "zod";
import { jobStatusSchema } from "../jobs/index.ts";

export const matchRequestInputSchema = z.object({
  applicationId: z.uuid(),
  cvVersionId: z.uuid(),
  postingRevisionId: z.uuid().optional(),
}).strict();
export type MatchRequestInput = z.infer<typeof matchRequestInputSchema>;

const summaryText = z.string().trim().min(1).max(240);
const keywordText = z.string().trim().min(1).max(120);

export const matchEvidenceSchema = z.object({
  source: z.enum(["CV", "POSTING"]),
  quote: z.string().trim().min(1).max(400),
}).strict();
export type MatchEvidence = z.infer<typeof matchEvidenceSchema>;

export const matchResultSchema = z.object({
  score: z.number().int().min(0).max(100),
  strengths: z.array(summaryText).max(8),
  missingSkills: z.array(summaryText).max(8),
  keywords: z.array(keywordText).max(20),
  evidence: z.array(matchEvidenceSchema).max(10),
}).strict();
export type MatchResult = z.infer<typeof matchResultSchema>;

export const matchAnalysisSchema = z.object({
  id: z.uuid(),
  applicationId: z.uuid(),
  cvVersionId: z.uuid(),
  cvVersionRevision: z.number().int().positive(),
  postingRevisionId: z.uuid(),
  postingRevision: z.number().int().positive(),
  status: jobStatusSchema,
  attempts: z.number().int().min(0).max(3),
  failure: z.enum(["PROCESSING_FAILED", "LEASE_EXPIRED"]).nullable(),
  model: z.string().trim().min(1).max(120),
  promptVersion: z.string().trim().min(1).max(120),
  result: matchResultSchema.nullable(),
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
});
export type MatchAnalysis = z.infer<typeof matchAnalysisSchema>;

export const matchListSchema = z.array(matchAnalysisSchema);

export const matchRequestResponseSchema = z.object({
  match: matchAnalysisSchema,
  reused: z.boolean(),
}).strict();
export type MatchRequestResponse = z.infer<typeof matchRequestResponseSchema>;
