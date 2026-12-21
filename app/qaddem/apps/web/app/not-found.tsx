"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Screen } from "./screen";

export default function NotFound() {
  const t = useTranslations();
  return <Screen>
    <h2>{t("notFound")}</h2>
    <p>{t("notFoundDescription")}</p>
    <Link href="/">{t("backHome")}</Link>
  </Screen>;
}
