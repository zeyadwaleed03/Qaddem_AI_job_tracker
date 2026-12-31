import type { useTranslations } from "next-intl";
import { ApiError } from "./api";

type Translator = ReturnType<typeof useTranslations<"errors">>;
export type ErrorContext = "session" | "login" | "logout" | "googleStart" | "googleStatus" | "preview";

export function localizedError(error: Error, fallback: ErrorContext, t: Translator, locale: string) {
  if (!(error instanceof ApiError)) return t(fallback);
  if (locale === "en") return error.message;

  const origin = /^Invalid request origin\. Open (\S+) and try again\.$/.exec(error.message);
  if (origin) return t("origin", { origin: "\u2068" + origin[1] + "\u2069" });

  switch (error.message) {
    case "Sign in to continue.": return t("required");
    case "Your session is invalid or expired. Sign in again.": return t("expired");
    case "Enter a valid email address and a password of 12–256 characters.": return t("credentialsFormat");
    case "Email or password is incorrect.": return t("credentials");
    case "An account already exists. Sign in to continue.": return t("existingAccount");
    case "Password confirmation failed. Enter your current password and try again.": return t("confirmation");
    case "Google sign-in is currently unavailable. Use password sign-in.": return t("googleDisabled");
  }
  switch (error.status) {
    case 0: return t("network");
    case 400: return t("invalid");
    case 401: return t("unauthorized");
    case 403: return t("forbidden");
    case 404: return t("missing");
    case 429: return t("rate");
    case 503: return t("unavailable");
    default: return t("http", { status: error.status });
  }
}
