import {
  applicationInputSchema,
  type ApplicationDetail,
  type ApplicationInput,
  type ApplicationUpdate,
} from "@qaddem/contracts";

export const applicationFields = ["company", "role", "url", "source", "location", "postingText"] as const;
export type ApplicationField = (typeof applicationFields)[number];
export type ApplicationFormValues = Record<ApplicationField, string>;
export type ApplicationFieldIssue = "required" | "tooLong" | "invalidUrl" | "invalidValue";
export type ApplicationFieldErrors = Partial<Record<ApplicationField, ApplicationFieldIssue>>;

export type ApplicationValidationResult = {
  errors: ApplicationFieldErrors;
  payload: ApplicationInput | ApplicationUpdate | null;
  hasChanges: boolean;
  postingClearBlocked: boolean;
};

export function toFormValues(detail?: ApplicationDetail): ApplicationFormValues {
  return {
    company: detail?.company ?? "",
    role: detail?.role ?? "",
    url: detail?.url ?? "",
    source: detail?.source ?? "",
    location: detail?.location ?? "",
    postingText: detail?.postingRevisions.at(-1)?.text ?? "",
  };
}

function isApplicationField(value: unknown): value is ApplicationField {
  return typeof value === "string" && (applicationFields as readonly string[]).includes(value);
}

function issuesFromZod(error: { issues: { path: PropertyKey[]; code: string }[] }): ApplicationFieldErrors {
  const errors: ApplicationFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (!isApplicationField(field) || errors[field]) continue;
    if (issue.code === "too_big") errors[field] = "tooLong";
    else if (field === "url") errors[field] = "invalidUrl";
    else if (issue.code === "too_small") errors[field] = "required";
    else errors[field] = "invalidValue";
  }
  return errors;
}

export function validateApplicationForm(
  values: ApplicationFormValues,
  initial?: ApplicationDetail,
): ApplicationValidationResult {
  const normalized = {
    company: values.company.trim(),
    role: values.role.trim(),
    url: values.url.trim() || null,
    source: values.source.trim() || null,
    location: values.location.trim() || null,
    postingText: values.postingText.trim(),
  };
  const latestPostingText = initial?.postingRevisions.at(-1)?.text ?? "";
  const postingClearBlocked = Boolean(initial && latestPostingText && !normalized.postingText);
  const postingForValidation = normalized.postingText || latestPostingText || undefined;
  const parsed = applicationInputSchema.safeParse({
    company: normalized.company,
    role: normalized.role,
    url: normalized.url,
    source: normalized.source,
    location: normalized.location,
    ...(postingForValidation ? { postingText: postingForValidation } : {}),
  });
  if (!parsed.success) {
    return { errors: issuesFromZod(parsed.error), payload: null, hasChanges: false, postingClearBlocked };
  }

  if (!initial) {
    return { errors: {}, payload: parsed.data, hasChanges: true, postingClearBlocked: false };
  }

  const changes: ApplicationUpdate = {};
  if (parsed.data.company !== initial.company) changes.company = parsed.data.company;
  if (parsed.data.role !== initial.role) changes.role = parsed.data.role;
  if ((parsed.data.url ?? null) !== (initial.url ?? null)) changes.url = parsed.data.url ?? null;
  if ((parsed.data.source ?? null) !== (initial.source ?? null)) changes.source = parsed.data.source ?? null;
  if ((parsed.data.location ?? null) !== (initial.location ?? null)) changes.location = parsed.data.location ?? null;
  if (normalized.postingText && normalized.postingText !== latestPostingText) changes.postingText = normalized.postingText;

  const hasChanges = Object.keys(changes).length > 0;
  return {
    errors: {},
    payload: postingClearBlocked || !hasChanges ? null : changes,
    hasChanges,
    postingClearBlocked,
  };
}
