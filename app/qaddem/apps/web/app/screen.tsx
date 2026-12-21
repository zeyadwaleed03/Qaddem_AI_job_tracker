"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useChangeLocale } from "./i18n-provider";

export function Screen({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();
  const changeLocale = useChangeLocale();
  const next = locale === "ar" ? "en" : "ar";
  return (
    <main>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="label">{t("careerWorkspace")} · <span lang="ar" dir="rtl">قدّم</span></p>
          <h1 dir="ltr" lang="en">Qaddem</h1>
        </div>
        <button type="button" className="language-switch" aria-label={t("language")} onClick={() => changeLocale(next)}>
          <span lang={next} dir={next === "ar" ? "rtl" : "ltr"}>{t("languageOption")}</span>
        </button>
      </header>
      {children}
      <nav aria-label={t("serviceHealth")}>
        <a href="/healthz">{t("webHealth")}</a>
        <a href="/api/healthz">{t("coreHealth")}</a>
      </nav>
    </main>
  );
}
