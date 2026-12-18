# Roadmap for hosting Job Tracker with AI Coach

The [product design](job-tracker.md) defines what to build. The [architecture](architecture.md) shows where it runs. The current EC2 site stays available as a separate learning track. Build locally, release v1 and v1.1 on Compose, then rehearse on local k3s. The [zero-spend policy](FREE_ONLY.md) applies to every task, including CI and labs. EC2 requires verified Free Plan coverage. EKS remains a design exercise. See the [sprints and milestones](RELEASES.md).

**Next PR — 1.1.** Isolate the build contexts before adding tracker code. Sprint 1 ends with a local persistence demo. The v1 target is Sprint 8.

Use the task IDs in PRs. Check a task off with a test, CI run or sanitized drill result. Tasks are ordered within each phase unless marked optional or independent. Local work can proceed while cloud decisions are pending. No checkbox authorizes a deployment.

## Phase 0 — Repository and VM baseline

- [x] 0.1 Document EC2, remote layout, Terraform state handling and [EKS direction](adr/0001-use-eks-as-target-platform.md). Add Makefile, editor settings and ADR/runbook templates.
- [x] 0.2 Group deployment helpers under vm-track/ and keep SSH restricted to one /32. Keep 8080 out of security group ingress.
- [x] 0.3 Run tests and image builds on PRs. Restrict Docker Hub login and publication to main pushes. Retain latest for VM compatibility alongside the commit SHA.
- [x] 0.4 Add Express endpoint tests, JSON logs, probes, non-root runtime and Compose health dependencies.

**Evidence** — See [CI](../.github/workflows/CI.yml), [tests](../app/test/server.test.js), [image](../app/Dockerfile) and [Compose](../vm-track/compose/docker-compose.yaml). These files establish the baseline. Live infrastructure status requires separate verification.

## Phase 1 — Build the v1 workload locally

- [ ] 1.1 Exclude jobtracker/ from the [VM build context](../app/.dockerignore). Verify the existing npm tests and image with a harmless exclusion fixture.
- [ ] 1.2 Scaffold app/jobtracker/ with pnpm, Next.js web, NestJS core, TypeScript contracts and a separate local Compose project. Add health checks and loopback-only web access.
- [ ] 1.3 Add private persistent PostgreSQL, a restricted core role and Prisma migrations. Test creation and retrieval of a synthetic Wishlist entry after restart.
- [ ] 1.4 Provision one allowlisted owner with password hashing, rate limits, session expiry, logout and no public signup.
- [ ] 1.5 Add Google OAuth with verified identity and authenticated linking. Test unlisted users, callback failure and session revocation.
- [ ] 1.6 Build owner-scoped applications CRUD, posting revisions, notes and stage history. Test invalid moves and cross-user access.
- [ ] 1.7 Connect board, search and list views. Verify moving a card, adding a note and reloading the timeline.
- [ ] 1.8 Add private object storage and signed PDF upload/download. Validate ownership, size and content. Preserve version links and test expiration.
- [ ] 1.9 Add RabbitMQ, transactional outbox, bounded retries and dead letters. Run the core document processor. Test redelivery and replay before adding the AI worker.
- [ ] 1.10 Extract English and Arabic text-based PDFs. Test right-to-left display, malformed and scanned inputs, text preview and version selection.
- [ ] 1.11 Add the NestJS AI worker with its own database, role and Prisma migrations. Queue a fake match and display status, evidence and gaps.
- [ ] 1.12 Add an opt-in free hosted client with a hard stop or local inference, minimized inputs, per-owner usage limits, caching, timeout handling and validated results. Test zero calls on refusal or exhausted budget.
- [ ] 1.13 Evaluate synthetic matches, unsupported claims and malicious posting text. Stop and restart the worker while updating the board.

**Exit** — Demo M3 with a specific CV and posting revision. The board survives a provider outage.

## Phase 2 — Zero-spend Compose releases

### v1.0

- [ ] 2.1 Implement export and deletion. Back up PostgreSQL and objects, restore into isolation and replay pending work without reviving deleted records.
- [ ] 2.2 Measure resources locally. Check free eligibility before considering EC2. For eligible deployments review AWS account, region, budget, tags, OIDC, isolated Terraform state, network, storage, hostname and teardown. Review a plan showing no original VM changes.
- [ ] 2.3 Prepare local Compose deployment files, HTTPS proxy and renewal. For eligible EC2 only, prepare isolated Terraform under terraform/ and tracker-specific Ansible. Use non-root images, image scans, SBOMs and immutable release references. Document rollback.
- [ ] 2.4 Deploy v1 locally. Only with verified Free Plan coverage and explicit authorization, deploy to a dedicated tracker VM. Restrict SSH to one /32 and expose only HTTP for redirect/challenge and HTTPS publicly. Verify private services and Google callback.
- [ ] 2.5 Run the M4 journey with synthetic data, consented zero-cost inference and a usage cap. Rehearse rollback, verify backups and record release evidence.

### v1.1

- [ ] 2.6 Add a separate discovery worker, database, role and migrations. Implement profiles, manual intake, normalization, per-owner deduplication and cheap filters.
- [ ] 2.7 Add a dedicated mailbox adapter with synthetic multi-posting, malformed and repeated messages. Test independent checkpoints and outage recovery.
- [ ] 2.8 Queue consented scoring with the AI worker. Test that filtered jobs incur no calls and unscored jobs remain visible.
- [ ] 2.9 Implement Discovered, Save to Wishlist, Apply now, Dismiss, duplicate warnings, threshold email, quiet hours and daily digest. Test notifications in Mailpit.
- [ ] 2.10 Extend export, deletion and restore to discovery. Rehearse M5 and, release on the same free Compose target.

**Exit** — Both releases pass their [milestone checks](RELEASES.md) on Compose. Keep the original EC2 site independent.

## Phase 3 — k3s parity

- [ ] 3.1 Add tracker Kustomize base and lab overlay under k8s/. Deploy web, core, document processor, AI and discovery with resource limits, probes and private services.
- [ ] 3.2 Restore synthetic PostgreSQL and private objects into persistent lab storage. Verify role isolation, RabbitMQ redelivery and worker recovery.
- [ ] 3.3 Move schedules to CronJobs. Rehearse login, matching, email replay and triage with test integrations. Record rollback to Compose.

**Exit** — Demonstrate M6 without switching live traffic.

## Phase 4 — Gateway, mobile and product follow-ups

- [ ] 4.1 Reproduce HTTPS routing and renewal through Gateway API. Test private endpoints and OAuth callback configuration before any public cutover.
- [ ] 4.2 Add an installable PWA, phone share target and opt-in push. Test URL-only shares and revoked permissions.
- [ ] 4.3 For v1.2 add interview and follow-up reminders, ICS, funnel and source dashboard, stale suggestions and weekly goals. Test time zones and duplicate dispatch.
- [ ] 4.4 For v1.3 add posting extraction, grounded cover letters, follow-up drafts and skills-gap trends. Test unsupported facts and duplicate postings.

**Exit** — Verify routing and each scheduled release independently. Mobile features can ship separately.

## Phase 5 — Delivery and supply chain

- [ ] 5.1 Build affected services and dependents of shared libraries. Run unit, OpenAPI, event compatibility, adapter fixture and PostgreSQL/RabbitMQ integration tests.
- [ ] 5.2 Extend scanning and SBOMs to every image. Sign trusted builds, publish by SHA and promote by digest. Keep PR tests offline from real providers and free of publishing secrets.
- [ ] 5.3 Add deployment smoke tests and a rollback rehearsal with a previous digest.

**Exit** — A breaking event change fails CI. A trusted build can be traced to a commit and restored without rebuilding.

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

- [ ] 8.1 Propagate trace context across HTTP and RabbitMQ. Correlate redacted logs, queue age, dead letters, retries and latency.
- [ ] 8.2 Dashboard source success, unique jobs per day, alert-to-save rate, scoring tokens and cost. Set alerts and measure the [proposed objectives](job-tracker.md#operations).
- [ ] 8.3 Measure accuracy of skills-gap trends and weekly reviews. Test that duplicate jobs and repeated stage moves do not inflate totals.

**Exit** — Trace a synthetic alert through scoring to Save and identify a slow worker without exposing personal data.

## Phase 9 — Security review

- [ ] 9.1 Review upload, mailbox, prompt injection and account deletion threats. Re-test tenant isolation, rate limits and log redaction across all services.
- [ ] 9.2 Exercise secret rotation with a local secrets backend and External Secrets. Enforce default-deny networking and destination controls for provider, mailbox and feed traffic.
- [ ] 9.3 Enforce non-root, resource and signed-image policies with Kyverno. Test rejected manifests and denied egress.

**Exit** — Only ai-coach can call the model provider. Only discovery can poll approved boards. A deleted account cannot be recreated by queue replay.

## Phase 10 — Resilience and recovery

- [ ] 10.1 Back up PostgreSQL and objects consistently. Restore into isolation, verify CV version links and measure recovery time and data loss.
- [ ] 10.2 Stop a worker mid-score and replay dead letters. Verify one stored result, notification and application per intended action.
- [ ] 10.3 Simulate mailbox authentication failure and a broken feed. Verify operator alerts, healthy adapters, continued manual tracking and duplicate-free catch-up.
- [ ] 10.4 Load-test board, capture and queue paths with synthetic data and a fake model. Document bottlenecks and recovery in runbooks.

**Exit** — A second operator can follow the runbooks and reproduce recovery within the recorded targets.

## Phase 11 — Optional AWS design exercises

Use local simulations and paper comparisons only. Keep AWS APIs and paid services disabled.

- [ ] 11.1 Evaluate SES outbound and, with a suitable domain, inbound alerts. Test bounce handling and replay in isolation.
- [ ] 11.2 Compare SQS/SNS with RabbitMQ using one event and the same retry tests.
- [ ] 11.3 Compare self-managed PostgreSQL with Amazon RDS for PostgreSQL using the core database. Rehearse data reconciliation and rollback before any switch.

**Exit** — Record cost, reliability and operational trade-offs in an ADR for each experiment pursued. Skipping these experiments does not block the capstone.

## Phase 12 — Operations capstone

- [ ] 12.1 Decide whether to extract notifications from core. If justified, migrate one channel at a time and test against double sends.
- [ ] 12.2 Demonstrate capture, matching, tracking, reminder, deployment, incident response, rollback and restore using synthetic data.
- [ ] 12.3 Publish sanitized evidence in the repository, reconcile architecture and runbooks, and document approved teardown and remaining costs.

**Exit** — A reviewer can reproduce the demo and identify who owns each failure and recovery step.

## Optional product backlog after Phase 7

- [ ] B1 Pair a Telegram account for forwarded posts and opt-in alerts. Test unlinking and repeated messages.
- [ ] B2 Capture user-selected page text and URL through a browser extension. Test permission denial and manual review.
- [ ] B3 Add streaming interview practice and grounded CV bullet suggestions. Test interrupted streams and unsupported claims.
- [ ] B4 Add networking contacts and referral reminders. Compare offers by pay, benefits, commute and work mode with unknown values shown explicitly.
- [ ] B5 Evaluate opt-in Gmail read-only reply detection with confirmed stage changes, and separately evaluate similar-job search using embeddings.
