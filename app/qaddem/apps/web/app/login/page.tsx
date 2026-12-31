"use client";

import { LogIn, Mail } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";
import { Input } from "@/components/ui/input";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "../localized-error";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { asError, clearSession, request, sessionKey } from "../api";
import type { LoginInput, SessionLoginResponse } from "@qaddem/contracts";
import { usePublicAuthStatus } from "../public-auth-ui";
import { GoogleAuth } from "../google-auth";
import { Screen } from "../screen";
import { SessionError, useSession } from "../session-ui";

export default function LoginPage() {
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const client = useQueryClient();
  const session = useSession();
  const registration = usePublicAuthStatus();
  const [resetDone, setResetDone] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("reset") === "done") {
      setResetDone(true);
      url.searchParams.delete("reset");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, []);
  const [error, setError] = useState<{ value: Error } | null>(null);
  const mutation = useMutation({
    mutationFn: (fields: LoginInput) => request<SessionLoginResponse>("auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    }),
  });
  useEffect(() => {
    if (session.data && !session.isError && !session.isFetching) router.replace("/applications");
  }, [router, session.data, session.isError, session.isFetching]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    try {
      const fields = new FormData(form);
      const owner = await mutation.mutateAsync({ email: String(fields.get("email") ?? ""), password: String(fields.get("password") ?? "") });
      await clearSession(client);
      form.reset();
      client.setQueryData(sessionKey, owner);
      router.replace("/applications");
    } catch (error) {
      setError({ value: asError(error) });
    } finally {
      mutation.reset();
    }
  }

  return <Screen>
    {session.isError ? <SessionError error={session.error} retry={() => void session.refetch()} /> : session.isPending || session.data ? <p role="status">{t("checkingSession")}</p> : <section className="login" aria-labelledby="login-heading">
      <header className="auth-intro">
        <h2 id="login-heading">{t("authUi.welcome")}</h2>
        <p>{t("authUi.description")}</p>
      </header>
      <div className="auth-form">
        {resetDone && <Alert className="mb-4"><AlertDescription>{t("publicAuth.resetDone")}</AlertDescription></Alert>}
        <form onSubmit={login} className="grid gap-5" aria-busy={mutation.isPending}>
          <div className="grid gap-2">
            <Label htmlFor="login-email">{t("email")}</Label>
            <div className="field-with-icon"><Mail aria-hidden="true" /><Input id="login-email" dir="ltr" name="email" type="email" autoComplete="username" required /></div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="login-password">{t("password")}</Label>
            <PasswordInput id="login-password" name="password" autoComplete="current-password" required />
            {registration.data?.enabled && <Button asChild variant="link" size="sm" className="justify-self-end px-0">
              <Link href="/reset-password">{t("publicAuth.forgot")}</Link>
            </Button>}
          </div>
          {error && <Alert variant="destructive"><AlertDescription>{localizedError(error.value, "login", errors, locale)}</AlertDescription></Alert>}
          <Button type="submit" disabled={mutation.isPending} size="lg"><LogIn aria-hidden="true" className="rtl:rotate-180" />{mutation.isPending ? t("signingIn") : t("signIn")}</Button>
        </form>
        <div className="auth-divider">{t("authUi.or")}</div>
        <GoogleAuth />
        {registration.data?.enabled && <div className="flex flex-wrap items-center justify-center gap-x-2 border-t border-border pt-3">
          <span className="text-sm text-muted">{t("publicAuth.noAccount")}</span>
          <Button asChild variant="link" size="sm" className="px-0"><Link href="/signup">{t("publicAuth.signup")}</Link></Button>
        </div>}
      </div>
    </section>}
  </Screen>;
}
