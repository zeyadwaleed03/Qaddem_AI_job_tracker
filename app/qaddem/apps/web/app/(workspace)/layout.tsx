"use client";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "../localized-error";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ApiError, clearSession, request } from "../api";
import { features } from "../features";
import { Screen } from "../screen";
import { SessionError, useSession } from "../session-ui";

const links = ["dashboard", ...features, "settings"] as const;

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const session = useSession();
  const [error, setError] = useState<{ value: unknown } | null>(null);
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
      setError({ value: error });
    } finally {
      logout.reset();
    }
  }

  return <Screen>
    {session.isError ? <SessionError error={session.error} retry={() => void session.refetch()} /> : !session.data ? <p role="status">{t("checkingSession")}</p> : <>
      <div className="toolbar"><p><bdi>{session.data.email}</bdi></p><button onClick={() => void signOut()} disabled={logout.isPending}>{t("signOut")}</button></div>
      <nav aria-label={t("workspace")} className="workspace-nav">
        {links.map((path) => <Link key={path} href={"/" + path} aria-current={pathname === "/" + path ? "page" : undefined}>{path === "dashboard" || path === "settings" ? t(path) : t(`features.${path}.title`)}</Link>)}
      </nav>
      {error && <p role="alert">{localizedError(error.value, "logout", errors, locale)}</p>}
      {children}
    </>}
  </Screen>;
}
