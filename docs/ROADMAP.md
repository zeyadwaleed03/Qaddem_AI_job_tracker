# Roadmap for hosting Qaddem (قدّم)

The [product design](qaddem.md) defines what to build. The [architecture](architecture.md) shows where it runs. The current EC2 site stays available as a separate learning track. Build locally, release v1 and v1.1 on Compose, then rehearse on local k3s. The [zero-spend policy](FREE_ONLY.md) applies to every task, including CI and labs. EC2 requires verified Free Tier coverage. EKS remains a design exercise. See the [sprints and milestones](RELEASES.md).

**Next implementation task — 1.13.** Evaluate the verified offline coach with a broader synthetic set and demonstrate recovery after interrupted processing. The owner confirmed live Google sign-in. The full M1 and M2 reviews remain open. The v1 target is Sprint 8.

Use the task IDs in PRs. Check a task off with a test, CI run or sanitized drill result. Tasks are ordered within each phase unless marked optional or independent. Local work can proceed while cloud decisions are pending. No checkbox authorizes a deployment.

## Plan versus actual

Compare the current implementation with the [sprint plan and milestone gates](RELEASES.md), [product requirements](qaddem.md), [architecture decision](adr/0002-qaddem.md) and [cost policy](FREE_ONLY.md). Preserve the original acceptance criteria in the checklist below. Update this review after each task and before closing a sprint or release.

### Qaddem pull request status

| Task and milestone | Planned outcome | Reported implementation and evidence | Next action |
| --- | --- | --- | --- |
| 1.11–1.12 · Sprints 5–6 · M3 | Queue a simulated match, then test bounded real inference against exact CV and posting revisions. | The branch includes the simulated coach, Applications card and dialog refinements, and opt-in offline CPU matching from Applications or AI Coach. New results save the chosen explanation language and preserve original evidence excerpts. An explicit keyword comparison is available. The PR records persistence, worker, browser, Compose smoke and real-model checks alongside before-and-after screenshots. [PR #12](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/pull/12) | Review the branch and keep 1.11 and 1.12 open on `main` until merge. Task 1.13 covers broader evaluation and interrupted-processing recovery for M3. |
| PB1 · Public beta, unscheduled | Preserve the existing owner, add verified signup and password recovery, and link Google securely. | PR #11 merged the opt-in loopback rehearsal with Mailpit into `main`. It adds one-time email codes, Google signup and account linking. The PR records upgrade and rollback rehearsal, synthetic account and provider checks, Compose smoke tests, and browser evidence for signup. [PR #11](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/pull/11) | Public enrollment remains gated on PB2–PB4, a live public OAuth rehearsal, verified zero-spend mail delivery and deployment authorization. |

For branch-specific instructions, see the [offline coach setup](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/blob/7c22b12a8f8a6769eb13db5600418808f17c505c/app/qaddem/README.md#offline-ai-coach-task-112) and the [PB1 local rehearsal](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/blob/e74d460ab611f13390ded2a2bee0722a09e0a2a4/app/qaddem/README.md#local-public-beta-rehearsal-pb1).

### Merged frontend follow-ups

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| FE-05–FE-06 · Sprint 3 · M2 | Refine Google sign-in and add a bilingual product footer. | `main` includes the in-app Google mark and a footer with product, contact and social sections. Health probes are absent from the footer. Frontend tests and type checks are recorded in the merged PRs. [PR #9](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/pull/9), [PR #10](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/pull/10) | Contact and social details are placeholders. The full milestone demo remains open. |
| 1.8 follow-up · Sprint 4 · M2 | Improve the PDF picker and allow deletion of individual CV versions. | `main` includes a localized picker, a version deletion confirmation, an owner-scoped delete endpoint and its runtime grants. Deletion removes the stored PDF and clears the corresponding application attachment. Task 1.12 preserves surviving revision numbers and avoids reusing a deleted number. The merged PR records web tests and web/core type checks. [PR #10](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/pull/10) | Dedicated deletion regression coverage and browser RTL verification are still open. |

### Documentation and PR review workflow

The README and guides now describe the merged site through Sprints 3–6 and link the M3 and PB1 PRs. The PR template and contribution guide require paired visual evidence for frontend features and UI fixes. Local Markdown links and anchors, pre-commit, both VM isolation tests, all 16 Compose smoke tests and the isolated persistence suite passed. PR #12 preserves both the PB1 rehearsal and offline coach instructions. The remaining milestone gates stay open.

### Sprint 1 — Verified locally

Local verification on 2026-12-18 covered the working tree and a clean checkout of the workspace snapshot. Hosted CI remains unverified.

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| 1.1 | Keep tracker files separate from the VM | The original build exclusion passed before the owner requested removal of the tutorial source. The [replacement tests](../vm-track/tests/test_isolation.py) verify Ansible copy inputs and published-image use. | Met locally. VM redeployment depends on the existing registry image. |
| 1.2 | Start Next.js and NestJS with pnpm, shared types, health checks and loopback-only access | The [workspace](../app/qaddem/README.md) built and type-checked. Both containers were healthy. Only web published 127.0.0.1:3000. All five [smoke tests](../app/qaddem/checks/smoke.mjs) passed, including the request through web to core. | Met locally. The page demonstrates connectivity only. |
| 1.3 | Persist a synthetic Wishlist entry across a restart | The [Prisma test](../app/qaddem/checks/persistence.mjs) created a Wishlist entry, checked denied DDL, stopped PostgreSQL and retrieved the same entry after recreating containers on the retained volume. | Met locally. Keep fixture access outside the API. |
| 1.2–1.3 health regression (2026-12-21) | Probe PostgreSQL readiness with peer authentication and preserve persistence | The former probe requested `postgres` as Linux root, generating peer authentication failures. The corrected probe queries PostgreSQL as `qaddem_core`. All three local services became healthy after recreating the database container with its existing volume. The database logged zero peer failures, all eight smoke tests passed and the isolated persistence/authentication suite passed with a new check for peer failures after startup and recreation. | Regression fixed locally. Continue with Task 1.6 and the pending M1 demo. |
| Sprint review | Reproduce the demo from a clean checkout | A clean workspace snapshot with no installed dependencies or generated client passed fresh migrations, outage and persistence checks. A clean checkout of that snapshot passed full Compose startup and five smoke tests. | Local demo passed. The hosted workflow will rerun both suites on a PR. |

**Product name.** The owner selected Qaddem (قدّم). The [workspace](../app/qaddem/README.md), package scope `@qaddem` and Compose project `qaddem-dev` use this name. The [page test](../app/qaddem/checks/smoke.mjs) checks the English heading and Arabic label. Sprint scope is unchanged.

**Architecture and cost.** Web and core run as separate processes using the same local Dockerfile. The core port stays private. No external model, cloud deployment or paid service was needed for these checks. The owner-approved change to 1.1 replaces the original VM image build with a published-image dependency.

**Release boundary.** M1 remains open through Sprint 2. It requires reproducible migrations, both sign-in paths and negative authorization tests. The board, documents and AI matching belong to later sprints. A successful health probe does not demonstrate those features.

### Sprint 2 — Password access verified locally

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| Architecture | One modular backend and database | Core imports identity, applications, documents, AI coach, discovery, notifications and jobs modules. Web presents authenticated feature previews. Placeholder endpoints return planned status. | Owner-approved revision. Implement real features in later tasks. |
| 1.4 | One provisioned owner, password hashing, rate limiting, session expiry, logout and no public signup | The [database integration suite](../app/qaddem/checks/persistence.mjs) provisions a synthetic owner and runs [auth checks](../app/qaddem/checks/auth.cjs) through the web proxy. Anonymous routes, second owner, wrong password, cross-origin writes, expired and revoked sessions, and excess attempts are rejected. Seven smoke tests passed. | Met locally. Real owner enrollment is a manual setup step. Local rate limiting resets at process restart. |
| Frontend server state | Use TanStack Query for client-side reads and writes | Session and preview queries, login/logout mutations and private cache clearing implemented. Three [client tests](../app/qaddem/apps/web/app/api.test.mjs), seven smoke tests, the database/authentication suite and container builds passed. | Met locally. Browser-driven UI test remains pending. |
| 1.4–1.5 authentication diagnostics (2026-12-21) | Explain rejected origins, invalid credentials, session failures and rate limits while preserving private access | API exceptions now provide actionable messages and the shared web client displays structured errors with safe fallbacks. Removed a login debug log containing the owner record. Five client tests, workspace type checks, the Docker build, the persistence/authentication suite (including message assertions and fake Google checks), and eight smoke tests on an isolated Compose stack at port 31000 passed. The direct host Next.js build exited with status 1 without a diagnostic; the container build compiled successfully. | Met for the Compose workflow. Owner browser verification and live Google sign-in remain pending for M1. |
| 1.4–1.5 local origin (2026-12-21) | Allow password and Google sign-in at the owner-requested local address `http://localhost:3000` while retaining exact origin validation | Updated the backend default, documented callback address and test clients. The isolated persistence suite verified the default origin, successful login from localhost, denial of the numeric loopback origin and fake Google callback exchange. Five client tests, type checks, the Docker build and eight smoke tests using localhost on isolated port 31000 passed. The existing web health endpoint also responded at localhost:3000. | Met locally. Rebuild the development stack and update any registered Google callback before live browser verification. |
| 1.5 | Google OAuth and authenticated linking | The [Google test](../app/qaddem/checks/google.cjs) passed using a fake provider and real PostgreSQL sessions. Verified linking, sign-in, state validation, replay, wrong subject, unlisted account, expired state, provider failure, verified-email/nonce handling and logout. On 2026-12-20, fixed a concurrent logout regression by keeping the original session during linking and validating the link in a serializable transaction. The persistence suite passed with a callback paused after the session read, followed by logout. It also verified that revoked sessions cannot link and that no replacement session is created. The workspace build, three client tests and eight smoke tests passed in isolated Compose projects (smoke port 31000). | Implemented and verified locally. Live Google OAuth credentials and browser demo pending. |
| M1 | Both real sign-in paths and private access | Password and mocked Google journeys passed. On 2026-12-22 the owner confirmed that live Google sign-in works after linking the account. | Full milestone review and hosted CI remain open. |
| 1.4–1.5 / FE-05–FE-06 route and OAuth setup | Provide distinct login and workspace URLs with session checks, a settings page for Google linking, and ignored local credential configuration | Added Next.js route pages and a shared private layout, preserved session and preview cache invalidation, and made unavailable Google controls visible with guidance. Added an empty `.env.example` and explicit core-only Compose interpolation. Workspace type checks, client/style tests, Docker build and the isolated persistence/authentication suite passed. All 11 smoke tests passed on an isolated stack at port 31000, including route availability and core-only synthetic environment-file injection. Repeated local type checks and client tests after the concurrent localization edits also passed. | Live Google sign-in, browser navigation verification and the complete responsive FE-05/FE-06 reviews remain open. Feature implementations 1.6 onward remain scheduled. |

### Sprint 3 — Frontend foundation (M2)

The owner approved Ink & Olive, Tailwind CSS, English and Arabic at v1, a
list-first editorial workspace and quick capture. The frontend tasks extend
the Sprint 3 baseline; re-estimate before closing M2.

- [x] FE-01 Configure Tailwind CSS and semantic light/dark, spacing, typography and radius tokens; compile CSS, type-check and smoke-test.
- [x] FE-02 Set up English, Arabic, RTL and local fonts.
- [x] FE-03 Implement light, dark and system theme preferences.
- [x] FE-04 Build reusable accessible UI components using shadcn/ui, Tailwind and Radix.
- [x] FE-05 Build the responsive navigation and workspace shell.
- [x] FE-06 Restyle existing authentication.
- [x] FE-07 Add skippable onboarding.

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| FE-01 (2026-12-21) | Compile Tailwind with Ink & Olive and Dark Olive semantic tokens; preserve the preview and authentication boundaries | Tailwind CSS 4 and PostCSS installed with a frozen pnpm lockfile. The first production smoke test exposed uncompiled CSS because the Docker context excluded the PostCSS config; corrected the allowlist and rebuilt successfully. Six client tests, workspace type checks, production image build, all eleven smoke tests on a separate Compose project at port 31000, and both VM isolation tests passed. | Met locally. Fonts and localization (FE-02), theme preference behavior (FE-03), browser visual verification and M2 remain open. |
| FE-02 (2026-12-21) | English and Arabic catalogs, persistent language switch, RTL and licensed local typography | Added next-intl, four OFL font families, server-rendered document language/direction, browser-scoped locale cookie and translated current UI and error feedback. Eight client tests, workspace type checks, production Docker build and all twelve smoke tests passed on a separate Compose project at port 31000. Headless Chrome verified switching both ways, input preservation, RTL, reload persistence, Arabic font and translated synthetic login failure. | Met locally. FE-03 theme preferences and future feature translations remain open; locale is browser-scoped until account preference synchronization is implemented. |
| FE-03 (2026-12-22) | Light, Dark Olive and System theme preferences with accessible controls and persistent selection | Added shared theme provider, validated browser cookie, server-rendered preference, localized header and Settings selectors and live CSS system theme. Adjusted the light input border for contrast. Ten frontend tests, workspace type checks, production Docker build, thirteen smoke tests on isolated port 31003, both VM isolation checks and headless Chrome tests passed. Browser checks covered explicit overrides, live OS changes, reload, RTL, synchronized selectors and sign-out persistence. | Met locally. Preference remains browser-scoped. Account synchronization, full accessibility review and M2 remain open. Next frontend task FE-04. |

| FE-03 (2026-12-22) | Light, dark and system theme preference, persistent on the browser | Theme cookies normalize invalid values, render before hydration and control semantic CSS palettes. Nine frontend tests, production build, 13 smoke tests and [Chrome theme checks](../app/qaddem/checks/theme-browser.mjs) passed. The production smoke assertion was corrected to accept Lightning CSS lowering of light-dark(). | Met locally. Account-level preference sync remains a future enhancement. |
| FE-04 (2026-12-22) | Reusable accessible UI foundation using owner-approved shadcn/ui | Installed 17 adapted New York v4 registry modules, Radix direction support, Lucide, shared class merging and Ink & Olive token aliases. Existing authentication, alerts, header and theme controls consume shared components. Eleven frontend tests, workspace type checks, production Docker build, fourteen isolated smoke tests (port 31004), Chrome keyboard/login/theme/logout and both VM isolation checks passed. | Met locally for the foundation. Complex overlays, tabs and menus require feature-level interaction tests when integrated; toast and feature-specific empty states will be added as needed. Next FE-05 and 1.7. |
| FE-05 (2026-12-22) | Responsive sticky top navigation, refined shared buttons and applications-first home | Added localized desktop links, mobile Radix menu, account menu, active bronze styling, compact theme toggle and a two-mode appearance selector. System is automatic until explicitly overridden. Production Docker build, workspace type checks, 14 frontend tests, 14 isolated smoke tests at port 31015 and Chrome desktop/mobile checks passed. The browser verified sticky scrolling, keyboard menu, 320px EN/AR fit and live theme behavior. | Met locally. The extended application/document browser journey navigated successfully but timed out waiting for CV Version 2; investigate separately under document work. |
| FE-06 (2026-12-22) | Refine private authentication experience | Added warm bronze sign-in introduction, accessible labeled fields, password visibility control, consistent primary/secondary actions and localized errors. Headless Chrome verified visibility, preserved input and localized failed-login feedback, successful synthetic sign-in to Applications and theme/locale behavior. The same production build, 14 frontend tests and 14 smoke tests passed. | Met locally for frontend scope. Live Google sign-in and M1 remain open. Next FE-07. |
| FE-05–FE-06 visual refinement (2026-12-22) | Owner feedback: cohesive login surface, olive Arabic wordmark, restrained bronze and meaningful icons | Restored olive wordmark and neutral login surface, added official local Google brand mark, Lucide navigation/form/list/document icons, and warm bronze empty states. Workspace type checks, 15 frontend tests, 15 smoke tests, VM isolation checks and Chrome synthetic sign-in, sticky navigation, 320px RTL, logo loading and appearance checks passed. Reviewed rendered screenshots in both themes. | Met locally. Production compilation used a previously built local image with an identical pnpm lockfile after a fresh registry download timed out. Live Google OAuth stays open. |
| FE-07 (2026-12-22) | Optional first-sign-in setup with language, CV and first application guidance; remember skip/completion and reopen from Settings | Non-blocking bilingual in-workspace guide links to the existing Documents and Applications workflows. Owner-scoped status and idempotent completion endpoint persist one boolean with column-level runtime UPDATE permission; private query cache clears at sign-out. Production build, workspace type checks, 15 frontend tests, 16 isolated smoke tests, full persistence/authentication/job suite and 320px RTL Chrome setup/completion/reopen tests passed. Reviewed desktop/mobile screenshots. | Met locally. Used an identical-lockfile cached dependency image for the isolated checks; active step is browser-session UI state and only completion persists per account. Existing development stack requires rebuild and migration before the new guide is available. |
| 1.6 (2026-12-22) | Owner-scoped CRUD, posting revisions, notes, stage history, invalid moves and cross-user rejection | Prisma migration, REST controller and transactional service verified in the [isolated authentication/application suite](../app/qaddem/checks/auth.cjs). Create, edit, read, list and delete passed. Invalid inputs and moves were rejected. Foreign record read, edit, note and delete returned 404. Concurrent posting edits produced sequential revisions, and dependent rows were removed on application deletion. Existing persistence and fake OAuth tests passed. | Met locally. Browser board/list integration and timeline remain 1.7. Hosted CI and live Google M1 remain open. |

| 1.7 | Connect list, board, search, stage moves, notes and timeline | TanStack Query UI and typed HTTP contracts passed the isolated authentication/application suite, 13 frontend tests, 14 smoke tests and browser demo. Browser created a synthetic record, moved it to Applied, added a note, reloaded the timeline, searched and deleted the record. | Met locally. FE-05 responsive workspace shell remains a distinct task. |
| 1.7 UI refinement (2026-12-26) | Move details to a modal, keep creation on the page, separate card deletion and stage confirmation, compact cards, inline shared-contract validation, pending labels, localized toasts and blocked clearing of saved posting text | Applications now open details in a focus-restoring dialog and never auto-open them on creation. Cards expose a whole-card open target plus a separate delete button and confirmation dialog; stage moves confirm before mutation. Shared contract validation reports inline localized errors with `aria-invalid`/`aria-describedby`, and a cleared saved posting text keeps Save disabled until non-empty even when other fields changed; clearing never sends or deletes a revision. Pending labels/spinners cover create, save, note, CV, stage and delete mutations, and save failures show both a toast and an inline alert. The workspace type checks, 21 frontend tests (including form/posting-clear/update-diff cases), isolated 16-test smoke suite, [applications browser check](../app/qaddem/checks/applications-browser.mjs) (validation, no auto-open, card opening, modal focus return via Escape, no nested delete, posting-clear block, blocked-request save toast and inline error, board confirmation, notes, reload, search and card deletion), [AI coach browser check](../app/qaddem/checks/ai-coach-browser.mjs), full persistence/authentication/job suite and VM isolation passed locally. | Met locally for the detailed UI scope with no API, schema, credential or cost changes. The remaining audited applications-page points and broader hosted/M1–M3 reviews stay open. |
| 1.7 UI follow-up (2026-12-26) | Fix modal scrollbar/border overlap, remove the required-field hint and duplicated modal heading, place a CV-style delete button beside each stage selector, refine card typography and capitalize company/role display | The shared dialog and confirmation dialog now keep their outer border with `overflow-hidden`, scroll inside an inset styled-scrollbar container, and position the close control clear of the scrollbar. The details modal title is the generic localized heading only; company and role appear once in the form fields, with the required-field hint removed from both locales. Cards use 16px/600 role titles and 14px company lines, capitalize company/role display, and show a destructive icon-and-label delete button beside the stage selector. Web tests/typecheck, isolated smoke suite and the [applications browser check](../app/qaddem/checks/applications-browser.mjs) (updated to assert scroll containment, no required hint, header deduplication, capitalized card/field text, typography and adjacent destructive delete) passed locally. | Met locally with no API, schema, credential or cost changes. Remaining audit points and broader hosted/M1–M3 reviews stay open. |
| Type conventions | Organize shared wire schemas and backend request validation | Shared Zod schemas and inferred types use feature folders and a package barrel. Nest DTO classes implement shared input types. Global ValidationPipe rejects extra fields and malformed bodies. Typed application responses serialize dates, and private query caches clear on sign-out. | Met locally. Feature schemas are split into applications, auth, common and documents folders with feature/root barrels. The 1.8 regression suite and 14 frontend tests passed. |

| 1.8 | Private object storage, signed PDF upload/download, ownership, size/content checks, stable version references and expiry | Core-only local object volume, metadata migration, five-minute owner/operation/version-bound signed URLs, immutable stored versions and CV attachment. Integration tests rejected unauthorized access, invalid sizes/content, modified/expired links and replay, retrieved exact PDF bytes after recreation and preserved the original attachment across a new CV version. 15 smoke tests, 14 frontend tests, production builds and headless Chrome upload/version/attachment and application workflow passed. | Met locally using the private filesystem object adapter. S3-compatible infrastructure remains 6.2; full PDF parsing/text extraction remains 1.10. Live Google and hosted CI remain open. |

### Sprint 4 — Durable processing (M2)

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| 1.9 | PostgreSQL durable jobs, atomic claims, bounded retries, failed-job review, document processing, recovery and replay | A unique job is enqueued atomically with each stored PDF version. Core claims work with PostgreSQL row locks, uses 30-second leases and three automatic attempts, and stores a single integrity-check checksum. The owner-scoped jobs API and localized Documents UI expose status and manual retry. The [persistence suite](../app/qaddem/checks/persistence.mjs) passed, including [concurrent claims, expired lease recovery, stale-result rejection, backoff, failed-job retry and runtime grant checks](../app/qaddem/checks/jobs.cjs), API retry through the web proxy, previous auth/CRUD/document regressions and persistence across container recreation. Workspace type checks, production builds, 15 frontend tests, 15 isolated smoke tests and the browser upload/version/attachment/board demo passed. | Task acceptance met locally with zero external service calls. Full English/Arabic extraction remains 1.10. The Sprint 4 demonstration in the release plan calls for one extraction on duplicate delivery. The local demo proves one integrity result, with the extraction demonstration open until 1.10. Full M2 review and hosted CI remain open. |

### Sprint 5 — CV text and matching (M3)

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| 1.10 (2026-12-23) | Extract English and Arabic text-based PDFs, handle malformed and scanned files, preview exact versions with RTL display | Local Poppler extraction runs with bounded runtime and output in the existing core job. The lease-fenced result stores Unicode text and an explicit extraction status per version. An owner-scoped endpoint and inline bilingual preview present the selected version. The [persistence suite](../app/qaddem/checks/persistence.mjs) passed two distinct bilingual CV revisions, malformed/image-only results, authorization, migration of synthetic legacy jobs, replay fencing, bounded retries and persistence after restart. Workspace type checks, production builds, 16 frontend tests, 16 isolated smoke tests, VM isolation and pre-commit passed. The [browser journey](../app/qaddem/checks/applications-browser.mjs) verified text preview and version switching, 320px EN/AR, tablet dark/light, RTL Arabic lines, scanned/unreadable guidance and the existing application workflow. Reviewed the rendered synthetic preview. | Met locally at zero additional cost. Duplicate delivery produces one extracted result, fulfilling that Sprint 4 demo criterion. OCR and AI matching remain separate scope. Full M2/M3 reviews and hosted CI remain open. Next 1.11. |
| 1.11 (2026-12-23) | Generalize durable jobs for the AI coach module, queue a deterministic fake match against a selected CV version and posting revision, and show status, evidence and gaps in EN/AR | The `Job` table now carries a target kind for document extraction or match analysis. `MatchAnalysis` stores the exact CV version, posting revision, model/prompt metadata, input hash and validated result; its HTTP status derives from the linked lease-fenced job. Owner-scoped `POST/GET /api/ai-coach/matches`, single-match reads and failed-match retry reject anonymous or cross-owner access, invalid bodies, unready/non-text CVs and unknown revisions. A repeated request for the exact CV version and posting revision reuses only a completed saved result without adding rows or jobs. The deterministic local fake coach makes zero network calls. The `/ai-coach` screen replaces the preview with a bilingual, responsive workflow and clears its private TanStack Query caches on sign-out. The [persistence suite](../app/qaddem/checks/persistence.mjs) passed queue acknowledgement, bounded failures, lease fencing, failed-match retry, completed-only reuse, revision/CV history, cascade cleanup, runtime grants and restart persistence; [browser checks](../app/qaddem/checks/ai-coach-browser.mjs) verified a completed match, score/evidence/gap metadata, reuse notice, reload history, EN/AR RTL and 320px layout. Workspace type checks, production builds, 17 frontend tests, 16 isolated smoke tests, VM isolation and pre-commit passed. | Met locally at zero additional cost and without provider credentials. Live hosted inference, opt-in consent, minimized inputs, per-owner limits and a verified hard stop remain 1.12. Full M2/M3 reviews and hosted CI remain open. Next 1.12. |

### Acceptance audit for Tasks 1.1–1.11

| Task | Planned outcome | Observed result and evidence |
| --- | --- | --- |
| 1.1 | Isolate tracker files from VM build and deployment | VM isolation tests passed against the existing published-image deployment. |
| 1.2 | Run the pnpm web, core and contracts workspace locally with health probes and loopback access | Production Compose build, workspace type checks and isolated smoke passed. The web port was loopback-only, core stayed private and health probes responded. |
| 1.3 | Persist a Wishlist entry using restricted PostgreSQL and reproducible migrations | The persistence suite checked role restrictions, denied schema updates, removed and recreated containers, and recovered the original entry. |
| 1.4 | Enroll one password owner, rate-limit sign-in and expire or revoke sessions | Synthetic owner provisioning, second-owner rejection, negative authentication, wrong-origin writes, rate limiting, expiry and logout passed. |
| 1.5 | Verify Google identity and link it to the same owner after reauthentication | The fake-provider suite passed verified claims, unlisted identities, callback failure, replay and concurrent logout. Live sign-in remains prior owner-reported evidence. |
| 1.6 | Keep applications and their notes, posting revisions and stage history owner-scoped | API tests passed CRUD, invalid transitions and payloads, concurrent revision writes, cross-owner rejection and cascade cleanup. |
| 1.7 | Track and search applications in board and list, move cards and reload notes and history | The browser confirmed search, board moves, note creation, timeline reload and deletion. Corrected the assertion to check the stage control's rendered wrapper. Application deletion resets affected match caches. |
| 1.8 | Protect uploads and downloads and preserve exact CV version references | Signed-link and storage tests passed ownership, expiry, upload validation and restart persistence. A migrated revision counter preserves surviving numbers and prevents reuse after deletion. Deletion serializes against new versions and uploads, cleans any blob left by a pending upload and removes version-specific cached text. |
| 1.7 follow-up | Keep the applications list in place while creating a record | New Application and Application Details use the same larger title and close button above the scrolling form. List cards group the role and company on the leading side and retain the visible stage selector and Delete application button. The [browser check](../app/qaddem/checks/applications-browser.mjs) covers both dialog headers, creation validation, and the list controls at desktop and mobile widths. | Browser regression coverage updated. |
| 1.7 stage control follow-up | Make the stage selector easier to read and keep its menu above other cards | The card trigger uses larger text and a larger target. The [browser check](../app/qaddem/checks/applications-browser.mjs) covers an opaque menu over a second card, Escape with focus return, and the Board stage confirmation. | Verified locally. |
| 1.8 and 1.12 regression | Upload a new CV version when an older writer left the revision counter behind | The allocator advances past the highest stored revision while preserving any higher counter. The [isolated persistence suite](../app/qaddem/checks/persistence.mjs) verified concurrent reservations and a PDF upload against a synthetic stale counter. | Verified locally. Existing CV libraries recover on their next upload. |
| 1.9 | Claim, retry and recover durable PostgreSQL jobs | Persistence tests covered duplicate enqueue, concurrent claims, expired leases, stale writes, bounded failures, failed-job retry and retained results after recreation. |
| 1.10 | Preview exact English and Arabic CV revisions and distinguish scanned and malformed PDFs | Persistence tests verified distinct bilingual revisions, foreign and anonymous denial, scanned/unreadable dispositions and one persisted result across replay and restart. The browser confirmed separate version previews, Arabic reading direction and mobile layout. |
| 1.11 | Queue a fake match for an exact CV and posting revision and show status, evidence and gaps | A request now reuses a completed match only for the same owner, revisions and text/model/prompt fingerprint. Historical model results remain accessible. Evidence excerpts match whole source tokens and preserve punctuation. CV and application deletions reset match caches. API and worker tests passed reuse, cache separation, evidence, authorization, retry and cascade checks. The browser verified completed matches, reuse after reload, EN/AR and 320px layouts, and disappearance of cached results after CV deletion even when the history API was unavailable. |

The [persistence suite](../app/qaddem/checks/persistence.mjs) and [smoke suite](../app/qaddem/checks/smoke.mjs) passed with isolated local resources and synthetic data. All 21 frontend tests, 16 smoke checks, VM isolation and pre-commit passed. Theme and onboarding browser checks also passed. The theme assertion now checks the rendered SVG Google mark. Applying the new migration to a scratch schema preserved existing revision numbers and old match records. Revision numbers previously changed by old deletions cannot be recovered from the remaining rows.

The local audit leaves hosted CI, repeat live OAuth and full milestone reviews open. Provider consent, live inference and usage limits remain 1.12. Adversarial evaluation remains 1.13. Full deletion and backup recovery, including reconciliation of any orphaned object after a process interruption during deletion, remain 2.1.

### Sprint 6 — Offline coach (M3)

The owner selected local inference for Task 1.12. The [offline Compose setup](../app/qaddem/README.md#offline-ai-coach-task-112) keeps inference on a private local network. The broader evaluation and interrupted-processing demo remain Task 1.13.

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| 1.12, match identity | Preserve old results and distinguish engine and language when reusing a match | A migration backfills existing history as simulations. The [persistence suite](../app/qaddem/checks/persistence.mjs) checks legacy identity, exact revisions, ownership, duplicate submissions, reuse and separation by language. | Verified locally. |
| 1.12, local inference | Run a bounded local model and verify evidence against the selected CV and posting | The [synthetic CPU benchmark](../app/qaddem/checks/offline-coach-benchmark.cjs) passed English, Arabic and mixed inputs in 4.7–6.7 seconds per comparison. The model selected requirements from the posting. Core checked exact phrases and kept excerpts in their source language. The private Compose service had no published port and used 1.35 GiB when sampled after the benchmark. | Verified on the local test machine. This result does not establish quality across other CVs or hardware. |
| 1.12, usable failure states | Keep Applications available and let the owner choose keyword comparison if offline AI cannot run | The [browser check](../app/qaddem/checks/ai-coach-browser.mjs) verified both entry paths, edit protection, CV preselection, revision history, keyboard navigation, and 320 px, tablet and desktop layouts in English and Arabic in both themes. Real matches in the browser took 8.0 seconds in English and 6.4 seconds in Arabic. The keyword path was verified with the model disabled. | The full interrupted-processing demo remains Task 1.13. |

| 1.12, integration with PB1 | Preserve the coach and the merged public beta identity changes | The integrated checkout retained both migration rehearsals and sign-out cache cleanup. The isolated checks exercised PB1 enrollment and recovery, match history, and the offline failure and keyword paths. All 21 frontend tests and 17 Compose smoke checks passed. | Task 1.13 and the remaining public beta gates stay open. |

### Public beta — PB1 local rehearsal (unscheduled)

| Scope | Planned outcome | Observed result and evidence | Assessment and next action |
| --- | --- | --- | --- |
| PB1 migration | Preserve the existing owner and make verified self-service accounts possible | The [persistence suite](../app/qaddem/checks/persistence.mjs) rehearsed upgrade and rollback with the same synthetic owner ID, password, session and linked Google identity. The runtime can update the password hash while email and the provisioning marker remain outside its update grants. | Met locally. After enrolling additional accounts, pause signup with the switch and preserve the account data. |
| PB1 email signup and recovery | Create the account only after mailbox confirmation. Validate new passwords and support password recovery. | The [PB1 integration checks](../app/qaddem/checks/public-auth.cjs) used Mailpit to verify code delivery, browser binding, expiry, replay, duplicate email handling and revocation of existing sessions on reset. Chrome completed signup and verified the English and Arabic layouts. [Signup](screenshots/pb1/pb1-after-signup.png) · [Verification](screenshots/pb1/pb1-after-verification-ar.png). | Met with a local inbox. Select and verify a live sender and its zero-spend limits during PB3–PB4. |
| PB1 Google signup and linking | Complete first Google signup and matching password-account linking directly on verified Gmail and Workspace callbacks. Keep email verification for password signup. | The [PB1 integration checks](../app/qaddem/checks/public-auth.cjs) used a fake Google provider and Mailpit to verify direct signup and matching links, rejection of externally hosted addresses for first Google access, and that Google flows send no email. Password signup and recovery still used Mailpit. | Met locally. Rehearse the live Google client and email delivery during PB2–PB4 before opening registration. |
| PB1 signup form refinement | Reveal confirmation without interrupting typing, retain guidance while the password is invalid, and offer Google directly on signup. | The [Chrome signup check](../app/qaddem/checks/signup-browser.mjs) verified the Google authorization redirect with synthetic settings, delayed guidance, immediate reveal without a focus change, confirmation retained during edits, and email verification at 360 px in Arabic. Workspace type checks and 16 frontend and 16 Compose smoke tests passed. | Met locally. See the [initial form](screenshots/pb1/pb1-after-signup.png), [password guidance](screenshots/pb1/pb1-signup-password-guidance.png), and [confirmation](screenshots/pb1/pb1-signup-confirm-password.png). |
| PB1 local signup entry | Provide a repeatable beta startup and an account creation link below sign-in. | `make app-beta` enables signup and starts Mailpit. Chrome followed **Don’t have an account? Create account** to the real signup form and completed email verification on the isolated stack. The live local link was also verified, and 16 frontend tests and 16 Compose smoke checks passed. | Met locally. Use the beta target when recreating the local stack for signup. |
| PB1 sign-in and signup layout | Place recovery beneath the password, put the signup prompt at the bottom of sign-in, and keep Google after the signup fields. Rebuild and enable local signup in one command. | `make app-beta` rebuilt and started the local app with registration enabled. Chrome checked end-edge recovery alignment in desktop English and mobile Arabic, the signup prompt below Google, and Google below the form through password guidance, confirmation and email verification. [Sign-in](screenshots/pb1/pb1-after-sign-in.png) · [Signup confirmation](screenshots/pb1/pb1-signup-confirm-password.png). | Met locally. Use `make app-beta` from the intended checkout after switching branches. |
| PB1 auth page copy | Title signup **Create an account** and use matching account prompts on both pages. | Chrome verified the new title, **New to Qaddem? Sign up**, and **Already have an account? Sign in**, then followed both links and completed email signup. All 16 frontend tests and 16 isolated Compose smoke checks passed. | Met locally. [Sign-in](screenshots/pb1/pb1-after-sign-in.png) · [Signup](screenshots/pb1/pb1-after-signup.png). |
| PB1 duplicate signup | Keep users with an existing email on signup and direct them to sign in before starting verification. | Chrome completed signup for a synthetic email, then stayed on the form and showed the [existing-account message](screenshots/pb1/pb1-signup-existing-account.png) when the user submitted the same address in uppercase. The PB1 API checks verified a conflict with no new challenge, cookie, or Mailpit message for both password and Google-only accounts. | Met locally. Include the duplicate signup response in the PB4 abuse-control review. |

## Phase 0 — Repository and VM baseline

- [x] 0.1 Document EC2, remote layout, Terraform state handling and [EKS direction](adr/0001-use-eks-as-target-platform.md). Add Makefile, editor settings and ADR/runbook templates.
- [x] 0.2 Group deployment helpers under vm-track/ and keep SSH restricted to one /32. Keep 8080 out of security group ingress.
- [x] 0.3 Run tests and image builds on PRs. Restrict Docker Hub login and publication to main pushes. Retain latest for VM compatibility alongside the commit SHA.
- [x] 0.4 Add Express endpoint tests, JSON logs, probes, non-root runtime and Compose health dependencies.

**Historical baseline.** Tasks 0.3 and 0.4 describe the original image pipeline at commit `1bc5eb2`. The owner retired that source and its publication job. [CI](../.github/workflows/CI.yml) now tests the tracker and [VM isolation](../vm-track/tests/test_isolation.py). The [VM Compose configuration](../vm-track/compose/docker-compose.yaml) still uses the existing published image.

**Architecture revision (2026-12-19).** The owner approved a modular monolith and one database. Tasks 1.9, 1.11, 2.6 and downstream processing checks were revised to remove mandatory independent workers and RabbitMQ. Feature and release gates remain in place. See [ADR-0002](adr/0002-qaddem.md).

## Phase 1 — Build the v1 workload locally

- [x] 1.1 Keep the tracker out of the VM build and deployment. The original fixture check passed before the source was retired. Run `make test-vm-isolation` for the current published-image deployment.
- [x] 1.2 Scaffold app/qaddem/ with pnpm, Next.js web, NestJS core, TypeScript contracts and a separate local Compose project. Add health checks and loopback-only web access.
- [x] 1.3 Add private persistent PostgreSQL, a restricted core role and Prisma migrations. Test creation and retrieval of a synthetic Wishlist entry after restart.
- [x] 1.4 Provision one allowlisted owner with password hashing, rate limits, session expiry, logout and no public signup.
- [x] 1.5 Add Google OAuth with verified identity and authenticated linking. Test unlisted users, callback failure and session revocation.
- [x] 1.6 Build owner-scoped applications CRUD, posting revisions, notes and stage history. Test invalid moves and cross-user access.
- [x] 1.7 Connect board, search and list views. Verify moving a card, adding a note and reloading the timeline.
- [x] 1.8 Add private object storage and signed PDF upload/download. Validate ownership, size and content. Preserve version links and test expiration.
- [x] 1.9 Add PostgreSQL-backed durable jobs, atomic claims, bounded retries and failed-job review. Run the document processor. Test recovery and replay before matching.
- [x] 1.10 Extract English and Arabic text-based PDFs. Test right-to-left display, malformed and scanned inputs, text preview and version selection.
- [x] 1.11 Implement the AI coach module using the shared database and durable jobs. Queue a fake match and display status, evidence and gaps.
- [x] 1.12 Add an opt-in free hosted client with a hard stop or local inference, minimized inputs, per-owner usage limits, caching, timeout handling and validated results. Test zero calls on refusal or exhausted budget. The offline path was verified locally using the private, single-slot runtime.
- [ ] 1.13 Evaluate synthetic matches, unsupported claims and malicious posting text. Interrupt background processing and verify recovery and board responsiveness.

**Exit** — Demo M3 with a specific CV and posting revision. The board survives a provider outage.

## Phase 2 — Zero-spend Compose releases

### v1.0

- [ ] 2.1 Implement export and deletion. Back up PostgreSQL and objects, restore into isolation and replay pending work without reviving deleted records.
- [ ] 2.2 Measure resources locally. Check free eligibility before considering EC2. For eligible deployments review AWS account, region, budget, tags, OIDC, isolated Terraform state, network, storage, hostname and teardown. Review a plan showing no original VM changes.
- [ ] 2.3 Prepare local Compose deployment files, HTTPS proxy and renewal. For eligible EC2 only, prepare isolated Terraform under terraform/ and tracker-specific Ansible. Use non-root images, image scans, SBOMs and immutable release references. Document rollback.
- [ ] 2.4 Deploy v1 locally. Only with verified Free Tier coverage and explicit authorization, deploy to a dedicated tracker VM. Restrict SSH to one /32 and expose only HTTP for redirect/challenge and HTTPS publicly. Verify private services and Google callback.
- [ ] 2.5 Run the M4 journey with synthetic data, consented zero-cost inference and a usage cap. Rehearse rollback, verify backups and record release evidence.

### v1.1

- [ ] 2.6 Implement the discovery module in core. Implement profiles, manual intake, normalization, per-owner deduplication and cheap filters.
- [ ] 2.7 Add a dedicated mailbox adapter with synthetic multi-posting, malformed and repeated messages. Test independent checkpoints and outage recovery.
- [ ] 2.8 Queue consented scoring with the AI coach module. Test that filtered jobs incur no calls and unscored jobs remain visible.
- [ ] 2.9 Implement Discovered, Save to Wishlist, Apply now, Dismiss, duplicate warnings, threshold email, quiet hours and daily digest. Test notifications in Mailpit.
- [ ] 2.10 Extend export, deletion and restore to discovery. Rehearse M5 and, release on the same free Compose target.

**Exit** — Both releases pass their [milestone checks](RELEASES.md) on Compose. Keep the original EC2 site independent.

## Phase 3 — k3s parity

- [ ] 3.1 Add tracker Kustomize base and lab overlay under k8s/. Deploy web and core with resource limits, probes and private services. Run background jobs inside the core workload.
- [ ] 3.2 Restore synthetic PostgreSQL and private objects into persistent lab storage. Verify role isolation, job replay and processor recovery.
- [ ] 3.3 Move schedules to CronJobs. Rehearse login, matching, email replay and triage with test integrations. Record rollback to Compose.

**Exit** — Demonstrate M6 without switching live traffic.

## Phase 4 — Gateway, mobile and product follow-ups

- [ ] 4.1 Reproduce HTTPS routing and renewal through Gateway API. Test private endpoints and OAuth callback configuration before any public cutover.
- [ ] 4.2 Add an installable PWA, phone share target and opt-in push. Test URL-only shares and revoked permissions.
- [ ] 4.3 For v1.2 add interview and follow-up reminders, ICS, funnel and source dashboard, stale suggestions and weekly goals. Test time zones and duplicate dispatch.
- [ ] 4.4 For v1.3 add posting extraction, grounded cover letters, follow-up drafts and skills-gap trends. Test unsupported facts and duplicate postings.

**Exit** — Verify routing and each scheduled release independently. Mobile features can ship separately.

## Phase 5 — Delivery and supply chain

- [ ] 5.1 Build affected applications and dependents of shared libraries. Run unit, OpenAPI, job contract, adapter fixture, PostgreSQL and durable-job integration tests.
- [ ] 5.2 Extend scanning and SBOMs to every image. Sign trusted builds, publish by SHA and promote by digest. Keep PR tests offline from real providers and free of publishing secrets.
- [ ] 5.3 Add deployment smoke tests and a rollback rehearsal with a previous digest.

**Exit** — A breaking API or job contract change fails CI. A trusted build can be traced to a commit and restored without rebuilding.

## Phase 6 — EKS design and local migration rehearsal

- [ ] 6.1 Diagram a multi-AZ EKS target with private workers, ECR, workload identities and isolated state. Identify billable dependencies without provisioning.
- [ ] 6.2 Render an EKS overlay offline. Rehearse on local k3s with private S3-compatible storage, verify object permissions and restore synthetic data before considering migration.
- [ ] 6.3 Add permitted Greenhouse and Lever watchlist adapters with per-host limits, checkpoints and source metrics. Test against fixtures first.

**Exit** — Repeat the k3s parity smoke test on a second local overlay, verify storage isolation and document rollback to the prior environment.

## Phase 7 — GitOps

- [ ] 7.1 Define Argo CD applications per component and environment. Review rendered diffs and protect persistent resources from pruning.
- [ ] 7.2 Promote digests through reviewed Git changes. Rehearse drift repair and a revert.
- [ ] 7.3 Add opt-in RSS/API watchlists, conditional requests and independent schedules. Test one unavailable feed alongside a healthy feed.

**Exit** — Git reproduces a release and its rollback without losing saved jobs.

## Phase 8 — Observability and product feedback

- [ ] 8.1 Propagate trace context across HTTP and background jobs. Correlate redacted logs, queue age, dead letters, retries and latency.
- [ ] 8.2 Dashboard source success, unique jobs per day, alert-to-save rate, scoring tokens and cost. Set alerts and measure the [proposed objectives](qaddem.md#operations).
- [ ] 8.3 Measure accuracy of skills-gap trends and weekly reviews. Test that duplicate jobs and repeated stage moves do not inflate totals.

**Exit** — Trace a synthetic alert through scoring to Save and identify a slow worker without exposing personal data.

## Phase 9 — Security review

- [ ] 9.1 Review upload, mailbox, prompt injection and account deletion threats. Re-test tenant isolation, rate limits and log redaction across all services.
- [ ] 9.2 Exercise secret rotation with a local secrets backend and External Secrets. Enforce default-deny networking and destination controls for provider, mailbox and feed traffic.
- [ ] 9.3 Enforce non-root, resource and signed-image policies with Kyverno. Test rejected manifests and denied egress.

**Exit** — Core enforces consent, provider quotas and approved feed hosts. A deleted account cannot be recreated by queue replay.

## Phase 10 — Resilience and recovery

- [ ] 10.1 Back up PostgreSQL and objects consistently. Restore into isolation, verify CV version links and measure recovery time and data loss.
- [ ] 10.2 Interrupt a scoring job and retry failed work. Verify one stored result, notification and application per intended action.
- [ ] 10.3 Simulate mailbox authentication failure and a broken feed. Verify operator alerts, healthy adapters, continued manual tracking and duplicate-free catch-up.
- [ ] 10.4 Load-test board, capture and queue paths with synthetic data and a fake model. Document bottlenecks and recovery in runbooks.

**Exit** — A second operator can follow the runbooks and reproduce recovery within the recorded targets.

## Phase 11 — Optional AWS design exercises

Use local simulations and paper comparisons only. Keep AWS APIs and paid services disabled.

- [ ] 11.1 Evaluate SES outbound and, with a suitable domain, inbound alerts. Test bounce handling and replay in isolation.
- [ ] 11.2 Optionally compare PostgreSQL jobs with RabbitMQ and SQS/SNS using the same retry tests.
- [ ] 11.3 Compare self-managed PostgreSQL with Amazon RDS for PostgreSQL using the core database. Rehearse data reconciliation and rollback before any switch.

**Exit** — Record cost, reliability and operational trade-offs in an ADR for each experiment pursued. Skipping these experiments does not block the capstone.

## Phase 12 — Operations capstone

- [ ] 12.1 Decide whether to extract notifications from core. If justified, migrate one channel at a time and test against double sends.
- [ ] 12.2 Demonstrate capture, matching, tracking, reminder, deployment, incident response, rollback and restore using synthetic data.
- [ ] 12.3 Publish sanitized evidence in the repository, reconcile architecture and runbooks, and document approved teardown and remaining costs.

**Exit** — A reviewer can reproduce the demo and identify who owns each failure and recovery step.

## Future public beta

The owner approved public signup for anyone with private data per account. Plan the beta after the existing private release and security/recovery work. Task IDs below extend the roadmap without changing existing sprint commitments.

- [x] PB1 Remove the singleton enrollment restriction with a reversible migration preserving the current owner. Add verified registration and password recovery, and secure Google account linking. Test duplicate identities and recovery. [Verified locally](#public-beta--pb1-local-rehearsal-unscheduled).
- [ ] PB2 Add cross-account authorization tests for applications, CVs, job results, inbox, notifications, exports and deletion. Verify private file access and queued job ownership.
- [ ] PB3 Implement public traffic abuse controls, per-account quotas, HTTPS, monitoring, privacy notice and tested deletion/restore. Review free provider and AWS limits for projected usage.
- [ ] PB4 Rehearse public signup with synthetic accounts, verify negative tests and confirm deployment authorization and zero-spend coverage before opening registration.

## Optional product backlog after Phase 7

- [ ] B1 Pair a Telegram account for forwarded posts and opt-in alerts. Test unlinking and repeated messages.
- [ ] B2 Capture user-selected page text and URL through a browser extension. Test permission denial and manual review.
- [ ] B3 Add streaming interview practice and grounded CV bullet suggestions. Test interrupted streams and unsupported claims.
- [ ] B4 Add networking contacts and referral reminders. Compare offers by pay, benefits, commute and work mode with unknown values shown explicitly.
- [ ] B5 Evaluate opt-in Gmail read-only reply detection with confirmed stage changes, and separately evaluate similar-job search using embeddings.
