"use client";

import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useReopenOnboarding } from "@/components/onboarding-guide";
import { useTranslations } from "next-intl";
import { ThemeToggle } from "../../theme-toggle";
import { GoogleAuth } from "../../google-auth";

export default function SettingsPage() {
  const t = useTranslations();
  const reopen = useReopenOnboarding();
  return <section>
    <h2>{t("accountSettings")}</h2>
    <GoogleAuth link />
    <h2>{t("appearance.heading")}</h2>
    <ThemeToggle />
    <h2>{t("onboarding.settingsHeading")}</h2>
    <Button type="button" variant="outline" onClick={reopen}><BookOpen aria-hidden="true" />{t("onboarding.restart")}</Button>
  </section>;
}
