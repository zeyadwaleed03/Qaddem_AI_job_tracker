"use client";

import { useTranslations } from "next-intl";
import { ThemeToggle } from "../../theme-toggle";
import { GoogleAuth } from "../../google-auth";

export default function SettingsPage() {
  const t = useTranslations();
  return <section>
    <h2>{t("accountSettings")}</h2>
    <GoogleAuth link />
    <h2>{t("appearance.heading")}</h2>
    <ThemeToggle />
  </section>;
}
