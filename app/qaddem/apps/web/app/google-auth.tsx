"use client";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "./localized-error";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { googleStatusKey, request } from "./api";

export function GoogleAuth({ link = false }: { link?: boolean }) {
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  const [error, setError] = useState<{ value: unknown } | "callback" | null>(null);
  const google = useQuery({
    queryKey: googleStatusKey,
    queryFn: ({ signal }) => request<{ enabled: boolean }>("auth/google/status", { signal }),
  });
  const mutation = useMutation({
    mutationFn: (password?: FormDataEntryValue | null) => request<{ url: string }>(link ? "auth/google/link" : "auth/google/start", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(link ? { password } : {}),
    }),
  });

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("google") === "failed") {
      setError("callback");
      url.searchParams.delete("google");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, []);

  async function start(password?: FormDataEntryValue | null) {
    setError(null);
    try {
      const result = await mutation.mutateAsync(password);
      window.location.assign(result.url);
    } catch (error) {
      setError({ value: error });
    } finally {
      mutation.reset();
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = new FormData(form).get("password");
    form.reset();
    void start(password);
  }

  const disabled = google.data?.enabled !== true || google.isError || mutation.isPending;
  return <section className="google-auth">
    {link ? <form onSubmit={confirm}>
      <label>{t("googleConfirm")}<input dir="ltr" name="password" type="password" autoComplete="current-password" required disabled={disabled} /></label>
      <button disabled={disabled}>{t("googleLink")}</button>
    </form> : <button type="button" disabled={disabled} onClick={() => void start()}>{t("googleContinue")}</button>}
    {google.isPending && <p role="status">{t("googleChecking")}</p>}
    {google.data?.enabled === false && <p className="muted">{t("googleUnavailable")}</p>}
    {google.isError && <p role="alert">{localizedError(google.error, "googleStatus", errors, locale)}</p>}
    {error && <p role="alert">{error === "callback" ? t("googleFailed") : localizedError(error.value, "googleStart", errors, locale)}</p>}
  </section>;
}
