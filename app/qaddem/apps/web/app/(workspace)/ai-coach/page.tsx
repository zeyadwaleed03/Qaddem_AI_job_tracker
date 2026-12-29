"use client";

import { History, Sparkles } from "lucide-react";
import Link from "next/link";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { applicationSummarySchema, type MatchAnalysis, type MatchRequestInput } from "@qaddem/contracts";
import { ApiError, applicationsKey, clearSession, documentsKey, jobsKey, matchesKey } from "../../api";
import { applicationDetailKey, applicationsApi } from "../applications/application-api";
import { documentsApi } from "../documents/document-api";
import { aiCoachApi } from "./ai-coach-api";
import { MatchResult } from "./match-result";
import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";

export default function Page() {
  const t = useTranslations("aiCoach");
  return <Suspense fallback={<p role="status">{t("loadingMatches")}</p>}><CoachEntry /></Suspense>;
}

function CoachEntry() {
  const params = useSearchParams();
  const id = applicationSummarySchema.shape.id.safeParse(params.get("application"));
  const initialApplicationId = id.success ? id.data : "";
  return <CoachWorkspace key={initialApplicationId} initialApplicationId={initialApplicationId} />;
}

function CoachWorkspace({ initialApplicationId }: { initialApplicationId: string }) {
  const t = useTranslations("aiCoach");
  const locale = useLocale();
  const client = useQueryClient();
  const [selectedApplicationId, setApplicationId] = useState(initialApplicationId);
  const [cvVersionId, setCvVersionId] = useState<string | null>(initialApplicationId ? null : "");
  const [postingRevisionId, setPostingRevisionId] = useState("");
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [requestNotice, setRequestNotice] = useState<{ id: string; reused: boolean } | null>(null);

  const applications = useQuery({ queryKey: applicationsKey, queryFn: ({ signal }) => applicationsApi.list(signal) });
  const applicationId = applications.data?.some(item => item.id === selectedApplicationId) ? selectedApplicationId : "";
  const unavailableApplication = Boolean(selectedApplicationId && applications.data && !applicationId);
  const detail = useQuery({
    queryKey: applicationDetailKey(applicationId), enabled: applicationId !== "",
    queryFn: ({ signal }) => applicationsApi.detail(applicationId, signal),
  });
  const documents = useQuery({ queryKey: documentsKey, queryFn: ({ signal }) => documentsApi.list(signal) });
  const jobs = useQuery({ queryKey: jobsKey, queryFn: ({ signal }) => documentsApi.jobs(signal), refetchInterval: 2000 });
  const availability = useQuery({
    queryKey: [...matchesKey, "availability"],
    queryFn: ({ signal }) => aiCoachApi.availability(signal),
    refetchInterval: 10_000,
  });
  const matches = useQuery({
    queryKey: [...matchesKey, applicationId || "all"],
    queryFn: ({ signal }) => aiCoachApi.list(applicationId || undefined, signal),
    refetchInterval: query => {
      const data = query.state.data;
      return data?.some(match => match.status === "QUEUED" || match.status === "RUNNING") ? 1500 : false;
    },
  });

  const requestMatch = useMutation({
    mutationFn: aiCoachApi.request,
    onSuccess: async response => {
      setSelectedMatchId(response.match.id);
      setRequestNotice({ id: response.match.id, reused: response.reused });
      await client.invalidateQueries({ queryKey: matchesKey });
    },
  });
  const retryMatch = useMutation({
    mutationFn: aiCoachApi.retry,
    onSuccess: async () => { await client.invalidateQueries({ queryKey: matchesKey }); },
  });

  const failure = applications.error ?? detail.error ?? documents.error ?? jobs.error ?? matches.error ??
    requestMatch.error ?? retryMatch.error ?? availability.error;
  useEffect(() => {
    if (failure instanceof ApiError && failure.status === 401) void clearSession(client);
  }, [client, failure]);

  const date = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  const jobsByVersion = new Map(jobs.data?.map(job => [job.documentVersionId, job]));
  const cvOptions = (documents.data ?? []).flatMap(document => document.versions
    .filter(version => version.status === "STORED" && jobsByVersion.get(version.id)?.extractionStatus === "READY")
    .map(version => ({ id: version.id, documentTitle: document.title, revision: version.revision })));
  const preferredCvId = cvVersionId ?? detail.data?.cvVersionId;
  const effectiveCvVersionId = preferredCvId && cvOptions.some(option => option.id === preferredCvId) ? preferredCvId : "";
  const revisions = detail.data?.postingRevisions ?? [];
  const effectiveRevisionId = revisions.some(revision => revision.id === postingRevisionId)
    ? postingRevisionId
    : revisions.at(-1)?.id ?? "";
  const selectedMatch = matches.data?.find(match => match.id === selectedMatchId) ?? matches.data?.[0] ?? null;
  const selectedApplication = selectedMatch
    ? applications.data?.find(application => application.id === selectedMatch.applicationId)
    : undefined;
  const canSubmit = Boolean(applicationId && effectiveCvVersionId && effectiveRevisionId && !requestMatch.isPending && !retryMatch.isPending);
  const offlineReady = availability.data?.offline === "READY" && !availability.isError;
  const language = locale === "ar" ? "ar" : "en";

  function selectApplication(value: string) {
    setApplicationId(value);
    setCvVersionId("");
    setPostingRevisionId("");
    setSelectedMatchId(null);
    setRequestNotice(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!applicationId || !effectiveCvVersionId || !effectiveRevisionId) return;
    if (!canSubmit || availability.isPending) return;
    requestMatch.mutate({
      applicationId, cvVersionId: effectiveCvVersionId, postingRevisionId: effectiveRevisionId,
      mode: offlineReady ? "OFFLINE" : "KEYWORDS", language,
    });
  }

  function compareKeywords(match: MatchAnalysis) {
    const input: MatchRequestInput = {
      applicationId: match.applicationId,
      cvVersionId: match.cvVersionId,
      postingRevisionId: match.postingRevisionId,
      mode: "KEYWORDS",
      language,
    };
    requestMatch.mutate(input);
  }

  function historyItem(match: MatchAnalysis) {
    const application = applications.data?.find(item => item.id === match.applicationId);
    const selected = selectedMatch?.id === match.id;
    return <Button key={match.id} type="button" variant="outline" aria-pressed={selected}
      className={"h-auto w-full flex-wrap items-start justify-between gap-2 p-3 text-start" + (selected ? " border-primary bg-selection" : "")}
      onClick={() => { setSelectedMatchId(match.id); setRequestNotice(current => current?.id === match.id ? current : null); }}>
      <span className="grid gap-1">
        <span className="font-semibold">{application ? <bdi>{application.role} · {application.company}</bdi> : t("unknownApplication")}</span>
        <span className="text-xs font-normal text-muted">
          {t("cvRevision", { number: match.cvVersionRevision })} · {t("postingRevision", { number: match.postingRevision })} · {date(match.createdAt)}
        </span>
      </span>
      <span className="flex flex-wrap gap-1">
        <Badge variant="outline">{t(`mode.${match.mode}`)}</Badge>
        <Badge variant={match.status === "FAILED" ? "destructive" : match.status === "SUCCEEDED" ? "secondary" : "outline"}>
          {t(`status.${match.status}`)}
        </Badge>
      </span>
    </Button>;
  }

  return <section className="grid gap-6">
    <header className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0">{t("title")}</h2>
      </div>
      <p className="m-0 max-w-3xl text-muted">{t("description")}</p>
    </header>

    {failure && <Alert variant="destructive"><AlertDescription>
      {locale === "en" && failure instanceof ApiError ? failure.message : t("error")}
    </AlertDescription></Alert>}

    <form onSubmit={submit} className="grid gap-4 rounded-control border border-border bg-surface p-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Label className="grid gap-1">{t("application")}
          <NativeSelect value={applicationId} onChange={event => selectApplication(event.target.value)} required>
            <option value="">{t("chooseApplication")}</option>
            {(applications.data ?? []).map(application =>
              <option key={application.id} value={application.id}>{application.role} · {application.company}</option>)}
          </NativeSelect>
        </Label>
        <Label className="grid gap-1">{t("cvVersion")}
          <NativeSelect value={effectiveCvVersionId} onChange={event => setCvVersionId(event.target.value)}
            disabled={!applicationId || documents.isPending || jobs.isPending} required>
            <option value="">{t("chooseCv")}</option>
            {cvOptions.map(option => <option key={option.id} value={option.id}>
              {option.documentTitle} · {t("cvRevision", { number: option.revision })}
            </option>)}
          </NativeSelect>
        </Label>
        <Label className="grid gap-1">{t("postingRevisionLabel")}
          <NativeSelect value={effectiveRevisionId} onChange={event => setPostingRevisionId(event.target.value)}
            disabled={!applicationId || detail.isPending || !revisions.length} required>
            <option value="">{t("choosePostingRevision")}</option>
            {revisions.map(revision => <option key={revision.id} value={revision.id}>
              {t("postingRevision", { number: revision.revision })} · {date(revision.createdAt)}
            </option>)}
          </NativeSelect>
        </Label>
      </div>

      {!applicationId && applications.data && !applications.data.length && <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        <span>{t("noApplications")}</span>
        <Button asChild variant="outline" size="sm"><Link href="/applications">{t("openApplications")}</Link></Button>
      </div>}
      {unavailableApplication && <p role="status" className="m-0 text-sm text-muted">{t("applicationUnavailable")}</p>}
      {applicationId && detail.data && !revisions.length && <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        <span>{t("noPostingText")}</span>
        <Button asChild variant="outline" size="sm"><Link href="/applications">{t("openApplications")}</Link></Button>
      </div>}
      {documents.data && !documents.isPending && !jobs.isPending && !cvOptions.length && <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        <span>{t("noReadyCv")}</span>
        <Button asChild variant="outline" size="sm"><Link href="/documents">{t("openDocuments")}</Link></Button>
      </div>}

      <div className="grid justify-items-start gap-2">
        <p role="status" className="m-0 text-sm text-muted">
          {t(`availability.${availability.isPending ? "CHECKING" : availability.isError ? "UNAVAILABLE" : availability.data.offline}`)}
        </p>
        {offlineReady && <p id="offline-input-limit" className="m-0 text-xs text-muted">{t("scopeNote")}</p>}
        <Button type="submit" disabled={!canSubmit || availability.isPending}
          aria-describedby={offlineReady ? "offline-input-limit" : undefined}>
          <Sparkles aria-hidden="true" />{requestMatch.isPending ? t("requesting") : offlineReady ? t("runOffline") : t("compareKeywords")}
        </Button>
      </div>
    </form>

    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-lg font-semibold"><History className="size-5 text-primary" aria-hidden="true" />{t("historyTitle")}</h3>
        {applicationId && <span className="text-xs text-muted">{t("historyFiltered")}</span>}
      </div>
      {matches.isPending ? <p role="status" className="m-0">{t("loadingMatches")}</p> : matches.data && matches.data.length ? <div className="grid gap-2">
        {matches.data.map(historyItem)}
      </div> : <EmptyState icon={History}>{t("emptyMatches")}</EmptyState>}
      {selectedMatch && <MatchResult key={selectedMatch.id} match={selectedMatch}
        application={selectedApplication}
        reused={requestNotice?.id === selectedMatch.id && requestNotice.reused}
        retrying={retryMatch.isPending}
        retryAvailable={selectedMatch.retryable && (selectedMatch.mode !== "OFFLINE" || offlineReady)}
        comparing={requestMatch.isPending}
        onCompareKeywords={selectedMatch.mode === "OFFLINE" && selectedMatch.failure !== "INPUT_UNAVAILABLE"
          ? () => compareKeywords(selectedMatch) : undefined}
        onRetry={() => retryMatch.mutate(selectedMatch.id)} />}
    </section>

  </section>;
}
