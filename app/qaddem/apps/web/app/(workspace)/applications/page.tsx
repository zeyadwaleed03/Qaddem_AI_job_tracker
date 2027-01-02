"use client";

import { BriefcaseBusiness, ChevronDown, CircleAlert, Columns3, List, LoaderCircle, MessageSquarePlus, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  applicationInputSchema, applicationStageSchema, applicationUpdateSchema,
  type ApplicationDetail, type ApplicationInput, type ApplicationStage, type ApplicationSummary, type ApplicationUpdate,
} from "@qaddem/contracts";
import { ApiError, applicationsKey, clearSession, documentsKey, matchesKey } from "../../api";
import { applicationDetailKey, applicationsApi } from "./application-api";
import { applicationErrorMessage } from "./application-errors";
import { ApplicationForm } from "./application-form";
import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { ToastViewport, useToasts } from "@/components/ui/toast";
import { documentsApi } from "../documents/document-api";

function StagePicker({ application, onMove, disabled, busy }: {
  application: ApplicationSummary;
  onMove: (stage: ApplicationStage) => void;
  disabled: boolean;
  busy: boolean;
}) {
  const t = useTranslations("applications");
  const locale = useLocale();
  const stageLabel = t(`stage.${application.stage}`);
  return <DropdownMenu dir={locale === "ar" ? "rtl" : "ltr"} modal={false}>
    <DropdownMenuTrigger asChild>
      <Button
        type="button"
        variant="outline"
        aria-label={t("moveStage", { role: application.role, stage: stageLabel })}
        aria-busy={busy || undefined}
        disabled={disabled || !application.allowedStages.length}
        className="min-w-32 max-w-full justify-between text-base font-medium"
      >
        <span>{stageLabel}</span>
        <ChevronDown aria-hidden="true" className="size-4 text-muted" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" collisionPadding={8} className="min-w-[var(--radix-dropdown-menu-trigger-width)] bg-surface">
      <DropdownMenuRadioGroup value={application.stage} onValueChange={value => {
        if (value !== application.stage) onMove(applicationStageSchema.parse(value));
      }}>
        {[application.stage, ...application.allowedStages].map(stage =>
          <DropdownMenuRadioItem key={stage} value={stage} className="min-h-10 px-3 ps-8">
            {t(`stage.${stage}`)}
          </DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>;
}

function summaryFromDetail(result: ApplicationDetail): ApplicationSummary {
  return {
    id: result.id, company: result.company, role: result.role, url: result.url,
    source: result.source, location: result.location, cvVersionId: result.cvVersionId,
    stage: result.stage, allowedStages: result.allowedStages, createdAt: result.createdAt,
    updatedAt: result.updatedAt, appliedAt: result.appliedAt,
  };
}

export default function Page() {
  const t = useTranslations("applications");
  const tErrors = useTranslations("applications.errors");
  const tRoot = useTranslations();
  const locale = useLocale();
  const client = useQueryClient();
  const { toasts, notify, dismiss } = useToasts();
  const [view, setView] = useState<"list" | "board">("list");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ApplicationStage | "all">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [note, setNote] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ApplicationSummary | null>(null);
  const [pendingStage, setPendingStage] = useState<{ application: ApplicationSummary; stage: ApplicationStage } | null>(null);
  const [formResetToken, setFormResetToken] = useState(0);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const list = useQuery({ queryKey: applicationsKey, queryFn: ({ signal }) => applicationsApi.list(signal) });
  const detail = useQuery({
    queryKey: applicationDetailKey(selected ?? ""), enabled: selected !== null,
    queryFn: ({ signal }) => applicationsApi.detail(selected!, signal),
  });
  const documents = useQuery({
    queryKey: documentsKey, queryFn: ({ signal }) => documentsApi.list(signal), enabled: selected !== null,
  });

  function handleMutationError(error: unknown) {
    if (error instanceof ApiError && error.status === 401) void clearSession(client);
    notify(applicationErrorMessage(error, tErrors), "error");
  }

  function refresh(result: ApplicationDetail, prepend = false) {
    client.setQueryData(applicationDetailKey(result.id), result);
    if (prepend) {
      const summary = summaryFromDetail(result);
      client.setQueryData<ApplicationSummary[]>(applicationsKey, current =>
        current ? [summary, ...current.filter(item => item.id !== summary.id)] : current);
    }
    void client.invalidateQueries({ queryKey: applicationsKey });
  }

  const createMutation = useMutation({
    mutationFn: (input: ApplicationInput) => applicationsApi.create(input),
    onSuccess: result => {
      setCreating(false);
      refresh(result, true);
      notify(t("created"));
    },
    onError: handleMutationError,
  });
  const saveMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: ApplicationUpdate }) => applicationsApi.update(id, input),
    onSuccess: result => {
      refresh(result);
      setFormResetToken(current => current + 1);
      notify(t("saved"));
    },
    onError: handleMutationError,
  });
  const stageMutation = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: ApplicationStage }) => applicationsApi.update(id, { stage }),
    onSuccess: (result, variables) => {
      refresh(result);
      setPendingStage(null);
      notify(t("stageMoved", { stage: t(`stage.${variables.stage}`) }));
    },
    onError: handleMutationError,
  });
  const cvMutation = useMutation({
    mutationFn: ({ id, cvVersionId }: { id: string; cvVersionId: string | null }) =>
      applicationsApi.update(id, { cvVersionId }),
    onSuccess: result => {
      refresh(result);
      notify(t("cvUpdated"));
    },
    onError: handleMutationError,
  });
  const addNoteMutation = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => applicationsApi.note(id, text),
    onSuccess: result => {
      refresh(result);
      setNote("");
      notify(t("noteAdded"));
    },
    onError: handleMutationError,
  });
  const removeMutation = useMutation({
    mutationFn: (id: string) => applicationsApi.remove(id),
    onSuccess: (_, id) => {
      setDeleteTarget(null);
      if (selected === id) {
        setSelected(null);
        setNote("");
      }
      client.removeQueries({ queryKey: applicationDetailKey(id) });
      notify(t("deleted"));
      void client.invalidateQueries({ queryKey: applicationsKey });
      void client.resetQueries({ queryKey: matchesKey });
    },
    onError: handleMutationError,
  });

  useEffect(() => {
    for (const error of [list.error, detail.error, documents.error]) {
      if (error instanceof ApiError && error.status === 401) {
        void clearSession(client);
        break;
      }
    }
  }, [client, list.error, detail.error, documents.error]);

  const visible = (list.data ?? []).filter(application =>
    (filter === "all" || application.stage === filter) &&
    [application.company, application.role, application.location, application.source].some(value =>
      value?.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale))));
  const date = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

  function openDetails(id: string, trigger: HTMLElement) {
    saveMutation.reset();
    cvMutation.reset();
    addNoteMutation.reset();
    setNote("");
    returnFocusRef.current = trigger;
    setSelected(id);
  }

  function closeDetails() {
    saveMutation.reset();
    cvMutation.reset();
    addNoteMutation.reset();
    setNote("");
    setSelected(null);
  }

  function card(application: ApplicationSummary) {
    const names = { role: application.role, company: application.company };
    const stageBusy = stageMutation.isPending && pendingStage?.application.id === application.id;
    const listCard = view === "list";
    const role = <h3 className={cn("m-0 min-w-0 font-semibold text-ink", listCard
      ? "break-words text-lg leading-tight"
      : "truncate text-base leading-6")}>
      <bdi className="capitalize">{application.role}</bdi>
    </h3>;
    const company = <p className={cn("m-0 min-w-0 text-sm leading-5 text-muted", listCard
      ? "break-words"
      : "flex-1 basis-40 truncate")}>
      <bdi className={cn("capitalize", !listCard && "font-medium text-ink/80")}>{application.company}</bdi>
      {application.location && <><span aria-hidden="true"> · </span><bdi>{application.location}</bdi></>}
    </p>;
    const actions = <div className={cn("pointer-events-auto relative z-20 flex min-w-0 flex-wrap items-center",
      listCard ? "gap-2" : "gap-1.5")}>
      <StagePicker
        application={application}
        disabled={stageBusy}
        busy={stageBusy}
        onMove={stage => {
          stageMutation.reset();
          setPendingStage({ application, stage });
        }}
      />
      <Button
        type="button"
        variant="destructive"
        size="sm"
        aria-label={t("deleteNamed", names)}
        onClick={() => {
          removeMutation.reset();
          setDeleteTarget(application);
        }}
      >
        <Trash2 aria-hidden="true" />
        {t("delete")}
      </Button>
    </div>;
    return <article
      key={application.id}
      className={cn("group relative rounded-control border border-border bg-surface transition-colors hover:border-primary hover:bg-selection/30 focus-within:border-primary motion-reduce:transition-none",
        listCard ? "px-4 py-4" : "px-3 py-2.5")}
    >
      <Button
        id={`application-card-open-${application.id}`}
        type="button"
        variant="ghost"
        size="sm"
        aria-label={t("openDetails", names)}
        className="absolute inset-0 z-0 h-auto min-h-0 w-auto rounded-control p-0 hover:bg-transparent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        onClick={event => openDetails(application.id, event.currentTarget)}
      />
      <div className={cn("pointer-events-none relative z-10 grid", listCard
        ? "min-h-14 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
        : "gap-2")}>
        {listCard ? <>
          <div className="grid min-w-0 gap-1">{role}{company}</div>
          {actions}
        </> : <>
          {role}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            {company}
            {actions}
          </div>
        </>}
      </div>
    </article>;
  }

  function listError() {
    return <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertDescription>
        <p className="m-0 font-medium">{t("listErrorTitle")}</p>
        <p className="m-0">{applicationErrorMessage(list.error, tErrors)}</p>
        <Button type="button" variant="outline" size="sm" disabled={list.isFetching} onClick={() => void list.refetch()}>
          {tRoot("retry")}
        </Button>
      </AlertDescription>
    </Alert>;
  }

  return <section className="grid gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="m-0">{t("title")}</h2>
      <Dialog open={creating} onOpenChange={open => {
        if (createMutation.isPending) return;
        createMutation.reset();
        setCreating(open);
      }}>
        <DialogTrigger asChild>
          <Button type="button"><Plus aria-hidden="true" />{t("new")}</Button>
        </DialogTrigger>
        <DialogContent
          className="sm:max-w-2xl"
          header={<DialogTitle className="text-[1.375rem] leading-tight capitalize sm:text-2xl">{t("new")}</DialogTitle>}
          aria-describedby={undefined}
        >
          {createMutation.isError && <Alert variant="destructive">
            <AlertDescription>{applicationErrorMessage(createMutation.error, tErrors)}</AlertDescription>
          </Alert>}
          <ApplicationForm
            busy={createMutation.isPending}
            onEdit={() => createMutation.reset()}
            onSubmit={input => createMutation.mutate(applicationInputSchema.parse(input))}
          />
        </DialogContent>
      </Dialog>
    </div>

    <div className="flex flex-wrap items-end gap-3">
      <Label className="search-field grid flex-1 gap-1">
        {t("search")}
        <span className="field-with-icon">
          <Search aria-hidden="true" />
          <Input value={search} onChange={event => setSearch(event.target.value)} />
        </span>
      </Label>
      <Label className="grid gap-1">
        {t("filter")}
        <NativeSelect value={filter} onChange={event => setFilter(event.target.value === "all" ? "all" : applicationStageSchema.parse(event.target.value))}>
          <option value="all">{t("all")}</option>
          {applicationStageSchema.options.map(stage => <option key={stage} value={stage}>{t(`stage.${stage}`)}</option>)}
        </NativeSelect>
      </Label>
      <div className="flex gap-1" aria-label={t("view")}>
        <Button type="button" variant={view === "list" ? "default" : "outline"} aria-pressed={view === "list"} onClick={() => setView("list")}>
          <List aria-hidden="true" />{t("list")}
        </Button>
        <Button type="button" variant={view === "board" ? "default" : "outline"} aria-pressed={view === "board"} onClick={() => setView("board")}>
          <Columns3 aria-hidden="true" />{t("board")}
        </Button>
      </div>
    </div>

    {list.isError ? listError() : list.isPending ? <p role="status">{t("loading")}</p> : !visible.length ?
      <EmptyState icon={BriefcaseBusiness}>{t("empty")}</EmptyState> :
      view === "list" ?
        <div className="grid gap-2">{visible.map(card)}</div> :
        <div className="grid auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-3">
          {applicationStageSchema.options.filter(stage => filter === "all" || stage === filter).map(stage =>
            <section key={stage} className="rounded-control bg-selection p-3">
              <h3 className="mb-3 font-semibold">{t(`stage.${stage}`)} <Badge variant="secondary">{visible.filter(item => item.stage === stage).length}</Badge></h3>
              <div className="grid gap-2">{visible.filter(item => item.stage === stage).map(card)}</div>
            </section>)}
        </div>}

    <Dialog open={selected !== null} onOpenChange={open => { if (!open) closeDetails(); }}>
      <DialogContent
        className="sm:max-w-2xl"
        header={<DialogTitle className="text-[1.375rem] leading-tight sm:text-2xl">{t("details")}</DialogTitle>}
        aria-describedby={undefined}
        onCloseAutoFocus={event => {
          event.preventDefault();
          const target = returnFocusRef.current;
          returnFocusRef.current = null;
          if (target?.isConnected) target.focus();
        }}
      >
        {detail.isError ?
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>
              <p className="m-0 font-medium">{t("detailsErrorTitle")}</p>
              <p className="m-0">{applicationErrorMessage(detail.error, tErrors)}</p>
              <Button type="button" variant="outline" size="sm" disabled={detail.isFetching} onClick={() => void detail.refetch()}>
                {tRoot("retry")}
              </Button>
            </AlertDescription>
          </Alert> :
          detail.isPending ? <p role="status">{t("loadingDetails")}</p> : detail.data && <>
            {saveMutation.isError && <Alert variant="destructive">
              <AlertDescription>{applicationErrorMessage(saveMutation.error, tErrors)}</AlertDescription>
            </Alert>}
            <ApplicationForm
              key={`${detail.data.id}:${formResetToken}`}
              initial={detail.data}
              busy={saveMutation.isPending}
              onEdit={() => saveMutation.reset()}
              onReset={() => saveMutation.reset()}
              onSubmit={input => saveMutation.mutate({ id: detail.data.id, input: applicationUpdateSchema.parse(input) })}
              renderActions={dirty => <div className="grid justify-items-start gap-1">
                {dirty || note.trim() || saveMutation.isPending || cvMutation.isPending || addNoteMutation.isPending
                  ? <Button type="button" variant="outline" disabled aria-describedby={dirty || note.trim() ? "compare-cv-unavailable" : undefined}>
                    <Sparkles aria-hidden="true" />{t("compareCv")}
                  </Button>
                  : <Button asChild variant="outline">
                    <Link href={`/ai-coach?application=${encodeURIComponent(detail.data.id)}`}>
                      <Sparkles aria-hidden="true" />{t("compareCv")}
                    </Link>
                  </Button>}
                {(dirty || note.trim() !== "") && <p id="compare-cv-unavailable" className="m-0 text-xs text-muted">
                  {t("compareCvSaveFirst")}
                </p>}
              </div>}
            />

            <div className="grid gap-1">
              <Label className="grid min-w-0 gap-1">
                {t("cvVersion")}
                <NativeSelect
                  value={detail.data.cvVersionId ?? ""}
                  disabled={cvMutation.isPending || documents.isPending || documents.isError}
                  aria-busy={cvMutation.isPending || undefined}
                  onChange={event => {
                    cvMutation.reset();
                    cvMutation.mutate({ id: detail.data.id, cvVersionId: event.target.value || null });
                  }}
                >
                  <option value="">{t("noCv")}</option>
                  {detail.data.cvVersionId && !documents.data?.some(document =>
                    document.versions.some(version => version.id === detail.data.cvVersionId && version.status === "STORED")) &&
                    <option value={detail.data.cvVersionId}>{t("currentCv")}</option>}
                  {documents.data?.flatMap(document => document.versions
                    .filter(version => version.status === "STORED")
                    .map(version => <option key={version.id} value={version.id}>
                      {document.title} · {t("revision", { number: version.revision })}
                    </option>))}
                </NativeSelect>
              </Label>
              {documents.isPending && <p role="status" className="m-0 text-xs text-muted">{t("loadingCvVersions")}</p>}
              {documents.isError && <Alert variant="destructive">
                <AlertDescription>
                  <p className="m-0">{applicationErrorMessage(documents.error, tErrors)}</p>
                  <Button type="button" variant="outline" size="sm" disabled={documents.isFetching} onClick={() => void documents.refetch()}>
                    {tRoot("retry")}
                  </Button>
                </AlertDescription>
              </Alert>}
              {cvMutation.isPending && <p role="status" className="m-0 text-xs text-muted">{t("updatingCv")}</p>}
            </div>

            <section className="grid gap-2 border-t border-border pt-4">
              <h3 className="m-0 text-base font-semibold">{t("notes")}</h3>
              {detail.data.notes.length ?
                <ul className="m-0 grid list-none gap-2 p-0">
                  {detail.data.notes.map(item => <li key={item.id} className="rounded-control bg-background px-3 py-2">
                    <p className="m-0 whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]"><bdi>{item.text}</bdi></p>
                    <time dateTime={item.createdAt} className="text-xs text-muted">{date(item.createdAt)}</time>
                  </li>)}
                </ul> :
                <p className="m-0 text-sm text-muted">{t("noNotes")}</p>}
              <form className="grid gap-2" onSubmit={(event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                if (!note.trim() || addNoteMutation.isPending) return;
                addNoteMutation.mutate({ id: detail.data.id, text: note });
              }}>
                <div className="grid gap-1">
                  <Label htmlFor="application-note">{t("note")}</Label>
                  <Textarea
                    id="application-note"
                    className="field-sizing-fixed min-h-20 max-h-40 resize-y"
                    rows={3}
                    value={note}
                    disabled={addNoteMutation.isPending}
                    maxLength={10_000}
                    onChange={event => setNote(event.target.value)}
                  />
                </div>
                <Button type="submit" disabled={addNoteMutation.isPending || !note.trim()} aria-busy={addNoteMutation.isPending || undefined}>
                  {addNoteMutation.isPending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <MessageSquarePlus aria-hidden="true" />}
                  {t(addNoteMutation.isPending ? "adding" : "addNote")}
                </Button>
              </form>
            </section>

            <section className="grid gap-2 border-t border-border pt-4">
              <h3 className="m-0 text-base font-semibold">{t("timeline")}</h3>
              <ol className="m-0 grid list-none gap-1.5 p-0 text-sm">
                {detail.data.stageHistory.map(change => <li key={change.id}>
                  {change.fromStage && <><bdi>{t(`stage.${change.fromStage}`)}</bdi> → </>}
                  <bdi>{t(`stage.${change.toStage}`)}</bdi> · <time dateTime={change.createdAt} className="text-muted">{date(change.createdAt)}</time>
                </li>)}
              </ol>
            </section>

            <section className="grid gap-2 border-t border-border pt-4">
              <h3 className="m-0 text-base font-semibold">{t("revisions")}</h3>
              {detail.data.postingRevisions.length ?
                <div className="grid gap-2">
                  {detail.data.postingRevisions.map(revision =>
                    <details key={revision.id} className="rounded-control border border-border px-3 py-2 text-sm">
                      <summary className="cursor-pointer font-medium">
                        {t("revision", { number: revision.revision })} · <time dateTime={revision.createdAt} className="font-normal text-muted">{date(revision.createdAt)}</time>
                      </summary>
                      <p className="m-0 mt-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"><bdi>{revision.text}</bdi></p>
                    </details>)}
                </div> :
                <p className="m-0 text-sm text-muted">{t("noRevisions")}</p>}
            </section>
          </>}
      </DialogContent>
    </Dialog>

    <AlertDialog open={pendingStage !== null} onOpenChange={open => {
      if (!open && !stageMutation.isPending) {
        setPendingStage(null);
        stageMutation.reset();
      }
    }}>
      <AlertDialogContent>
        {pendingStage && <>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("moveStageTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("moveStageDescription", {
                role: pendingStage.application.role,
                company: pendingStage.application.company,
                from: t(`stage.${pendingStage.application.stage}`),
                to: t(`stage.${pendingStage.stage}`),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {stageMutation.isError && <Alert variant="destructive">
            <AlertDescription>{applicationErrorMessage(stageMutation.error, tErrors)}</AlertDescription>
          </Alert>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={stageMutation.isPending}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={stageMutation.isPending}
              aria-busy={stageMutation.isPending || undefined}
              onClick={event => {
                event.preventDefault();
                if (!pendingStage || stageMutation.isPending) return;
                stageMutation.mutate({ id: pendingStage.application.id, stage: pendingStage.stage });
              }}
            >
              {stageMutation.isPending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              {t(stageMutation.isPending ? "moving" : "confirmMove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </>}
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={deleteTarget !== null} onOpenChange={open => {
      if (!open && !removeMutation.isPending) {
        setDeleteTarget(null);
        removeMutation.reset();
      }
    }}>
      <AlertDialogContent>
        {deleteTarget && <>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete")}</AlertDialogTitle>
            <AlertDialogDescription>
              <bdi className="capitalize">{deleteTarget.role}</bdi> · <bdi className="capitalize">{deleteTarget.company}</bdi>. {t("deleteConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {removeMutation.isError && <Alert variant="destructive">
            <AlertDescription>{applicationErrorMessage(removeMutation.error, tErrors)}</AlertDescription>
          </Alert>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMutation.isPending}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={removeMutation.isPending}
              aria-busy={removeMutation.isPending || undefined}
              onClick={event => {
                event.preventDefault();
                if (!deleteTarget || removeMutation.isPending) return;
                removeMutation.mutate(deleteTarget.id);
              }}
            >
              {removeMutation.isPending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
              {t(removeMutation.isPending ? "deleting" : "delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </>}
      </AlertDialogContent>
    </AlertDialog>

    <ToastViewport toasts={toasts} onDismiss={dismiss} />
  </section>;
}
