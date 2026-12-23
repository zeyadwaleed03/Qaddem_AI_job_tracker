"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { WorkspaceNavigation, type WorkspaceAccount } from "@/components/workspace-navigation";
import { ThemeToggle } from "./theme-toggle";
import { useChangeLocale } from "./i18n-provider";

const socialLinks = [
  {
    id: "x",
    href: "https://x.com/qaddem",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    id: "linkedin",
    href: "https://www.linkedin.com/company/qaddem",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
      </svg>
    ),
  },
  {
    id: "github",
    href: "https://github.com/qaddem",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
      </svg>
    ),
  },
  {
    id: "instagram",
    href: "https://www.instagram.com/qaddem.app",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.848 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z" />
      </svg>
    ),
  },
  {
    id: "facebook",
    href: "https://www.facebook.com/qaddem",
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    ),
  },
] as const;

export function Screen({ children, account }: { children: ReactNode; account?: WorkspaceAccount }) {
  const t = useTranslations();
  const locale = useLocale();
  const changeLocale = useChangeLocale();
  const next = locale === "ar" ? "en" : "ar";
  const productLinks = account
    ? [
        { href: "/applications", label: t("features.applications.title") },
        { href: "/documents", label: t("navigation.documents") },
        { href: "/settings", label: t("settings") },
      ]
    : [
        { href: "/", label: t("footer.home") },
        { href: "/login", label: t("footer.signIn") },
      ];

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
          <div className="footer-grid">
            <div className="footer-brand-block">
              <Link href={account ? "/applications" : "/"} className="footer-wordmark" aria-label={t("navigation.home")}>
                <span className="footer-wordmark-en" lang="en" dir="ltr">Qaddem</span>
                <span className="footer-wordmark-ar" lang="ar" dir="rtl">قدّم</span>
              </Link>
              <p className="footer-tagline">{t("footer.tagline")}</p>
            </div>

            <nav className="footer-column" aria-labelledby="footer-product">
              <h2 id="footer-product" className="footer-heading">{t("footer.product")}</h2>
              <ul className="footer-links">
                {productLinks.map((link) => (
                  <li key={link.href + link.label}>
                    <Link href={link.href} className="footer-link">{link.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="footer-column">
              <h2 className="footer-heading">{t("footer.contact")}</h2>
              <ul className="footer-links">
                <li>
                  <a href={`mailto:${t("footer.email")}`} className="footer-link">{t("footer.email")}</a>
                </li>
                <li className="footer-muted">{t("footer.location")}</li>
              </ul>
            </div>

            <div className="footer-column">
              <h2 className="footer-heading">{t("footer.connect")}</h2>
              <ul className="footer-socials">
                {socialLinks.map((social) => (
                  <li key={social.id}>
                    <a href={social.href} className="footer-social-link" target="_blank" rel="noopener noreferrer" aria-label={t(`footer.social.${social.id}`)} title={t(`footer.social.${social.id}`)}>
                      <span className="footer-social-icon" aria-hidden="true">{social.icon}</span>
                      <span className="sr-only">{t(`footer.social.${social.id}`)}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <p className="footer-copyright">{t("footer.copyright", { year: new Date().getFullYear() })}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
