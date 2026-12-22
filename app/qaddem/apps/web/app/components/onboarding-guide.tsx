"use client";

import { ArrowRight, BriefcaseBusiness, Check, FileText, Languages, X } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { onboardingStatusSchema, type SessionIdentity } from "@qaddem/contracts";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ApiError, clearSession, onboardingKey, request, sessionKey } from "../api";
import { useChangeLocale } from "../i18n-provider";

const steps = ["language", "cv", "job"] as const;
const icons = { language: Languages, cv: FileText, job: BriefcaseBusiness };
const OnboardingContext = createContext<(() => void) | null>(null);

export function useReopenOnboarding() {
  const reopen = useContext(OnboardingContext);
  if (!reopen) throw new Error("Onboarding must be inside the workspace");
  return reopen;
}

export function OnboardingProvider({ ownerId, children }: { ownerId: string; children: ReactNode }) {
  const t = useTranslations("onboarding");
  const locale = useLocale();
  const changeLocale = useChangeLocale();
  const client = useQueryClient();
  const queryKey = [...onboardingKey, ownerId];
  const [step, setStep] = useState(0);
  const [reopened, setReopened] = useState(false);
  const [hidden, setHidden] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const status = useQuery({
    queryKey,
    queryFn: async ({ signal }) => onboardingStatusSchema.parse(await request("auth/onboarding", { signal })),
  });
  const finish = useMutation({
    mutationFn: async () => onboardingStatusSchema.parse(await request("auth/onboarding/complete", { method: "POST" })),
    onSuccess: value => {
      if (client.getQueryData<SessionIdentity | null>(sessionKey)?.id === ownerId) client.setQueryData(queryKey, value);
      setHidden(true);
      setReopened(false);
    },
  });
  const failure = status.error ?? finish.error;
  useEffect(() => {
    if (failure instanceof ApiError && failure.status === 401) void clearSession(client);
  }, [failure, client]);
  useEffect(() => {
    if (reopened) headingRef.current?.focus();
  }, [reopened]);

  function reopen() {
    setStep(0);
    setHidden(false);
    setReopened(true);
    finish.reset();
    if (status.isError) void status.refetch();
  }
  const visible = !hidden && (reopened || status.data?.completed === false);
  const current = steps[step];
  const Icon = icons[current];

  return <OnboardingContext.Provider value={reopen}>
    {visible && <section aria-labelledby="onboarding-heading" className="mb-8 rounded-dialog border border-border bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
        <div className="min-w-0">
          <h2 id="onboarding-heading" ref={headingRef} tabIndex={-1} className="m-0">{t("title")}</h2>
          <p className="mb-0 mt-1 text-sm text-muted">{t("description")}</p>
        </div>
        <Button type="button" variant="ghost" disabled={finish.isPending} onClick={() => finish.mutate()}>
          <X aria-hidden="true" />{t("skipAll")}
        </Button>
      </div>
      <div className="grid gap-5 p-4 sm:p-6">
        <ol className="grid grid-cols-3 gap-2" aria-label={t("progress")}>
          {steps.map((item, index) => <li key={item} aria-current={index === step ? "step" : undefined}
            className="min-w-0">
            <div className={`mb-2 h-1 rounded-control ${index === step ? "bg-accent" : index < step ? "bg-primary" : "bg-border"}`} />
            <span className={`flex items-center gap-1 text-sm ${index === step ? "font-semibold text-ink" : "text-muted"}`}>
              {index < step && <Check className="size-4 shrink-0" aria-hidden="true" />}{t(`${item}.label`)}
            </span>
          </li>)}
        </ol>
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-control bg-warm-surface text-accent"><Icon aria-hidden="true" className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-ink">{t(`${current}.heading`)}</h3>
            <p className="mb-0 mt-1 text-sm text-muted">{t(`${current}.description`)}</p>
            {current === "language" ? <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("language.label")}>
              <Button type="button" variant={locale === "en" ? "secondary" : "outline"} aria-pressed={locale === "en"} onClick={() => changeLocale("en")}><span lang="en">English</span></Button>
              <Button type="button" variant={locale === "ar" ? "secondary" : "outline"} aria-pressed={locale === "ar"} onClick={() => changeLocale("ar")}><span lang="ar">العربية</span></Button>
            </div> : <div className="mt-4">
              <Button asChild variant="outline"><Link href={current === "cv" ? "/documents" : "/applications"}>{t(`${current}.action`)}<ArrowRight className="rtl:rotate-180" aria-hidden="true" /></Link></Button>
            </div>}
          </div>
        </div>
        {finish.isError && <Alert variant="destructive"><AlertDescription>{t("saveError")}</AlertDescription></Alert>}
        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" disabled={!step || finish.isPending} onClick={() => setStep(value => value - 1)}>{t("back")}</Button>
          <div className="flex flex-wrap gap-2">
            {current === "cv" && <Button type="button" variant="ghost" onClick={() => setStep(2)}>{t("skipStep")}</Button>}
            {current === "job" ? <Button type="button" disabled={finish.isPending} onClick={() => finish.mutate()}>
              <Check aria-hidden="true" />{finish.isPending ? t("saving") : t("finish")}
            </Button> : <Button type="button" onClick={() => setStep(value => value + 1)}>{t("continue")}<ArrowRight className="rtl:rotate-180" aria-hidden="true" /></Button>}
          </div>
        </div>
      </div>
    </section>}
    {children}
  </OnboardingContext.Provider>;
}
