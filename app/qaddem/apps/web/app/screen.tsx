"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { WorkspaceNavigation, type WorkspaceAccount } from "@/components/workspace-navigation";
import { ThemeToggle } from "./theme-toggle";
import { useChangeLocale } from "./i18n-provider";

export function Screen({ children, account }: { children: ReactNode; account?: WorkspaceAccount }) {
  const t = useTranslations();
  const locale = useLocale();
  const changeLocale = useChangeLocale();
  const next = locale === "ar" ? "en" : "ar";

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" data-slot="skip-link" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-2 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary">{t("navigation.skip")}</a>
      <header className="site-header sticky top-0 z-40 border-b border-border bg-background">
        <div className="header-inner">
          <Link href={account ? "/applications" : "/"} data-slot="brand" className="brand-link" aria-label={t("navigation.home")}>
            <span lang="ar" dir="rtl">قدّم</span>
            <h1 dir="ltr" lang="en">Qaddem</h1>
          </Link>
          {account && <WorkspaceNavigation account={account} />}
          <div className="header-actions">
            <ThemeToggle compact />
            <Button type="button" variant="ghost" size="icon" className="language-switch sm:w-auto sm:px-3" aria-label={t("language")} onClick={() => changeLocale(next)}>
              <span lang={next} dir={next === "ar" ? "rtl" : "ltr"} className="hidden sm:inline">{t("languageOption")}</span>
              <span lang={next} className="sm:hidden" aria-hidden="true">{next === "ar" ? "ع" : "EN"}</span>
            </Button>
          </div>
        </div>
      </header>
      <main id="main-content" className={account ? "workspace-main" : "public-main"} tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="site-footer-inner">
          <Link href={account ? "/applications" : "/"} className="footer-brand" aria-label={t("navigation.home")}>
            <span lang="ar" dir="rtl">قدّم</span>
            <span lang="en" dir="ltr">Qaddem</span>
          </Link>
          <p>{t("footer.tagline")}</p>
          <span className="footer-copyright">© {new Date().getFullYear()} Qaddem</span>
        </div>
      </footer>
    </div>
  );
}
