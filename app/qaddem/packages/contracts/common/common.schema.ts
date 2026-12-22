import { z } from "zod";

export const healthResponseSchema = z.object({
  service: z.enum(["core", "web"]),
  status: z.literal("ok"),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export type FeaturePreviewResponse = { feature: string; status: "planned" };
