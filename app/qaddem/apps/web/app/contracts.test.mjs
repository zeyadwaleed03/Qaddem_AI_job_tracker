import assert from "node:assert/strict";
import test from "node:test";
import { applicationInputSchema, applicationUpdateSchema, applicationDetailSchema } from "@qaddem/contracts";

test("wire contracts distinguish create, update and invalid payloads", () => {
  assert.deepEqual(applicationInputSchema.parse({ company: " Example ", role: "Engineer" }), { company: "Example", role: "Engineer" });
  for (const body of [
    { company: "Example", role: "Engineer", ownerId: "foreign" },
    { company: "Example", role: "Engineer", url: "not a URL" },
    { company: "Example", role: "Engineer", url: "https://user:password@example.test/" },
    { company: null, role: "Engineer" },
  ]) assert.equal(applicationInputSchema.safeParse(body).success, false);
  assert.equal(applicationUpdateSchema.safeParse({}).success, false);
  assert.equal(applicationUpdateSchema.safeParse({ role: null }).success, false);
  assert.equal(applicationUpdateSchema.safeParse({ source: null, stage: "APPLIED" }).success, true);
});

test("application details require serialized dates and nested history", () => {
  const id = "1c7aa8d1-0daa-4db2-9f37-17d94efbe3b0";
  const now = new Date().toISOString();
  const detail = { id, company: "Synthetic", role: "Engineer", stage: "WISHLIST", allowedStages: ["APPLIED"],
    url: null, source: null, location: null, cvVersionId: null, createdAt: now, updatedAt: now, appliedAt: null,
    postingRevisions: [], notes: [], stageHistory: [{ id, sequence: 1, fromStage: null, toStage: "WISHLIST", createdAt: now }] };
  assert.deepEqual(applicationDetailSchema.parse(detail), detail);
  assert.equal(applicationDetailSchema.safeParse({ ...detail, createdAt: new Date() }).success, false);
  assert.equal(applicationDetailSchema.safeParse({ ...detail, notes: undefined }).success, false);
});

test("PDF wire contracts reject unsafe filenames and oversize reservations", async () => {
  const { createDocumentInputSchema, pdfVersionInputSchema, maxPdfBytes, documentVersionSchema } = await import("@qaddem/contracts");
  assert.equal(createDocumentInputSchema.safeParse({ title: "CV", filename: "ملف.pdf", size: 128 }).success, true);
  for (const filename of ["../cv.pdf", "folder/cv.pdf", "folder\\cv.pdf", "cv.exe"]) {
    assert.equal(pdfVersionInputSchema.safeParse({ filename, size: 128 }).success, false);
  }
  assert.equal(pdfVersionInputSchema.safeParse({ filename: "cv.pdf", size: maxPdfBytes + 1 }).success, false);
  assert.equal(pdfVersionInputSchema.safeParse({ filename: "cv.pdf", size: "128" }).success, false);
  assert.equal(documentVersionSchema.safeParse({ id: "invalid", status: "STORED" }).success, false);
});

test("document job contracts validate status, attempts and bounded failure codes", async () => {
  const { documentJobSchema } = await import("@qaddem/contracts");
  const job = { id: "00000000-0000-4000-8000-000000000001", documentVersionId: "00000000-0000-4000-8000-000000000002",
    status: "FAILED", attempts: 3, failure: "LEASE_EXPIRED", extractionStatus: null };
  assert.equal(documentJobSchema.safeParse(job).success, true);
  assert.equal(documentJobSchema.safeParse({ ...job, attempts: 4 }).success, false);
  assert.equal(documentJobSchema.safeParse({ ...job, failure: "raw internal exception" }).success, false);
});

test("version text preview requires an explicit readable or terminal extraction result", async () => {
  const { documentTextSchema } = await import("@qaddem/contracts");
  const versionId = "00000000-0000-4000-8000-000000000001";
  assert.ok(documentTextSchema.safeParse({ versionId, status: "READY", text: "مهندس برمجيات" }).success);
  assert.ok(documentTextSchema.safeParse({ versionId, status: "NO_TEXT", text: null }).success);
  assert.ok(!documentTextSchema.safeParse({ versionId, status: "INVALID_PDF", text: "unexpected" }).success);
  assert.ok(!documentTextSchema.safeParse({ versionId, status: "READY", text: "" }).success);
});

test("AI match contracts validate bounded scores, evidence and edge metadata", async () => {
  const { matchRequestInputSchema, matchResultSchema, matchAnalysisSchema } = await import("@qaddem/contracts");
  const ids = {
    applicationId: "00000000-0000-4000-8000-000000000001",
    cvVersionId: "00000000-0000-4000-8000-000000000002",
    postingRevisionId: "00000000-0000-4000-8000-000000000003",
  };
  assert.equal(matchRequestInputSchema.safeParse(ids).success, true);
  assert.equal(matchRequestInputSchema.safeParse({ ...ids, postingRevisionId: undefined }).success, true);
  assert.equal(matchRequestInputSchema.safeParse({ ...ids, ownerId: ids.applicationId }).success, false);
  assert.equal(matchRequestInputSchema.safeParse({ ...ids, cvVersionId: "invalid" }).success, false);
  assert.equal(matchRequestInputSchema.safeParse({ ...ids, mode: "OFFLINE" }).success, false);
  assert.equal(matchRequestInputSchema.safeParse({ ...ids, mode: "OFFLINE", language: "ar", postingRevisionId: undefined }).success, false);
  assert.equal(matchRequestInputSchema.safeParse({ ...ids, mode: "KEYWORDS", language: "ar" }).success, true);
  assert.equal(matchRequestInputSchema.safeParse({ ...ids, mode: "SIMULATION", language: "ar" }).success, false);
  const result = {
    score: 72,
    strengths: ["Matches \"postgresql\" in both this CV version and the posting."],
    missingSkills: ["No mention of \"kubernetes\" in this CV version."],
    keywords: ["postgresql", "kubernetes"],
    evidence: [
      { source: "CV", quote: "Software Engineer with PostgreSQL" },
      { source: "POSTING", quote: "We need PostgreSQL and Kubernetes" },
    ],
  };
  assert.equal(matchResultSchema.safeParse(result).success, true);
  assert.equal(matchResultSchema.safeParse({ ...result, score: 101 }).success, false);
  assert.equal(matchResultSchema.safeParse({ ...result, score: 72.5 }).success, false);
  assert.equal(matchResultSchema.safeParse({ ...result, evidence: [{ source: "OTHER", quote: "x" }] }).success, false);
  const now = new Date().toISOString();
  const match = {
    id: "00000000-0000-4000-8000-000000000004", ...ids, cvVersionRevision: 1, postingRevision: 2,
    status: "SUCCEEDED", attempts: 1, failure: null, retryable: false, mode: "SIMULATION", language: null,
    model: "fake-deterministic-coach-v1", promptVersion: "match-v1", result, createdAt: now, completedAt: now,
  };
  assert.equal(matchAnalysisSchema.safeParse(match).success, true);
  assert.equal(matchAnalysisSchema.safeParse({ ...match, failure: "internal details" }).success, false);
  assert.equal(matchAnalysisSchema.safeParse({ ...match, createdAt: new Date() }).success, false);
  assert.equal(matchAnalysisSchema.safeParse({ ...match, result: { ...result, score: 101 } }).success, false);
});

const applicationDetailFixture = (postingText = "Original posting") => {
  const id = "1c7aa8d1-0daa-4db2-9f37-17d94efbe3b0";
  const now = "2026-12-26T10:00:00.000Z";
  return {
    id, company: "Synthetic Studio", role: "Frontend Engineer", url: null, source: null,
    location: "Remote", cvVersionId: null, stage: "WISHLIST", allowedStages: ["APPLIED"],
    createdAt: now, updatedAt: now, appliedAt: null, notes: [], stageHistory: [],
    postingRevisions: postingText ? [{ id, revision: 1, text: postingText, createdAt: now }] : [],
  };
};

test("application form normalizes create input and omits empty posting text", async () => {
  const { toFormValues, validateApplicationForm } = await import("./(workspace)/applications/application-validation.ts");
  const result = validateApplicationForm({
    company: " Synthetic Studio ", role: " Frontend Engineer ", url: " ", source: "", location: " ",
    postingText: "   ",
  });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.payload, {
    company: "Synthetic Studio", role: "Frontend Engineer",
    url: null, source: null, location: null,
  });
  const withPosting = validateApplicationForm({
    ...toFormValues(), company: "Synthetic Studio", role: "Frontend Engineer", postingText: " First posting ",
  });
  assert.equal(withPosting.payload.postingText, "First posting");
});

test("application form reports field validation issues for localized inline errors", async () => {
  const { validateApplicationForm } = await import("./(workspace)/applications/application-validation.ts");
  const result = validateApplicationForm({
    company: " ", role: " ", url: "https://user:secret@example.test/job", source: "", location: "",
    postingText: "x".repeat(50_001),
  });
  assert.deepEqual(result.errors, {
    company: "required", role: "required", url: "invalidUrl", postingText: "tooLong",
  });
  assert.equal(result.payload, null);
});

test("clearing saved posting text blocks saving even when other fields changed", async () => {
  const { toFormValues, validateApplicationForm } = await import("./(workspace)/applications/application-validation.ts");
  const initial = applicationDetailFixture();
  const values = { ...toFormValues(initial), company: "Changed Studio", postingText: "   " };
  const result = validateApplicationForm(values, initial);
  assert.equal(result.postingClearBlocked, true);
  assert.deepEqual(result.errors, {});
  assert.equal(result.payload, null);

  const onlyCleared = validateApplicationForm({ ...toFormValues(initial), postingText: "" }, initial);
  assert.equal(onlyCleared.postingClearBlocked, true);
  assert.equal(onlyCleared.payload, null);
});

test("application form sends only changed fields and never sends clear posting text", async () => {
  const { toFormValues, validateApplicationForm } = await import("./(workspace)/applications/application-validation.ts");
  const initial = applicationDetailFixture();
  const values = toFormValues(initial);
  assert.equal(validateApplicationForm(values, initial).payload, null);
  assert.deepEqual(
    validateApplicationForm({ ...values, company: "Changed Studio" }, initial).payload,
    { company: "Changed Studio" },
  );
  assert.deepEqual(
    validateApplicationForm({ ...values, company: "Changed Studio", postingText: "Second posting" }, initial).payload,
    { company: "Changed Studio", postingText: "Second posting" },
  );
  assert.deepEqual(
    validateApplicationForm({ ...toFormValues(applicationDetailFixture("")), company: "Changed Studio" }, applicationDetailFixture("")).payload,
    { company: "Changed Studio" },
  );
});
