import { z } from "zod";

export const loginInputSchema = z.object({ email: z.email().max(254), password: z.string().min(12).max(256) }).strict();
export type LoginInput = z.infer<typeof loginInputSchema>;
export const googleLinkInputSchema = z.object({ password: z.string().min(1).max(256) }).strict();
export type GoogleLinkInput = z.infer<typeof googleLinkInputSchema>;
export type SessionIdentity = { id: string; email: string };
export type SessionLoginResponse = SessionIdentity;
export type GoogleStatusResponse = { enabled: boolean };
export type GoogleAuthorizationResponse = { url: string };

export const onboardingStatusSchema = z.object({ completed: z.boolean() });
export type OnboardingStatus = z.infer<typeof onboardingStatusSchema>;
