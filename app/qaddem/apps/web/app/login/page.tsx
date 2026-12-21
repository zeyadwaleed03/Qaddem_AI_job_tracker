"use client";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "../localized-error";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { clearSession, request, sessionKey } from "../api";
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
  const [error, setError] = useState<{ value: unknown } | null>(null);
  const mutation = useMutation({
    mutationFn: (fields: FormData) => request<{ email: string }>("auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: fields.get("email"), password: fields.get("password") }),
    }),
  });
  useEffect(() => {
    if (session.data && !session.isError && !session.isFetching) router.replace("/dashboard");
  }, [router, session.data, session.isError, session.isFetching]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError(null);
    try {
      const owner = await mutation.mutateAsync(new FormData(form));
      await clearSession(client);
      form.reset();
      client.setQueryData(sessionKey, owner);
      router.replace("/dashboard");
    } catch (error) {
      setError({ value: error });
    } finally {
      mutation.reset();
    }
  }

  return <Screen>
    {session.isError ? <SessionError error={session.error} retry={() => void session.refetch()} /> : session.isPending || session.data ? <p role="status">{t("checkingSession")}</p> : <section className="login">
      <form onSubmit={login}>
        <h2>{t("signInHeading")}</h2>
        <label>{t("email")}<input dir="ltr" name="email" type="email" autoComplete="username" required /></label>
        <label>{t("password")}<input dir="ltr" name="password" type="password" autoComplete="current-password" required /></label>
        <button disabled={mutation.isPending}>{mutation.isPending ? t("signingIn") : t("signIn")}</button>
      </form>
      <GoogleAuth />
      {error && <p role="alert">{localizedError(error.value, "login", errors, locale)}</p>}
    </section>}
  </Screen>;
}
