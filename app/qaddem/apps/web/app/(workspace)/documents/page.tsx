"use client";

import { Download, Eye, FileText, FileUp, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { maxPdfBytes } from "@qaddem/contracts";
import { ApiError, applicationsKey, clearSession, documentsKey, jobsKey, matchesKey } from "../../api";
import { documentsApi } from "./document-api";
import { EmptyState } from "@/components/empty-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function fileField(form: HTMLFormElement) {
  const value = new FormData(form).get("file");
  if (value instanceof File && value.size > 0) return value;
  return null;
}

function PdfFilePicker({ name, label, disabled }: { name: string; label: string; disabled?: boolean }) {
  const t = useTranslations("documents");
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  useEffect(() => {
    const input = inputRef.current;
    const form = input?.form;
    if (!form) return;
    const handleReset = () => setFileName(null);
    form.addEventListener("reset", handleReset);
    return () => form.removeEventListener("reset", handleReset);
  }, []);

  return <Label className="grid gap-1">
    <span>{label}</span>
    <div className="relative">
      <input
        ref={inputRef}
        name={name}
        type="file"
        accept=".pdf,application/pdf"
        required
        disabled={disabled}
        onChange={(event) => setFileName(event.currentTarget.files?.[0]?.name ?? null)}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <div className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-control border border-input bg-surface py-1.5 pe-1.5 ps-3 text-base transition-[color,box-shadow] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring md:text-base" aria-hidden="true">
        <span className={"min-w-0 flex-1 truncate " + (fileName ? "text-ink" : "text-muted")}>{fileName ?? t("noFile")}</span>
        <Button type="button" variant="outline" size="sm" tabIndex={-1} disabled={disabled} className="shrink-0 pointer-events-none">
          <FileUp aria-hidden="true" />{t("chooseFile")}
        </Button>
      </div>
    </div>
  </Label>;
}

export default function Page() {
  const t = useTranslations("documents");
  const locale = useLocale();
  const client = useQueryClient();
  const [preview, setPreview] = useState<string | null>(null);
  const text = useQuery({
    queryKey: [...documentsKey, "text", preview],
    queryFn: ({ signal }) => documentsApi.text(preview!, signal),
    enabled: preview !== null,
  });
  const documents = useQuery({ queryKey: documentsKey, queryFn: ({ signal }) => documentsApi.list(signal) });
  const jobs = useQuery({ queryKey: jobsKey, queryFn: ({ signal }) => documentsApi.jobs(signal), refetchInterval: 2000 });
  const jobsByVersion = new Map(jobs.data?.map(job => [job.documentVersionId, job]));
  const retryJob = useMutation({ mutationFn: documentsApi.retryJob, onSettled: () => client.invalidateQueries({ queryKey: jobsKey }) });
  const upload = useMutation({ mutationFn: documentsApi.upload, onSettled: () => Promise.all([
    client.invalidateQueries({ queryKey: documentsKey }), client.invalidateQueries({ queryKey: jobsKey }),
  ]) });
  const download = useMutation({ mutationFn: documentsApi.download, onSuccess: link => window.location.assign(link.url) });
  const remove = useMutation({
    mutationFn: documentsApi.deleteVersion,
    onSuccess: async (_, id) => {
      setPreview(current => current === id ? null : current);
      client.removeQueries({ queryKey: [...documentsKey, "text", id] });
      await Promise.all([
        client.invalidateQueries({ queryKey: documentsKey }),
        client.invalidateQueries({ queryKey: jobsKey }),
        client.invalidateQueries({ queryKey: applicationsKey }),
        client.resetQueries({ queryKey: matchesKey }),
      ]);
    },
  });
  const failure = documents.error ?? jobs.error ?? upload.error ?? download.error ?? retryJob.error ?? remove.error ?? text.error;
  useEffect(() => {
    if (failure instanceof ApiError && failure.status === 401) void clearSession(client);
  }, [client, failure]);

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = fileField(form);
    if (!file) return;
    upload.mutate({ kind: "create", title: String(new FormData(form).get("title") ?? ""), file }, { onSuccess: () => form.reset() });
  }

  function version(event: FormEvent<HTMLFormElement>, id: string, kind: "version" | "retry") {
    event.preventDefault();
    const form = event.currentTarget;
    const file = fileField(form);
    if (!file) return;
    upload.mutate(kind === "version" ? { kind, documentId: id, file } : { kind, versionId: id, file }, { onSuccess: () => form.reset() });
  }

  const hasDocuments = (documents.data?.length ?? 0) > 0;

  return <section className="grid gap-5">
    <h2>{t("title")}</h2>
    {failure && <Alert variant="destructive"><AlertDescription>{locale === "en" && failure instanceof ApiError ? failure.message : t("error")}</AlertDescription></Alert>}
    {!hasDocuments && !documents.isPending && <div className="grid gap-3">
      <p className="m-0 text-sm font-semibold text-primary">{t("sizeLimit", { size: maxPdfBytes / 1024 / 1024 })}</p>
      <form onSubmit={create} className="grid gap-3 rounded-control border border-border bg-surface p-4">
        <Label className="grid gap-1">{t("name")}<Input name="title" required maxLength={200} /></Label>
        <PdfFilePicker name="file" label={t("file")} disabled={upload.isPending} />
        <Button disabled={upload.isPending}><FileUp aria-hidden="true" />{t("upload")}</Button>
      </form>
    </div>}
    {documents.isPending ? <p role="status">{t("loading")}</p> : hasDocuments ? documents.data!.map(document => (
      <article key={document.id} className="grid gap-3 rounded-control border border-border bg-surface p-4">
        <h3 className="flex items-center gap-2 font-semibold"><FileText aria-hidden="true" className="size-4 text-primary" /><bdi>{document.title}</bdi></h3>
        <ul className="grid gap-2">{document.versions.map(item => {
          const job = jobsByVersion.get(item.id);
          return <li key={item.id} className="grid gap-2 border-b border-border pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t("version", { number: item.revision })} · <bdi>{item.filename}</bdi> · {t(item.status === "STORED" ? "stored" : "pending")}</span>
            <div className="flex flex-wrap items-center gap-2">
              {item.status === "STORED" && <Button variant="outline" disabled={download.isPending} onClick={() => download.mutate(item.id)}><Download aria-hidden="true" />{t("download")}</Button>}
              <AlertDialog>
                <AlertDialogTrigger asChild><Button variant="destructive" disabled={remove.isPending}><Trash2 aria-hidden="true" />{t("deleteVersion")}</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>{t("deleteVersion")}</AlertDialogTitle><AlertDialogDescription>{t("deleteConfirm")}</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>{t("cancel")}</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => remove.mutate(item.id)}>{t("deleteVersion")}</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
          {item.status === "STORED" && job && <div className="flex flex-wrap items-center gap-2">
            <span role="status">{job.status === "SUCCEEDED" && job.extractionStatus ? t(`extraction.${job.extractionStatus}`) : t(`processing.${job.status}`)}{job.status === "FAILED" && ` · ${t("attempts", { count: job.attempts })}`}</span>
            {job.extractionStatus === "READY" && <Button variant="outline" aria-expanded={preview === item.id} onClick={() => setPreview(current => current === item.id ? null : item.id)}><Eye aria-hidden="true" />{t(preview === item.id ? "hideText" : "previewText")}</Button>}
            {job.status === "FAILED" && <Button variant="outline" disabled={retryJob.isPending} onClick={() => retryJob.mutate(job.id)}>{t("retryProcessing")}</Button>}
          </div>}
          {preview === item.id && job?.extractionStatus === "READY" && <section aria-label={t("previewText")} className="min-w-0 rounded-control border border-border bg-background p-4">
            {text.isPending ? <p role="status">{t("loadingText")}</p> : text.isError ? <Alert variant="destructive"><AlertDescription>{t("textError")}</AlertDescription></Alert> : text.data?.status === "READY" && <div className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-sm leading-relaxed">
              {text.data.text.split("\n").map((line, index) => <p key={index} dir="auto" className="m-0 min-h-4 [overflow-wrap:anywhere]">{line}</p>)}
            </div>}
          </section>}
          {item.status === "PENDING" && <form onSubmit={event => version(event, item.id, "retry")} className="grid gap-2">
            <PdfFilePicker name="file" label={t("retryFile")} disabled={upload.isPending} />
            <Button disabled={upload.isPending} variant="outline"><RotateCcw aria-hidden="true" />{t("retry")}</Button>
          </form>}
        </li>;
        })}</ul>
        <form onSubmit={event => version(event, document.id, "version")} className="grid gap-2">
          <p className="m-0 text-sm font-semibold text-primary dark:text-muted">{t("sizeLimit", { size: maxPdfBytes / 1024 / 1024 })}</p>
          <PdfFilePicker name="file" label={t("newVersion")} disabled={upload.isPending} />
          <Button disabled={upload.isPending} variant="outline"><FileUp aria-hidden="true" />{t("uploadVersion")}</Button>
        </form>
      </article>
    )) : <EmptyState icon={FileText}>{t("empty")}</EmptyState>}
  </section>;
}
