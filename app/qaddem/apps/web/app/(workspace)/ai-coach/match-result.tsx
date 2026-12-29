"use client";

import { CheckCircle2, Clock, Quote, RefreshCw, TriangleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ApplicationSummary, MatchAnalysis } from "@qaddem/contracts";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function MatchResult({ match, application, reused, retrying, retryAvailable, comparing, onCompareKeywords, onRetry }: {
  match: MatchAnalysis;
  application?: ApplicationSummary;
  reused: boolean;
  retrying: boolean;
  retryAvailable: boolean;
  comparing: boolean;
  onCompareKeywords?: () => void;
  onRetry: () => void;
}) {
  const t = useTranslations("aiCoach");
  const locale = useLocale();
  const date = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  const result = match.result;
  const strengthsTitle = t(match.mode === "KEYWORDS" ? "sharedKeywords" : "strengths");
  const gapsTitle = t(match.mode === "KEYWORDS" ? "missingKeywords" : "gaps");
  const statusVariant = match.status === "FAILED" ? "destructive" : match.status === "SUCCEEDED" ? "default" : "secondary";

  return <article className="grid gap-5 rounded-control border border-border bg-surface p-4 sm:p-5">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="m-0 text-lg font-semibold">{t("matchHeading")}</h3>
          <Badge variant="outline">{t(`mode.${match.mode}`)}</Badge>
          <Badge variant={statusVariant}>{t(`status.${match.status}`)}</Badge>
        </div>
        {application && <p className="m-0 text-sm font-medium"><bdi>{application.role} · {application.company}</bdi></p>}
        <p className="m-0 flex flex-wrap items-center gap-1 text-xs text-muted">
          <span>{t("cvRevision", { number: match.cvVersionRevision })}</span>
          <span aria-hidden="true">·</span>
          <span>{t("postingRevision", { number: match.postingRevision })}</span>
          <span aria-hidden="true">·</span>
          <span>{date(match.createdAt)}</span>
          {match.language && <span>· {t(`language.${match.language}`)}</span>}
        </p>
      </div>
      {result && <div className="flex items-baseline gap-1 rounded-control border border-border bg-background px-3 py-1.5">
        <span className="sr-only">{t("scoreLabel")}: </span>
        <span className="font-serif text-2xl font-semibold leading-none text-primary">{result.score}</span>
        <span className="text-xs text-muted">{t("scoreSuffix")}</span>
      </div>}
    </header>

    {reused && <Alert role="status"><AlertDescription>{t("reused")}</AlertDescription></Alert>}

    {match.status === "QUEUED" && <p role="status" className="m-0 flex items-center gap-2 rounded-control bg-selection p-3 text-sm">
      <Clock className="size-4 shrink-0 text-primary" aria-hidden="true" />{t("statusMessage.QUEUED")}
    </p>}
    {match.status === "RUNNING" && <p role="status" className="m-0 flex items-center gap-2 rounded-control bg-selection p-3 text-sm">
      <RefreshCw className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />{t("statusMessage.RUNNING")}
    </p>}
    {match.status === "FAILED" && <div className="grid gap-3">
      <Alert variant="destructive"><AlertDescription>
        {t(`failure.${match.failure ?? "PROCESSING_FAILED"}`)} {t("attempts", { count: match.attempts })}
      </AlertDescription></Alert>
      {(retryAvailable || onCompareKeywords) && <div className="flex flex-wrap gap-2">
        {retryAvailable && <Button type="button" variant="outline" onClick={onRetry} disabled={retrying || comparing}>
          <RefreshCw className={retrying ? "animate-spin motion-reduce:animate-none" : undefined} aria-hidden="true" />
          {t("retryMatch")}
        </Button>}
        {onCompareKeywords && <Button type="button" variant="outline" onClick={onCompareKeywords} disabled={retrying || comparing}>
          {t("compareKeywords")}
        </Button>}
      </div>}
    </div>}

    {match.status === "SUCCEEDED" && result && <div className="grid gap-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="grid gap-2 rounded-control border border-border bg-background p-4" aria-label={strengthsTitle}>
          <h4 className="m-0 flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="size-4 text-primary" aria-hidden="true" />{strengthsTitle}</h4>
          {result.strengths.length ? <ul className="m-0 grid list-disc gap-2 ps-5 text-sm leading-relaxed">
            {result.strengths.map((item, index) => <li key={index}><bdi lang={match.language ?? undefined}>{item}</bdi></li>)}
          </ul> : <p className="m-0 text-sm text-muted">{t("noStrengths")}</p>}
        </section>
        <section className="grid gap-2 rounded-control border border-border bg-background p-4" aria-label={gapsTitle}>
          <h4 className="m-0 flex items-center gap-2 text-sm font-semibold"><TriangleAlert className="size-4 text-accent" aria-hidden="true" />{gapsTitle}</h4>
          {result.missingSkills.length ? <ul className="m-0 grid list-disc gap-2 ps-5 text-sm leading-relaxed">
            {result.missingSkills.map((item, index) => <li key={index}><bdi lang={match.language ?? undefined}>{item}</bdi></li>)}
          </ul> : <p className="m-0 text-sm text-muted">{t("noGaps")}</p>}
        </section>
      </div>

      <section className="grid gap-2" aria-label={t("keywords")}>
        <h4 className="m-0 text-sm font-semibold">{t("keywords")}</h4>
        {result.keywords.length ? <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {result.keywords.map((keyword, index) => <li key={index}><Badge variant="secondary"><bdi>{keyword}</bdi></Badge></li>)}
        </ul> : <p className="m-0 text-sm text-muted">{t("noKeywords")}</p>}
      </section>

      <section className="grid gap-2" aria-label={t("evidence")}>
        <h4 className="m-0 flex items-center gap-2 text-sm font-semibold"><Quote className="size-4 text-primary" aria-hidden="true" />{t("evidence")}</h4>
        {result.evidence.length ? <ul className="m-0 grid list-none gap-3 p-0">
          {result.evidence.map((item, index) => <li key={`${item.source}-${index}`} className="grid gap-1 rounded-control border border-border bg-background p-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t(`evidenceSource.${item.source}`)}</span>
            <blockquote className="m-0 border-s-2 border-primary ps-3 text-sm leading-relaxed">
              <p dir="auto" className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{item.quote}</p>
            </blockquote>
          </li>)}
        </ul> : <p className="m-0 text-sm text-muted">{t("noEvidence")}</p>}
      </section>

      <dl className="m-0 grid gap-2 border-t border-border pt-3 text-xs text-muted sm:grid-cols-2 lg:grid-cols-3">
        <div><dt>{t("model")}</dt><dd className="m-0 font-medium text-ink"><bdi>{match.model}</bdi></dd></div>
        <div><dt>{t("prompt")}</dt><dd className="m-0 font-medium text-ink"><bdi>{match.promptVersion}</bdi></dd></div>
        <div><dt>{t("completed")}</dt><dd className="m-0 font-medium text-ink">{match.completedAt ? date(match.completedAt) : "—"}</dd></div>
      </dl>
    </div>}
  </article>;
}
