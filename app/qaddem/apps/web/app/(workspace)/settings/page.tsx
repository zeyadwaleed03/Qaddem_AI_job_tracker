"use client";

import { useTranslations } from "next-intl";
import { GoogleAuth } from "../../google-auth";

export default function SettingsPage() {
  const t = useTranslations();
  return <section>
    <h2>{t("accountSettings")}</h2>
    <GoogleAuth link />
  </section>;
}
