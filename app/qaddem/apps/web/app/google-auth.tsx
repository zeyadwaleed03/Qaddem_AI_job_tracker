"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "./localized-error";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import type { GoogleStatusResponse, GoogleAuthorizationResponse, GoogleLinkInput } from "@qaddem/contracts";
import { asError, googleLinkStatusKey, googleStatusKey, request } from "./api";
import { publicAuthApi } from "./public-auth-api";

function GoogleMark() {
  return <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z" />
    <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.9 1.3-4.2 2.1-6.8 2.1-5.2 0-9.7-3.5-11.3-8.2H5.8v5.2A20 20 0 0 0 24 44Z" />
    <path fill="#FBBC05" d="M12.7 28a12 12 0 0 1 0-7.9v-5.2H5.8a20 20 0 0 0 0 18.3l6.9-5.2Z" />
    <path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.9-5.9A19.7 19.7 0 0 0 24 4 20 20 0 0 0 5.8 14.9l6.9 5.2c1.6-4.7 6.1-8.2 11.3-8.2Z" />
  </svg>;
}

export function GoogleAuth({ link = false }: { link?: boolean }) {
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  const [error, setError] = useState<{ value: Error } | "callback" | null>(null);
  const google = useQuery({
    queryKey: googleStatusKey,
    queryFn: ({ signal }) => request<GoogleStatusResponse>("auth/google/status", { signal }),
  });
  const eligibility = useQuery({
    queryKey: googleLinkStatusKey,
    queryFn: ({ signal }) => publicAuthApi.linkStatus(signal),
    enabled: link,
    staleTime: 0,
  });
  const mutation = useMutation({
    mutationFn: (password?: FormDataEntryValue | null) => request<GoogleAuthorizationResponse>(link ? "auth/google/link" : "auth/google/start", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(link ? { password: String(password ?? "") } satisfies GoogleLinkInput : {}),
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
      setError({ value: asError(error) });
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

  if (link && eligibility.data?.available === false) return null;
  if (link && eligibility.isError) return <Alert variant="destructive">
    <AlertDescription>{localizedError(eligibility.error, "googleStatus", errors, locale)}</AlertDescription>
  </Alert>;
  if (link && !eligibility.data) return <p role="status">{t("googleChecking")}</p>;

  const disabled = google.data?.enabled !== true || google.isError || mutation.isPending;
  return <section className="google-auth">
    {link ? <form onSubmit={confirm}>
      <div className="mb-4 grid gap-2"><Label htmlFor="google-password">{t("googleConfirm")}</Label><PasswordInput id="google-password" name="password" autoComplete="current-password" required disabled={disabled} /></div>
      <Button variant="outline" className="google-button" disabled={disabled}><GoogleMark />{t("googleLink")}</Button>
    </form> : <Button type="button" variant="outline" size="lg" className="google-button" disabled={disabled} onClick={() => void start()}><GoogleMark />{mutation.isPending ? t("authUi.googleStarting") : t("googleContinue")}</Button>}
    {google.isPending && <p role="status">{t("googleChecking")}</p>}
    {google.data?.enabled === false && <p className="muted">{t("googleUnavailable")}</p>}
    {google.isError && <Alert variant="destructive" className="mt-4"><AlertDescription>{localizedError(google.error, "googleStatus", errors, locale)}</AlertDescription></Alert>}
    {error && <Alert variant="destructive" className="mt-4"><AlertDescription>{error === "callback" ? t("googleFailed") : localizedError(error.value, "googleStart", errors, locale)}</AlertDescription></Alert>}
  </section>;
}
