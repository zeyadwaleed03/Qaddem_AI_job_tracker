"use client";

import { LoaderCircle, Plus, RotateCcw, Save } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { ApplicationDetail, ApplicationInput, ApplicationUpdate } from "@qaddem/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  applicationFields,
  toFormValues,
  validateApplicationForm,
  type ApplicationField,
  type ApplicationFieldErrors,
  type ApplicationFormValues,
} from "./application-validation";

const textFields = ["company", "role", "url", "source", "location"] as const;
const requiredFields = new Set<ApplicationField>(["company", "role"]);
const maxLengths: Record<ApplicationField, number> = {
  company: 200, role: 200, url: 2048, source: 200, location: 200, postingText: 50_000,
};

type ApplicationTranslator = ReturnType<typeof useTranslations<"applications">>;

function issueMessage(field: ApplicationField, issue: NonNullable<ApplicationFieldErrors[ApplicationField]>, t: ApplicationTranslator) {
  if (issue === "required") return t(field === "role" ? "validation.roleRequired" : "validation.companyRequired");
  if (issue === "invalidUrl") return t("validation.urlInvalid");
  if (issue === "tooLong") return t(field === "postingText" ? "validation.postingTooLong" : "validation.tooLong");
  return t("validation.invalid");
}

type ApplicationFormProps = {
  initial?: ApplicationDetail;
  busy: boolean;
  onSubmit: (payload: ApplicationInput | ApplicationUpdate) => void;
  onEdit?: () => void;
  onReset?: () => void;
  renderActions?: (dirty: boolean) => ReactNode;
};

export function ApplicationForm({ initial, busy, onSubmit, onEdit, onReset, renderActions }: ApplicationFormProps) {
  const t = useTranslations("applications");
  const initialValues = toFormValues(initial);
  const [values, setValues] = useState<ApplicationFormValues>(initialValues);
  const [errors, setErrors] = useState<ApplicationFieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const validation = validateApplicationForm(values, initial);
  const dirty = Boolean(initial) && applicationFields.some(field => values[field].trim() !== initialValues[field].trim());

  function change(field: ApplicationField, value: string) {
    setValues(current => ({ ...current, [field]: value }));
    setErrors(current => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    onEdit?.();
  }

  function blur(field: ApplicationField) {
    const result = validateApplicationForm(values, initial);
    setErrors(current => {
      const next = { ...current };
      if (result.errors[field]) next[field] = result.errors[field];
      else delete next[field];
      return next;
    });
  }

  function reset() {
    setValues(toFormValues(initial));
    setErrors({});
    onReset?.();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateApplicationForm(values, initial);
    setErrors(result.errors);
    if (!result.payload) {
      const firstInvalid = applicationFields.find(field => result.errors[field]);
      if (firstInvalid) formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    onSubmit(result.payload);
  }

  function describedBy(field: ApplicationField) {
    const ids: string[] = [];
    if (errors[field]) ids.push(`application-${field}-error`);
    if (field === "postingText" && validation.postingClearBlocked) ids.push("application-postingText-clear");
    return ids.length ? ids.join(" ") : undefined;
  }

  return <form ref={formRef} noValidate onSubmit={submit} className="grid gap-3">
    <div className="grid gap-3 sm:grid-cols-2">
      {textFields.map(field => {
        const error = errors[field];
        const id = `application-${field}`;
        return <div key={field} className="grid min-w-0 content-start gap-1">
          <Label htmlFor={id} className="flex items-center gap-1">
            {t(field)}
            {requiredFields.has(field) && <span className="text-destructive" aria-hidden="true">*</span>}
          </Label>
          <Input
            id={id}
            name={field}
            type={field === "url" ? "url" : "text"}
            className={field === "company" || field === "role" ? "capitalize" : undefined}
            value={values[field]}
            disabled={busy}
            aria-required={requiredFields.has(field) || undefined}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy(field)}
            maxLength={maxLengths[field]}
            onChange={event => change(field, event.target.value)}
            onBlur={() => blur(field)}
          />
          {error && <p id={`${id}-error`} role="alert" className="m-0 text-xs leading-relaxed text-destructive">
            {issueMessage(field, error, t)}
          </p>}
        </div>;
      })}
    </div>
    <div className="grid min-w-0 gap-1">
      <Label htmlFor="application-postingText">{t("postingText")}</Label>
      <Textarea
        id="application-postingText"
        name="postingText"
        className="field-sizing-fixed min-h-32 max-h-64 resize-y"
        rows={6}
        value={values.postingText}
        disabled={busy}
        aria-invalid={Boolean(errors.postingText || validation.postingClearBlocked) || undefined}
        aria-describedby={describedBy("postingText")}
        maxLength={maxLengths.postingText}
        onChange={event => change("postingText", event.target.value)}
        onBlur={() => blur("postingText")}
      />
      {errors.postingText && <p id="application-postingText-error" role="alert" className="m-0 text-xs leading-relaxed text-destructive">
        {issueMessage("postingText", errors.postingText, t)}
      </p>}
      {validation.postingClearBlocked && <p id="application-postingText-clear" role="status" className="m-0 text-xs leading-relaxed text-destructive">
        {t("postingClearBlocked")}
      </p>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="submit"
        disabled={busy || validation.postingClearBlocked || (Boolean(initial) && !dirty)}
        aria-busy={busy || undefined}
      >
        {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : initial ? <Save aria-hidden="true" /> : <Plus aria-hidden="true" />}
        {t(busy ? (initial ? "saving" : "creating") : (initial ? "save" : "create"))}
      </Button>
      {initial && <Button type="button" variant="outline" disabled={busy || !dirty} onClick={reset}>
        <RotateCcw aria-hidden="true" />{t("reset")}
      </Button>}
    </div>
    {renderActions?.(dirty)}
  </form>;
}
