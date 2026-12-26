import type { useTranslations } from "next-intl";
import { ApiError } from "../../api";

type ApplicationErrorTranslator = ReturnType<typeof useTranslations<"applications.errors">>;

export function applicationErrorMessage(error: unknown, t: ApplicationErrorTranslator): string {
  if (!(error instanceof ApiError)) return t("generic");
  if (error.status === 0) return t("network");

  switch (error.message) {
    case "Application not found.":
      return t("notFound");
    case "This stage transition is invalid.":
      return t("invalidStage");
    case "Document version not found.":
      return t("cvNotFound");
    case "Provide at least one field to update.":
      return t("noChanges");
  }

  switch (error.status) {
    case 400:
      return t("invalidFields");
    case 401:
      return t("sessionExpired");
    case 404:
      return t("notFound");
    case 409:
      return t("conflict");
    case 429:
      return t("rateLimited");
    case 503:
      return t("unavailable");
    default:
      return t("http", { status: error.status });
  }
}
