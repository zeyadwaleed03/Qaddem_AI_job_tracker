import { z } from "zod";
import { jobStatusSchema } from "../jobs/index.ts";

export const matchModeSchema = z.enum(["SIMULATION", "KEYWORDS", "OFFLINE"]);
export type MatchMode = z.infer<typeof matchModeSchema>;
export const matchLanguageSchema = z.enum(["en", "ar"]);
export type MatchLanguage = z.infer<typeof matchLanguageSchema>;

export const matchRequestInputSchema = z.object({
  applicationId: z.uuid(),
  cvVersionId: z.uuid(),
  postingRevisionId: z.uuid().optional(),
  mode: z.enum(["KEYWORDS", "OFFLINE"]).optional(),
  language: matchLanguageSchema.optional(),
}).strict().refine(input => input.mode === undefined
  ? input.language === undefined
  : input.postingRevisionId !== undefined && input.language !== undefined);
export type MatchRequestInput = z.infer<typeof matchRequestInputSchema>;

export const coachAvailabilitySchema = z.object({
  offline: z.enum(["DISABLED", "UNAVAILABLE", "READY"]),
  model: z.string().nullable(),
}).strict();
export type CoachAvailability = z.infer<typeof coachAvailabilitySchema>;

export const matchFailureSchema = z.enum([
  "PROCESSING_FAILED", "LEASE_EXPIRED", "MODEL_UNAVAILABLE", "MODEL_TIMEOUT", "INVALID_RESULT", "INPUT_UNAVAILABLE",
]);
export type MatchFailure = z.infer<typeof matchFailureSchema>;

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
  failure: matchFailureSchema.nullable(),
  retryable: z.boolean(),
  mode: matchModeSchema,
  language: matchLanguageSchema.nullable(),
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
