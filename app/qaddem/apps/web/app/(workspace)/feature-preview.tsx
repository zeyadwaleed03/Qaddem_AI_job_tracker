"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";

import { useLocale, useTranslations } from "next-intl";
import { localizedError } from "../localized-error";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { ApiError, clearSession, previewKey, request } from "../api";
import type { FeaturePreviewResponse } from "@qaddem/contracts";
import type { Feature } from "../features";

export function FeaturePreview({ feature }: { feature: Feature }) {
  const client = useQueryClient();
  const t = useTranslations();
  const errors = useTranslations("errors");
  const locale = useLocale();
  const title = t(`features.${feature}.title`);
  const description = t(`features.${feature}.description`);
  const preview = useQuery({
    queryKey: [...previewKey, feature],
    queryFn: ({ signal }) => request<FeaturePreviewResponse>(feature, { signal }),
  });
  useEffect(() => {
    if (preview.error instanceof ApiError && preview.error.status === 401) void clearSession(client);
  }, [client, preview.error]);

  return <section>
    <h2>{title}</h2>
    <p>{description}</p>
    {preview.isFetching && <p role="status">{t("loadingPreview")}</p>}
    {Boolean(preview.data) && <p role="status">{t("demoModule", { feature: title })}</p>}
    {preview.isError && <Alert variant="destructive" className="mt-4"><AlertDescription>{localizedError(preview.error, "preview", errors, locale)}</AlertDescription></Alert>}
  </section>;
}
