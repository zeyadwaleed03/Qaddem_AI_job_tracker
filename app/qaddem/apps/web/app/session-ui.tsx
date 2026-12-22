"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";

import { Button } from "@/components/ui/button";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "./localized-error";
import { useQuery } from "@tanstack/react-query";
import { getSession, sessionKey } from "./api";

export function useSession() {
  return useQuery({ queryKey: sessionKey, queryFn: ({ signal }) => getSession(signal), staleTime: 0 });
}

export function SessionError({ error, retry }: { error: Error; retry: () => void }) {
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  return <section><Alert variant="destructive" className="mt-4"><AlertDescription>{localizedError(error, "session", errors, locale)}</AlertDescription></Alert><Button onClick={retry}>{t("retry")}</Button></section>;
}
