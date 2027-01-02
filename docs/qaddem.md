# Qaddem — Job Tracker with AI Coach

Qaddem comes from the Arabic **قدّم**, meaning “apply” in the context of a job. Use **Qaddem** in the interface, `qaddem` for technical identifiers and `@qaddem` for workspace packages.

The [release plan](RELEASES.md) sets scope and sprint order. The [architecture decision](adr/0002-qaddem.md) defines service ownership. The [VM stack](../vm-track/compose/docker-compose.yaml) continues to use the published tutorial image.

The [local workspace](../app/qaddem/README.md) already supports tracked applications and private PDF versions with English and Arabic text extraction. See the [roadmap review](ROADMAP.md#open-qaddem-pull-requests) for offline matching and signup and recovery work in review. The workflows below describe the product across releases.

## v1 — Private tracker on Compose

Apply the [zero-spend policy](FREE_ONLY.md). Use a free hosted model with enforced no-overage limits or a local model. Keep deterministic keyword fallback separate from AI results.

Initially one allowlisted owner signs in with email/password or Google OAuth, tracks applications and compares a selected CV version with a pasted job description.

- Enroll the owner through a controlled setup. An email allowlist alone cannot prove ownership. Require a verified Google identity or the provisioned password account. Deny unlisted identities during the private release. The signed-in user can link a matching verified Google-hosted address from Settings. Store Google’s stable subject ID and use it for subsequent sign-in.
- Show a searchable board and list with Wishlist, Applied, Screening, Interview, Offer, Rejected and Withdrawn. Record each change in the timeline. Start with company, role, link, source, location, posting text, notes and dates.
- Upload and version text-based English and Arabic PDFs, inspect extracted text, attach a specific version and request a match. Show strengths, missing skills, keywords and evidence. Keep previous results tied to their original inputs.
- Ask before sending minimized text to a hosted model. Display pending, failed and completed states. A declined request, exhausted budget or unavailable provider leaves the board usable.
- The first real coach integration runs locally. Start it from AI Coach or from an application with **Compare CV**. Use the selected interface language for new explanations and preserve evidence in its source language. If offline inference is unavailable, let the owner choose a labeled keyword comparison.
- Support JSON export, CSV tables, original file download and deletion across PostgreSQL and storage. Use synthetic data through the restore and privacy checks.

DOCX and OCR are outside v1. For scanned or unreadable files, explain how to upload a text-based PDF.

## Future public beta

The owner approved public signup for Qaddem in a later release. Each account has its own identity, applications, CVs, discovery preferences, jobs and usage limits. Keep the current singleton enrollment until the public beta migration explicitly removes it. Add verified signup, password recovery and account linking, per-account authorization and negative cross-account tests for every private resource, quotas and abuse controls, privacy notice and data deletion. Use a shared or edge rate limit suitable for public traffic and verify HTTPS and the zero-spend budget before opening registration. Existing owner and application IDs must survive the migration.

### PB1 signup and linking

- Email signup confirms the password at signup only, then verifies the mailbox with a one-time code. Qaddem creates the account after verification. New passwords require at least 12 characters, one uppercase letter and one special character. Password accounts can reset their password by code, which revokes their existing sessions.
- **Continue with Google** signs in a known Google identity by its stable subject. For first-time Google access, accept Gmail or a verified Google Workspace identity. The Google callback creates a new account or links an existing password account with the same email, then signs the user in. Email and password is available for addresses hosted elsewhere.
- A signed-in password user can also link a matching Google-hosted email from Settings. The same session must complete the callback. The link is unique per account and Google identity. Either sign-in method works afterward.
- The migration keeps the original owner and a unique marker for the provision command. Local rehearsal uses a loopback-only enrollment switch and Mailpit. Complete PB2–PB4 before opening registration on a public host.

## Product workflow across releases

1. Paste posting text into a Wishlist draft. Save immediately, then review extracted fields before merging them. Keep manual edits when a late result arrives.
2. Upload a PDF of up to 5 MiB through a short-lived signed URL to private storage. The local adapter stores objects on a core-only volume; local text extraction in 1.10 handles English and Arabic text-based PDFs and identifies image-only or unreadable PDFs. Confirm ownership, object size and type before processing. Attach an exact CV version to the application so later edits preserve history.
3. Compare that version with the posting. Show strengths, gaps, keywords and supporting CV excerpts. Offer editable cover letters and follow-up drafts. The user decides what to send.
4. Schedule follow-ups after a configurable interval and interview reminders a day ahead. Check due reminders every 15 minutes. Cancel obsolete reminders on stage changes.
5. Review applications per week, stage funnel, response rate, time in stage and results by source. Show a prior application date for a repeat company or role. Suggest closing stale records and wait for confirmation.

## Discovery

Discovery is a module in core. PostgreSQL-backed jobs handle ingestion and scoring. An opening belongs to the Discovered inbox until the user chooses to track it.

| Adapter | Input and boundary |
| --- | --- |
| Manual and forwarded alerts | Start with pasted text and a dedicated IMAP mailbox for forwarded LinkedIn, Wuzzuf and other saved-search alerts. Associate each inbox with a verified owner. Parse individual items from plain text or HTML without loading remote content. |
| Phone | Accept a title, URL and text through the PWA share target. Ask for missing details when only a link is shared. |
| Company watchlist | Poll explicitly permitted Greenhouse, Lever, RSS or API feeds. Use approved hosts, timeouts, conditional requests, rate limits and independent checkpoints. |
| Telegram | Accept posts forwarded to a paired bot by the user. Support unlinking. |
| Browser extension | Submit only the selected posting and URL on a user click. No background browsing. |

Do not scrape LinkedIn, Wuzzuf or other boards, automate logged-in sessions or assume an API is available. A shared link is a reference. Never fetch arbitrary URLs from messages. Keep Gmail access optional and separate from the dedicated mailbox.

### From alert to application

1. **Normalize.** Each adapter returns source, external ID if available, canonical URL, title, company, location, work mode, posting date and text. Treat email and posting content as untrusted. Split multi-job alerts with deterministic parsing first. For ambiguous text, offer review or bounded extraction by ai-coach.
2. **Deduplicate per user.** Match stable IDs or canonical URLs, then compare normalized company, title and location with posting details. Preserve source references. Flag uncertain matches for review to avoid merging distinct openings. Keep dismissals across replays.
3. **Filter.** Apply target titles, keywords, exclusions, location and remote preferences before scoring. Record the filter reason. Missing details can be reviewed manually.
4. **Score.** Queue a scoring job for survivors. The coach compares the selected CV version and search profile with the posting. Store the result with 0–100 relevance, reasons, matched and missing skills and salary, location or seniority concerns. Keep unscored jobs accessible during failures.
5. **Notify.** Above or at the user's threshold, send one immediate email subject to quiet hours. Include remaining eligible jobs in a daily digest at the preferred local time. Track delivery separately from inbox status. Add push and Telegram only by opt-in.
6. **Triage.** Dismiss hides the item. Save to Wishlist creates or returns one core application per user and discovery ID. Update the discovery entry and application in one transaction. Apply now opens the original posting and offers to track it. Only user confirmation marks it Applied. Never submit an application automatically.

For example, two forwarded emails link to the same employer requisition. Keep both source labels, score once and link repeated saves to the same application. A different requisition at that employer can trigger a prior-application warning without being discarded.

### Insights and later features

Count missing skills across distinct discovered jobs against a selected CV version. Show the number of jobs analyzed and link each count to examples. Compare weekly goals with first-time applications and summarize stage movement. Track referral contacts and reminders, and compare offers side by side. See the [optional backlog](ROADMAP.md#optional-product-backlog-after-phase-7) for additional channels and coaching.

## Service contracts

The pnpm workspace contains Next.js web, NestJS core and shared TypeScript contracts. Shared HTTP schemas use feature-specific Zod modules and inferred PascalCase input/output types exported through the root barrel. NestJS class-validator DTOs implement request input types and a global ValidationPipe validates incoming bodies, rejects unknown properties and transforms DTOs. Database dates are serialized as ISO strings in typed responses. Browser server state uses TanStack Query v5 over native fetch. Use queries for reads, mutations for writes and invalidate affected query keys after successful changes. Clear private caches at sign-out and when the session expires. Keep local UI state in React. Core contains modules with the following HTTP paths and responsibilities.

| Module | Interface |
| --- | --- |
| Identity | /api/auth for login, account linking, sessions and deletion |
| Applications | /api/applications for board, posting revisions and timeline |
| Documents | /api/documents for private uploads and version history |
| AI coach | /api/ai-coach for match requests and results, with prompts and usage in later tasks |
| Discovery | /api/discovery for profiles, intake, inbox and triage |
| Notifications | /api/notifications for delivery preferences and reminders |
| Jobs | Internal durable processing and retry state |

### Authentication and PostgreSQL

Provision one owner locally. Use a global deny-by-default session guard, password hashes, opaque session cookies with stored token hashes, expiry and logout revocation. Validate the request origin on mutations. Derive user identity from the session. Google OAuth joins the same owner in 1.5. All resource operations check ownership.

Use one PostgreSQL database, a restricted runtime role and separate migration role. Save application data and corresponding durable job records transactionally. Process document extraction, AI matching and discovery asynchronously. Claim jobs atomically, bound retries, recover abandoned claims and deduplicate results. Check owner deletion and consent before processing. Preserve result references and reject stale updates. Keep internal processing and metrics private.

## Coach and data boundaries

- Queue match_analysis in v1 and score_job in v1.1. Add extract_posting, cover_letter and followup_email in v1.3. Core handles PDF text extraction locally. Poll job status initially. Reserve server-sent events for interactive interview practice.
- The AI coach module owns model-provider access. Use a fake client by default locally and always in CI. Before live calls, select a provider, disclose what leaves the system, minimize personal identifiers and set per-user usage limits.
- Version prompts, delimit external content as data, validate structured results and reject unsupported claims. Test with 15–20 synthetic cases including Arabic, right-to-left text and misleading instructions.
- Scope caches by owner, CV version, posting hash, profile revision, task, model, prompt version and request options. Apply timeouts, bounded retries and a circuit breaker.
- Never log raw mail, CVs, prompts, signed URLs or tokens. Minimize retention of source messages. Remove objects, derived results, caches and source connections on deletion. Document backup expiry and prevent restored data from undoing deletions.

## Operations

Use JSON logs with request IDs, private metrics, liveness and readiness probes and traces across queue boundaries. Proposed monthly objectives are 99.5% API availability, p95 API latency below 500 ms, 95% of AI jobs completed within 60 seconds and no failed jobs awaiting review for more than 24 hours. Measure before committing to targets.

Open decisions include the live model and email providers, search preferences, retention periods, and any public hosting domain. Use Mailpit for local delivery. Google OAuth and a consented real-model smoke test are required for v1. Never run live calls in PR checks.
