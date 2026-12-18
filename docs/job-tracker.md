# Job Tracker with AI Coach

The [release plan](RELEASES.md) sets scope and sprint order. The [architecture decision](adr/0002-job-tracker.md) defines service ownership. The [Express site](../app/README.md) remains the current VM workload.

## v1 — Private tracker on Compose

Apply the [zero-spend policy](FREE_ONLY.md). Use a free hosted model with enforced no-overage limits or a local model. Keep deterministic keyword fallback separate from AI results.

One allowlisted owner signs in with email/password or Google OAuth, tracks applications and compares a selected CV version with a pasted job description.

- Enroll the owner through a controlled setup. An email allowlist alone cannot prove ownership. Require a verified Google identity or the provisioned password account. Link the second login method only after reauthentication. Deny unlisted identities on both paths.
- Show a searchable board and list with Wishlist, Applied, Screening, Interview, Offer, Rejected and Withdrawn. Record each change in the timeline. Start with company, role, link, source, location, posting text, notes and dates.
- Upload and version text-based English and Arabic PDFs, inspect extracted text, attach a specific version and request a match. Show strengths, missing skills, keywords and evidence. Keep previous results tied to their original inputs.
- Ask before sending minimized text to a hosted model. Display pending, failed and completed states. A declined request, exhausted budget or unavailable provider leaves the board usable.
- Support JSON export, CSV tables, original file download and deletion across databases and storage. Use synthetic data through the restore and privacy checks.

DOCX and OCR are outside v1. For scanned or unreadable files, explain how to upload a text-based PDF.

## Product workflow across releases

1. Paste posting text into a Wishlist draft. Save immediately, then review extracted fields before merging them. Keep manual edits when a late result arrives.
2. Upload a text-based English or Arabic PDF through a short-lived signed URL to private storage. Confirm ownership, object size and type before processing. Attach an exact CV version to the application so later edits preserve history.
3. Compare that version with the posting. Show strengths, gaps, keywords and supporting CV excerpts. Offer editable cover letters and follow-up drafts. The user decides what to send.
4. Schedule follow-ups after a configurable interval and interview reminders a day ahead. Check due reminders every 15 minutes. Cancel obsolete reminders on stage changes.
5. Review applications per week, stage funnel, response rate, time in stage and results by source. Show a prior application date for a repeat company or role. Suggest closing stale records and wait for confirmation.

## Discovery

Discovery runs as a separate worker after the v1 RabbitMQ delivery tests. Core serves the inbox from a local read model. An opening belongs to the Discovered inbox until the user chooses to track it.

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
4. **Score.** Publish job.discovered for survivors. The coach compares the selected CV version and search profile with the posting. Return job.scored with 0–100 relevance, reasons, matched and missing skills and salary, location or seniority concerns. Keep unscored jobs accessible during failures.
5. **Notify.** Above or at the user's threshold, send one immediate email subject to quiet hours. Include remaining eligible jobs in a daily digest at the preferred local time. Track delivery separately from inbox status. Add push and Telegram only by opt-in.
6. **Triage.** Dismiss hides the item. Save to Wishlist creates or returns one core application per user and discovery ID. Core publishes job.saved with the application ID for discovery to reconcile. Apply now opens the original posting and offers to track it. Only user confirmation marks it Applied. Never submit an application automatically.

For example, two forwarded emails link to the same employer requisition. Keep both source labels, score once and link repeated saves to the same application. A different requisition at that employer can trigger a prior-application warning without being discarded.

### Insights and later features

Count missing skills across distinct discovered jobs against a selected CV version. Show the number of jobs analyzed and link each count to examples. Compare weekly goals with first-time applications and summarize stage movement. Track referral contacts and reminders, and compare offers side by side. See the [optional backlog](ROADMAP.md#optional-product-backlog-after-phase-7) for additional channels and coaching.

## Service contracts

Use a pnpm TypeScript workspace in app/jobtracker/. Plan apps/web for Next.js, apps/core for the NestJS API and document processor, workers/ai-coach and later workers/discovery for NestJS workers, and packages/contracts for shared schemas. Keep a separate Prisma schema and migration directory with each owning service. Share contracts across services and keep database clients private.

The web app uses one core HTTP API. Keep OpenAPI definitions and versioned event schemas in the tracker workspace. Use separate development and deployment Compose configurations.

| Owner | Data and interface |
| --- | --- |
| Core identity module | /api/auth for password and Google login, account linking, sessions, logout and deletion |
| Core applications module | /api/applications for board, timeline, CV links and match requests. Store an immutable posting revision for each match |
| Core documents module | /api/documents for upload authorization and version history. Its background processor validates and extracts text |
| AI worker | Private ai database for job attempts, model and prompt versions, usage, limits and results. Core exposes authorized status and results through /api/matches |
| Discovery worker, v1.1 | Private discovery database for adapter checkpoints, source references, deduplication and scores. Core owns /api/discovery, user preferences, inbox projection and triage |

### PostgreSQL and message delivery

Use one PostgreSQL server with core, ai and later discovery databases. Give each a distinct runtime role, migration credentials and versioned migrations. Revoke default public connection access and grant only required privileges. Use relational constraints within each database. Across services exchange opaque IDs and events. Test migrations from empty and prior versions, denied cross-service access and restores.

1. Commit a CV version and document.uploaded outbox row together. A core processor validates the private object, extracts text and marks the version ready or failed.
2. On consent, core records a pending match and match.requested in one transaction. Include the owner, posting revision and CV version references. The worker uses a service identity and job-scoped internal endpoint to retrieve permitted data.
3. AI checks consent, cache and remaining allowance before inference. It stores the result and queues match.completed or match.failed. Core updates its user-facing projection. Ignore stale results for newer revisions.
4. In v1.1 core sends profile changes and intake requests to discovery. Discovery publishes job.discovered for eligible postings and consumes job.scored or a failure. Send inbox updates to core even when scoring is unavailable. Apply the same consent and budget rules to background scoring.

Each envelope includes eventId, occurredAt, userId, schema version and trace context. Use a transactional outbox, a unique consumed-event record and business keys for idempotency. Acknowledge after durable processing. Bound retries, dead-letter exhausted work and reconcile ambiguous provider timeouts before retrying an inference request. Recheck deletion status before processing delayed work.

Use verified identity for every lookup. Keep worker, database, broker, scheduler and metrics endpoints private. Deleting an account revokes sessions and access immediately. Track cleanup acknowledgments from each service before reporting completion.

## Coach and data boundaries

- Queue match_analysis in v1 and score_job in v1.1. Add extract_posting, cover_letter and followup_email in v1.3. Core handles PDF text extraction locally. Poll job status initially. Reserve server-sent events for interactive interview practice.
- Only ai-coach holds model credentials. Use a fake client by default locally and always in CI. Before live calls, select a provider, disclose what leaves the system, minimize personal identifiers and set per-user usage limits.
- Version prompts, delimit external content as data, validate structured results and reject unsupported claims. Test with 15–20 synthetic cases including Arabic, right-to-left text and misleading instructions.
- Scope caches by owner, CV version, posting hash, profile revision, task, model, prompt version and request options. Apply timeouts, bounded retries and a circuit breaker.
- Never log raw mail, CVs, prompts, signed URLs or tokens. Minimize retention of source messages. Remove objects, derived results, caches and source connections on deletion. Document backup expiry and prevent restored data from undoing deletions.

## Operations

Use JSON logs with request IDs, private metrics, liveness and readiness probes and traces across queue boundaries. Proposed monthly objectives are 99.5% API availability, p95 API latency below 500 ms, 95% of AI jobs completed within 60 seconds and no dead letters older than 24 hours. Measure before committing to targets.

Open decisions include the live model and email providers, search preferences, retention periods, and any public hosting domain. Use Mailpit for local delivery. Google OAuth and a consented real-model smoke test are required for v1. Never run live calls in PR checks.
