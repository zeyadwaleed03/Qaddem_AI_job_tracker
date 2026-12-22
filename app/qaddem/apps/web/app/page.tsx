"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Screen } from "./screen";
import { SessionError, useSession } from "./session-ui";

export default function Home() {
  const t = useTranslations();
  const router = useRouter();
  const session = useSession();
  useEffect(() => {
    if (session.isFetching || session.isError || session.data === undefined) return;
    const failed = new URL(window.location.href).searchParams.get("google") === "failed";
    const destination = session.data ? (failed ? "/settings" : "/applications") : "/login";
    router.replace(destination + (failed ? "?google=failed" : ""));
  }, [router, session.data, session.isError, session.isFetching]);
  return <Screen>{session.isError ? <SessionError error={session.error} retry={() => void session.refetch()} /> : <p role="status">{t("checkingSession")}</p>}</Screen>;
}
