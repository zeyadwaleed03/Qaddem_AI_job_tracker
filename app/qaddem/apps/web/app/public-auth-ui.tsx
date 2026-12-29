"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { newPasswordSchema, passwordMaximum, passwordMinimum, registrationInputSchema, resetPasswordInputSchema, type AuthChallengeStatus, type SessionIdentity } from "@qaddem/contracts";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { ApiError, asError, authChallengeKey, clearSession, publicAuthStatusKey, sessionKey } from "./api";
import { localizedError } from "./localized-error";
import { publicAuthApi } from "./public-auth-api";
import { Screen } from "./screen";

export function usePublicAuthStatus() {
  return useQuery({
    queryKey: publicAuthStatusKey,
    queryFn: ({ signal }) => publicAuthApi.status(signal),
  });
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <Screen>
    <section className="login" aria-labelledby="public-auth-heading">
      <header className="auth-intro"><h2 id="public-auth-heading">{title}</h2></header>
      <div className="auth-form">{children}</div>
    </section>
  </Screen>;
}

function BackToLogin() {
  const t = useTranslations("publicAuth");
  return <Button asChild variant="link" className="mt-4 px-0"><Link href="/login">{t("backToLogin")}</Link></Button>;
}

function Failure({ error }: { error: Error | null }) {
  const t = useTranslations("publicAuth");
  const errors = useTranslations("errors");
  const locale = useLocale();
  if (!error) return null;
  const message = error instanceof ApiError && error.message.startsWith("The code or request")
    ? t("invalidCode")
    : localizedError(error, "login", errors, locale);
  return <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert>;
}

function NewPassword() {
  const t = useTranslations("publicAuth");
  return <div className="grid gap-2">
    <Label htmlFor="new-password">{t("newPassword")}</Label>
    <PasswordInput id="new-password" name="password" autoComplete="new-password" minLength={passwordMinimum} maxLength={passwordMaximum}
      aria-describedby="password-rules" required />
    <p id="password-rules" className="muted">{t("passwordRules")}</p>
  </div>;
}

function formText(fields: FormData, key: string) {
  const value = fields.get(key);
  return typeof value === "string" ? value : "";
}

export function PublicAuthStart({ mode }: { mode: "signup" | "reset" }) {
  const t = useTranslations();
  const router = useRouter();
  const client = useQueryClient();
  const status = usePublicAuthStatus();
  const [problem, setProblem] = useState<"passwordMismatch" | "invalidEmail" | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);
  const focusConfirmation = useRef(false);

  useEffect(() => {
    if (showConfirmation && focusConfirmation.current) {
      focusConfirmation.current = false;
      confirmationInput.current?.focus();
    }
  }, [showConfirmation]);

  function checkPassword(value: string) {
    const valid = newPasswordSchema.safeParse(value).success;
    setShowRules(value.length > 0 && !valid);
    setShowConfirmation(valid);
    return valid;
  }

  function finishPassword(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Tab" && !event.shiftKey) {
      checkPassword(event.currentTarget.value);
    } else if (event.key === "Enter" && !showConfirmation && checkPassword(event.currentTarget.value)) {
      event.preventDefault();
      focusConfirmation.current = true;
    }
  }

  const mutation = useMutation({
    gcTime: 0,
    mutationFn: (fields: { email: string; password?: string; confirmPassword?: string }) =>
      fields.password !== undefined && fields.confirmPassword !== undefined
        ? publicAuthApi.register({ email: fields.email, password: fields.password, confirmPassword: fields.confirmPassword })
        : publicAuthApi.resetStart({ email: fields.email }),
    onSuccess: async () => {
      await client.resetQueries({ queryKey: authChallengeKey });
      router.push("/auth/verify");
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(null);
    const fields = new FormData(event.currentTarget);
    const email = formText(fields, "email").trim();
    if (mode === "reset") {
      mutation.mutate({ email });
      return;
    }
    const password = formText(fields, "password");
    if (!checkPassword(password)) {
      passwordInput.current?.focus();
      return;
    }
    if (!showConfirmation) {
      focusConfirmation.current = true;
      return;
    }
    const confirmPassword = formText(fields, "confirmPassword");
    if (password !== confirmPassword) {
      setProblem("passwordMismatch");
      confirmationInput.current?.focus();
      return;
    }
    const result = registrationInputSchema.safeParse({ email, password, confirmPassword });
    if (!result.success) {
      setProblem("invalidEmail");
      return;
    }
    mutation.mutate(result.data);
  }

  return <Panel title={t(mode === "signup" ? "publicAuth.signup" : "publicAuth.reset")}>
    {status.isPending && <p role="status">{t("checkingSession")}</p>}
    <Failure error={status.error} />
    {status.data?.enabled === false && <p>{t("publicAuth.closed")}</p>}
    {status.data?.enabled && <form onSubmit={submit} className="grid gap-5" aria-busy={mutation.isPending}>
      <div className="grid gap-2">
        <Label htmlFor="auth-email">{t("email")}</Label>
        <Input id="auth-email" name="email" type="email" dir="ltr" autoComplete="email" maxLength={254} required />
      </div>
      {mode === "signup" && <div className="grid gap-2"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget) && passwordInput.current) {
            checkPassword(passwordInput.current.value);
          }
        }}>
        <Label htmlFor="new-password">{t("publicAuth.newPassword")}</Label>
        <PasswordInput ref={passwordInput} id="new-password" name="password" autoComplete="new-password"
          maxLength={passwordMaximum} aria-invalid={showRules || undefined}
          aria-describedby={showRules ? "signup-password-rules" : undefined} required
          onKeyDown={finishPassword}
          onChange={event => {
            const value = event.currentTarget.value;
            setShowConfirmation(false);
            setShowRules(visible => visible && value.length > 0 && !newPasswordSchema.safeParse(value).success);
            if (problem === "passwordMismatch") setProblem(null);
          }} />
        {showRules && <p id="signup-password-rules" role="alert" className="text-sm text-destructive">
          {t("publicAuth.passwordRules")}
        </p>}
      </div>}
      {mode === "signup" && showConfirmation && <div className="grid gap-2">
        <Label htmlFor="confirm-password">{t("publicAuth.confirmPassword")}</Label>
        <PasswordInput ref={confirmationInput} id="confirm-password" name="confirmPassword" autoComplete="new-password"
          maxLength={passwordMaximum} required aria-invalid={problem === "passwordMismatch" || undefined}
          aria-describedby={problem === "passwordMismatch" ? "signup-password-mismatch" : undefined}
          onChange={() => { if (problem === "passwordMismatch") setProblem(null); }} />
        {problem === "passwordMismatch" && <p id="signup-password-mismatch" role="alert" className="text-sm text-destructive">
          {t("publicAuth.passwordMismatch")}
        </p>}
      </div>}
      {problem === "invalidEmail" && <Alert variant="destructive"><AlertDescription>{t("publicAuth.invalidEmail")}</AlertDescription></Alert>}
      {!problem && !showRules && <Failure error={mutation.error} />}
      <Button disabled={mutation.isPending}>{t(mode === "signup" ? "publicAuth.signup" : "publicAuth.sendCode")}</Button>
    </form>}
    <BackToLogin />
  </Panel>;
}

export function PublicAuthVerify() {
  const t = useTranslations("publicAuth");
  const challenge = useQuery({
    queryKey: authChallengeKey,
    queryFn: ({ signal }) => publicAuthApi.challenge(signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  if (challenge.isPending) return <Panel title={t("verify")}><p role="status">{t("loading")}</p></Panel>;
  if (!challenge.data) return <Panel title={t("verify")}>
    <Failure error={challenge.error} />
    <BackToLogin />
  </Panel>;
  return <ChallengeForm key={challenge.data.kind} challenge={challenge.data} />;
}

function ChallengeForm({ challenge }: { challenge: AuthChallengeStatus }) {
  const t = useTranslations();
  const router = useRouter();
  const client = useQueryClient();
  const [validationError, setValidationError] = useState(false);
  const [resent, setResent] = useState(false);
  const { kind, email, requiresEmailCode } = challenge;
  const linking = kind === "GOOGLE_LINK" || kind === "GOOGLE_LINK_PASSWORD";
  const google = kind === "GOOGLE_CREATE" || linking;
  const reset = kind === "RESET";
  const title = linking ? "linkTitle" : google ? "googleCreate" : reset ? "reset" : "verify";
  const prompt = linking ? "linkPrompt" : google ? (requiresEmailCode ? "googleCodePrompt" : "googleCreatePrompt")
    : reset ? "resetPrompt" : "verifyPrompt";

  const finish = useMutation({
    gcTime: 0,
    mutationFn: async (fields: { code: string; password: string }) => {
      if (google) {
        return publicAuthApi.confirmGoogle(kind === "GOOGLE_LINK_PASSWORD" ? { password: fields.password } : {});
      }
      if (reset) {
        await publicAuthApi.resetFinish(fields);
        return { status: "reset" } as const;
      }
      return { status: "signed-in", owner: await publicAuthApi.verify({ code: fields.code }) } as const;
    },
    onSuccess: async (result) => {
      if (result.status === "verify-email") {
        await client.invalidateQueries({ queryKey: authChallengeKey });
        return;
      }
      await clearSession(client);
      if (result.status === "reset") {
        router.replace("/login?reset=done");
      } else {
        client.setQueryData<SessionIdentity>(sessionKey, result.owner);
        router.replace("/applications");
      }
    },
  });
  const resend = useMutation({ mutationFn: publicAuthApi.resend, onSuccess: () => setResent(true) });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(false);
    const fields = new FormData(event.currentTarget);
    const input = { code: formText(fields, "code"), password: formText(fields, "password") };
    if (reset && !resetPasswordInputSchema.safeParse(input).success) return setValidationError(true);
    finish.mutate(input);
  }

  return <Panel title={t(`publicAuth.${title}`)}>
    <form onSubmit={submit} className="grid gap-5" aria-busy={finish.isPending || resend.isPending}>
      <p className="wrap-anywhere">{t(`publicAuth.${prompt}`, { email: "\u2068" + email + "\u2069" })}</p>
      {!google && <div className="grid gap-2">
        <Label htmlFor="email-code">{t("publicAuth.code")}</Label>
        <Input id="email-code" name="code" dir="ltr" inputMode="numeric" autoComplete="one-time-code"
          pattern="[0-9]{6}" maxLength={6} required />
      </div>}
      {reset && <NewPassword />}
      {kind === "GOOGLE_LINK_PASSWORD" && <div className="grid gap-2">
        <Label htmlFor="link-password">{t("password")}</Label>
        <PasswordInput id="link-password" name="password" autoComplete="current-password" maxLength={passwordMaximum} required />
      </div>}
      {validationError && <Alert variant="destructive"><AlertDescription>{t("publicAuth.passwordRules")}</AlertDescription></Alert>}
      <Failure error={finish.error ?? resend.error} />
      {resent && !resend.error && <p role="status">{t(reset ? "publicAuth.resetResent" : "publicAuth.resent")}</p>}
      <Button disabled={finish.isPending || resend.isPending}>
        {t(linking ? "publicAuth.linkAndSignIn" : google && !requiresEmailCode ? "publicAuth.createAndSignIn"
          : google ? "publicAuth.sendCode" : reset ? "publicAuth.savePassword" : "publicAuth.verify")}
      </Button>
      {!google && <Button type="button" variant="outline" disabled={finish.isPending || resend.isPending}
        onClick={() => { setResent(false); finish.reset(); resend.mutate(); }}>{t("publicAuth.resend")}</Button>}
    </form>
    <BackToLogin />
  </Panel>;
}
