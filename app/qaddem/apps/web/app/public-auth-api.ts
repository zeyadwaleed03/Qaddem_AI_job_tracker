import {
  authChallengeSchema, googleConfirmResponseSchema, googleLinkStatusSchema, publicAuthStatusSchema, sessionIdentitySchema,
  type EmailCodeInput, type GoogleConfirmInput, type RegistrationInput, type ResetPasswordInput, type ResetStartInput,
} from "@qaddem/contracts";
import { request } from "./api";

function post(path: string, body: RegistrationInput | ResetStartInput | ResetPasswordInput | EmailCodeInput | GoogleConfirmInput = {}) {
  return request<unknown>("auth/" + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export const publicAuthApi = {
  status: async (signal?: AbortSignal) => publicAuthStatusSchema.parse(await request("auth/registration/status", { signal })),
  linkStatus: async (signal?: AbortSignal) => googleLinkStatusSchema.parse(await request("auth/google/link-status", { signal })),
  challenge: async (signal?: AbortSignal) => authChallengeSchema.parse(await request("auth/challenge", { signal })),
  register: (input: RegistrationInput) => post("register", input),
  resetStart: (input: ResetStartInput) => post("reset/start", input),
  resetFinish: (input: ResetPasswordInput) => post("reset/finish", input),
  resend: () => post("challenge/resend"),
  verify: async (input: EmailCodeInput) => sessionIdentitySchema.parse(await post("challenge/verify", input)),
  confirmGoogle: async (input: GoogleConfirmInput) => googleConfirmResponseSchema.parse(await post("google/confirm", input)),
};
