"use client";

import { BriefcaseBusiness, Columns3, List, Plus, Search, Save, Trash2, X, MessageSquarePlus } from "lucide-react";
import { useState, useEffect, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { applicationStageSchema, type ApplicationInput, type ApplicationStage, type ApplicationSummary, type ApplicationDetail } from "@qaddem/contracts";
import { applicationsKey, documentsKey, ApiError, clearSession } from "../../api";
import { documentsApi } from "../documents/document-api";
import { applicationDetailKey, applicationsApi } from "./application-api";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

function StagePicker({ application, onMove, disabled }: {
  application: ApplicationSummary; onMove: (stage: ApplicationStage) => void; disabled: boolean;
}) {
  const t = useTranslations("applications");
  return <NativeSelect aria-label={t("moveStage", { role: application.role })} value={application.stage}
    disabled={disabled || !application.allowedStages.length}
    onChange={event => onMove(applicationStageSchema.parse(event.target.value))}>
    {[application.stage, ...application.allowedStages].map(stage => <option key={stage} value={stage}>{t(`stage.${stage}`)}</option>)}
  </NativeSelect>;
}

function ApplicationForm({ initial, onSubmit, busy }: {
  initial?: ApplicationDetail; onSubmit: (input: ApplicationInput) => void; busy: boolean;
}) {
  const t = useTranslations("applications");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (key: string) => String(fields.get(key) ?? "").trim();
    onSubmit({
      company: value("company"), role: value("role"),
      url: value("url") || null, source: value("source") || null, location: value("location") || null,
      ...(value("postingText") ? { postingText: value("postingText") } : {}),
    });
  }
  return <form onSubmit={submit} className="grid gap-3">
    <div className="grid gap-3 sm:grid-cols-2">
      {(["company", "role", "url", "source", "location"] as const).map(field => <Label key={field} className="grid gap-1">
        {t(field)}<Input name={field} type={field === "url" ? "url" : "text"} defaultValue={initial?.[field] ?? ""}
          required={field === "company" || field === "role"} maxLength={field === "url" ? 2048 : 200} />
      </Label>)}
    </div>
    <Label className="grid gap-1">{t("postingText")}
      <Textarea name="postingText" maxLength={50_000} rows={4} defaultValue={initial?.postingRevisions.at(-1)?.text ?? ""} />
    </Label>
    <Button disabled={busy}>{initial ? <Save aria-hidden="true" /> : <Plus aria-hidden="true" />}{t(initial ? "save" : "create")}</Button>
  </form>;
}

export default function Page() {
  const t = useTranslations("applications");
  const locale = useLocale();
  const client = useQueryClient();
  const [view, setView] = useState<"list" | "board">("list");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ApplicationStage | "all">("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [note, setNote] = useState("");
  const list = useQuery({ queryKey: applicationsKey, queryFn: ({ signal }) => applicationsApi.list(signal) });
  const detail = useQuery({
    queryKey: applicationDetailKey(selected ?? ""), enabled: selected !== null,
    queryFn: ({ signal }) => applicationsApi.detail(selected!, signal),
  });

  const documents = useQuery({ queryKey: documentsKey, queryFn: ({ signal }) => documentsApi.list(signal), enabled: selected !== null });

  const refresh = async (result: ApplicationDetail) => {
    client.setQueryData(applicationDetailKey(result.id), result);
    await client.invalidateQueries({ queryKey: applicationsKey });
  };
  const create = useMutation({ mutationFn: applicationsApi.create, onSuccess: async result => {
    await refresh(result); setCreating(false); setSelected(result.id);
  } });
  const update = useMutation({ mutationFn: ({ id, input }: { id: string; input: Parameters<typeof applicationsApi.update>[1] }) =>
    applicationsApi.update(id, input), onSuccess: refresh });
  const addNote = useMutation({ mutationFn: ({ id, text }: { id: string; text: string }) =>
    applicationsApi.note(id, text), onSuccess: async result => { await refresh(result); setNote(""); } });
  const remove = useMutation({ mutationFn: applicationsApi.remove, onSuccess: async (_, id) => {
    setSelected(null); client.removeQueries({ queryKey: applicationDetailKey(id) });
    await client.invalidateQueries({ queryKey: applicationsKey });
  } });
  const failure = list.error ?? detail.error ?? documents.error ?? create.error ?? update.error ?? addNote.error ?? remove.error;
  useEffect(() => {
    if (failure instanceof ApiError && failure.status === 401) void clearSession(client);
  }, [client, failure]);
  const busy = create.isPending || update.isPending || addNote.isPending || remove.isPending;
  const visible = (list.data ?? []).filter(application =>
    (filter === "all" || application.stage === filter) &&
    [application.company, application.role, application.location, application.source].some(value =>
      value?.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale))));
  const date = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  const move = (id: string, stage: ApplicationStage) => update.mutate({ id, input: { stage } });

  function card(application: ApplicationSummary) {
    return <article key={application.id} className="grid gap-2 rounded-control border border-border bg-surface p-3">
      <Button type="button" variant="ghost" className="justify-start px-0 text-start font-semibold text-ink underline-offset-4 hover:underline" onClick={() => { setSelected(application.id); setNote(""); }}>
        <BriefcaseBusiness aria-hidden="true" /><bdi>{application.role}</bdi>
      </Button>
      <p className="text-sm text-muted"><bdi>{application.company}</bdi>{application.location && <> · <bdi>{application.location}</bdi></>}</p>
      <StagePicker application={application} disabled={busy} onMove={stage => move(application.id, stage)} />
    </article>;
  }

  return <section className="grid gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2>{t("title")}</h2><Button onClick={() => setCreating(!creating)}>{creating ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}{creating ? t("cancel") : t("new")}</Button>
    </div>
    {creating && <div className="rounded-control border border-border p-4"><ApplicationForm busy={busy} onSubmit={input => create.mutate(input)} /></div>}
    <div className="flex flex-wrap items-end gap-3">
      <Label className="search-field grid flex-1 gap-1">{t("search")}<span className="field-with-icon"><Search aria-hidden="true" /><Input value={search} onChange={event => setSearch(event.target.value)} /></span></Label>
      <Label className="grid gap-1">{t("filter")}<NativeSelect value={filter} onChange={event => setFilter(event.target.value === "all" ? "all" : applicationStageSchema.parse(event.target.value))}>
        <option value="all">{t("all")}</option>{applicationStageSchema.options.map(stage => <option key={stage} value={stage}>{t(`stage.${stage}`)}</option>)}
      </NativeSelect></Label>
      <div className="flex gap-1" aria-label={t("view")}>
        <Button variant={view === "list" ? "default" : "outline"} aria-pressed={view === "list"} onClick={() => setView("list")}><List aria-hidden="true" />{t("list")}</Button>
        <Button variant={view === "board" ? "default" : "outline"} aria-pressed={view === "board"} onClick={() => setView("board")}><Columns3 aria-hidden="true" />{t("board")}</Button>
      </div>
    </div>
    {failure && <Alert variant="destructive"><AlertDescription>{locale === "en" && failure instanceof ApiError ? failure.message : t("error")}</AlertDescription></Alert>}
    {list.isPending ? <p role="status">{t("loading")}</p> : !visible.length ? <EmptyState icon={BriefcaseBusiness}>{t("empty")}</EmptyState> : view === "list" ?
      <div className="grid gap-2">{visible.map(card)}</div> :
      <div className="grid auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-3">
        {applicationStageSchema.options.filter(stage => filter === "all" || stage === filter).map(stage => <section key={stage} className="rounded-control bg-selection p-3">
          <h3 className="mb-3 font-semibold">{t(`stage.${stage}`)} <Badge variant="secondary">{visible.filter(item => item.stage === stage).length}</Badge></h3>
          <div className="grid gap-2">{visible.filter(item => item.stage === stage).map(card)}</div>
        </section>)}
      </div>}
    {selected && <section className="grid gap-4 rounded-control border border-border bg-surface p-4">
      <div className="flex justify-between gap-2"><h3>{t("details")}</h3><Button variant="outline" onClick={() => { setSelected(null); setNote(""); }}><X aria-hidden="true" />{t("close")}</Button></div>
      {detail.isPending ? <p role="status">{t("loading")}</p> : detail.data && <>
        <ApplicationForm key={detail.data.id} initial={detail.data} busy={busy} onSubmit={input => update.mutate({ id: selected, input })} />
        <Label className="grid gap-1">{t("cvVersion")}
          <NativeSelect value={detail.data.cvVersionId ?? ""} disabled={busy || documents.isPending}
            onChange={event => update.mutate({ id: selected, input: { cvVersionId: event.target.value || null } })}>
            <option value="">{t("noCv")}</option>
            {documents.data?.flatMap(document => document.versions.filter(version => version.status === "STORED")
              .map(version => <option key={version.id} value={version.id}>{document.title} · {t("revision", { number: version.revision })}</option>))}
          </NativeSelect>
        </Label>
        <h3>{t("notes")}</h3>
        {detail.data.notes.map(item => <p key={item.id} className="whitespace-pre-wrap"><bdi>{item.text}</bdi> <small>{date(item.createdAt)}</small></p>)}
        <form className="grid gap-2" onSubmit={event => { event.preventDefault(); addNote.mutate({ id: selected, text: note }); }}>
          <Label className="grid gap-1">{t("note")}<Textarea value={note} onChange={event => setNote(event.target.value)} required maxLength={10_000} /></Label>
          <Button disabled={busy || !note.trim()}><MessageSquarePlus aria-hidden="true" />{t("addNote")}</Button>
        </form>
        <h3>{t("timeline")}</h3>
        <ol className="grid gap-2">{detail.data.stageHistory.map(change => <li key={change.id}>
          {change.fromStage && <>{t(`stage.${change.fromStage}`)} → </>}{t(`stage.${change.toStage}`)} · {date(change.createdAt)}
        </li>)}</ol>
        <h3>{t("revisions")}</h3>
        {detail.data.postingRevisions.map(revision => <details key={revision.id}><summary>{t("revision", { number: revision.revision })} · {date(revision.createdAt)}</summary><p className="whitespace-pre-wrap"><bdi>{revision.text}</bdi></p></details>)}
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="destructive" disabled={busy}><Trash2 aria-hidden="true" />{t("delete")}</Button></AlertDialogTrigger>
          <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("delete")}</AlertDialogTitle><AlertDialogDescription>{t("deleteConfirm")}</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>{t("cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => remove.mutate(selected)}>{t("delete")}</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>}
    </section>}
  </section>;
}
