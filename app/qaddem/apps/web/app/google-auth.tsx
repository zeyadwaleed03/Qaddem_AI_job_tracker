"use client";

import Image from "next/image";
import googleLogo from "./assets/google-g.png";
import { Alert, AlertDescription } from "@/components/ui/alert";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "./localized-error";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import type { GoogleStatusResponse, GoogleAuthorizationResponse, GoogleLinkInput } from "@qaddem/contracts";
import { asError, googleStatusKey, request } from "./api";

function GoogleMark() {
  return <span className="google-mark" aria-hidden="true">
    <Image src={googleLogo} alt="" width={18} height={18} unoptimized className="size-[18px] object-contain" />
  </span>;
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
