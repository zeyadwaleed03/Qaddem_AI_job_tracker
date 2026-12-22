"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { DestinationIcon } from "@/components/destination-icon";
import { features } from "../../features";

export default function DashboardPage() {
  const t = useTranslations();
  return <section>
    <h2>{t("careerHeading")}</h2>
    <p className="muted">{t("previews")}</p>
    <div className="features">{features.map((path) =>
      <Link className="feature" key={path} href={"/" + path}>
        <strong className="flex items-center gap-2"><DestinationIcon path={path} />{t(`features.${path}.title`)}</strong><span>{t(`features.${path}.description`)}</span><small>{t("openPreview")}</small>
      </Link>)}</div>
  </section>;
}
