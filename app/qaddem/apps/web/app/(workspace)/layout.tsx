"use client";

import { OnboardingProvider } from "@/components/onboarding-guide";
import { Alert, AlertDescription } from "@/components/ui/alert";


import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "../localized-error";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { asError, ApiError, clearSession, request } from "../api";
import { Screen } from "../screen";
import { SessionError, useSession } from "../session-ui";

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const client = useQueryClient();
  const session = useSession();
  const [error, setError] = useState<{ value: Error } | null>(null);
  const logout = useMutation({
    mutationFn: async () => {
      try {
        await request<void>("auth/logout", { method: "POST" });
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error;
      }
    },
  });
  useEffect(() => {
    if (session.data === null) {
      void clearSession(client).then(() => router.replace("/login"));
    }
  }, [client, router, session.data]);

  async function signOut() {
    setError(null);
    try {
      await logout.mutateAsync();
      await clearSession(client);
      router.replace("/login");
    } catch (error) {
      setError({ value: asError(error) });
    } finally {
      logout.reset();
    }
  }

  const account = session.data && !session.isError
    ? { email: session.data.email, signingOut: logout.isPending, signOut: () => void signOut() }
    : undefined;

  return <Screen account={account}>
    {session.isError ? <SessionError error={session.error} retry={() => void session.refetch()} /> : !account ? <p role="status">{t("checkingSession")}</p> : <>
      {error && <Alert variant="destructive" className="mt-4"><AlertDescription>{localizedError(error.value, "logout", errors, locale)}</AlertDescription></Alert>}
      <OnboardingProvider key={session.data!.id} ownerId={session.data!.id}>{children}</OnboardingProvider>
    </>}
  </Screen>;
}
