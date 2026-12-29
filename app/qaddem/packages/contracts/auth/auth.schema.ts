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

export const passwordMinimum = 12;
export const passwordMaximum = 256;
export const passwordComposition = new RegExp(String.raw`^(?=[\s\S]*\p{Lu})(?=[\s\S]*[\p{P}\p{S}])[\s\S]*$`, "u");
export const newPasswordSchema = z.string().min(passwordMinimum).max(passwordMaximum).regex(passwordComposition);
const email = z.email().max(254);
const code = z.string().regex(/^\d{6}$/);

export const registrationInputSchema = z.object({
  email, password: newPasswordSchema, confirmPassword: z.string().max(passwordMaximum),
}).strict().refine(input => input.password === input.confirmPassword);
export type RegistrationInput = z.infer<typeof registrationInputSchema>;

export const emailCodeInputSchema = z.object({ code }).strict();
export type EmailCodeInput = z.infer<typeof emailCodeInputSchema>;

export const resetStartInputSchema = z.object({ email }).strict();
export type ResetStartInput = z.infer<typeof resetStartInputSchema>;

export const resetPasswordInputSchema = z.object({ code, password: newPasswordSchema }).strict();
export type ResetPasswordInput = z.infer<typeof resetPasswordInputSchema>;

export const googleConfirmInputSchema = z.object({
  password: z.string().min(1).max(passwordMaximum).optional(),
}).strict();
export type GoogleConfirmInput = z.infer<typeof googleConfirmInputSchema>;

export const sessionIdentitySchema = z.object({ id: z.uuid(), email });
export const publicAuthStatusSchema = z.object({ enabled: z.boolean() });
export type PublicAuthStatus = z.infer<typeof publicAuthStatusSchema>;

export const googleLinkStatusSchema = z.object({ available: z.boolean() });
export type GoogleLinkStatus = z.infer<typeof googleLinkStatusSchema>;

export const authChallengeSchema = z.object({
  kind: z.enum(["REGISTER", "RESET", "GOOGLE_CREATE", "GOOGLE_CREATE_CODE", "GOOGLE_LINK", "GOOGLE_LINK_PASSWORD"]),
  email,
  requiresEmailCode: z.boolean(),
});
export type AuthChallengeStatus = z.infer<typeof authChallengeSchema>;

export const googleConfirmResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("verify-email") }),
  z.object({ status: z.literal("signed-in"), owner: sessionIdentitySchema }),
]);
export type GoogleConfirmResponse = z.infer<typeof googleConfirmResponseSchema>;
