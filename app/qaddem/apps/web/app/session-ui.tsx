"use client";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "./localized-error";
import { useQuery } from "@tanstack/react-query";
import { getSession, sessionKey } from "./api";

export function useSession() {
  return useQuery({ queryKey: sessionKey, queryFn: ({ signal }) => getSession(signal), staleTime: 0 });
}

export function SessionError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  return <section><p role="alert">{localizedError(error, "session", errors, locale)}</p><button onClick={retry}>{t("retry")}</button></section>;
}
