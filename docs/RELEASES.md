# Qaddem release plan

[Product scope](qaddem.md) · [Architecture decision](adr/0002-qaddem.md) · [Engineering tasks](ROADMAP.md)

A **release** gives the owner a usable feature set. A **milestone** is a demo that proves a group of tasks works together. A **sprint** is two weeks at 8–10 hours per week. Roadmap phases group engineering work by dependency. They can span several sprints.

Before closing a sprint, compare its demo with the [plan versus actual review](ROADMAP.md#plan-versus-actual). Record unfinished work and any effect on the next milestone. Keep the agreed target visible when a forecast changes.

## Budget gate

Apply the [zero-spend policy](FREE_ONLY.md) to every sprint. The release environment defaults to local Compose. A dedicated EC2 deployment is conditional on verified AWS Free Tier coverage and explicit authorization. Record the environment and which integrations were real at each demo. Keep incomplete feature checks open.

## Release sequence

| Release | Intended outcome | Platform | Target |
| --- | --- | --- | --- |
| v1.0 | Sign in, track jobs, version English and Arabic PDFs and get a consented AI match | Compose and HTTPS, locally or eligible EC2 | Sprints 1–8 |
| v1.1 | Triage jobs from forwarded alerts, save without duplicates and receive a digest | Same tracker Compose deployment | Sprints 9–11, provisional |
| Platform milestone | Reproduce v1.1 on k3s and compare recovery with Compose | k3s lab | After v1.1 |
| v1.2 | Follow-up and interview reminders, dashboard, stale suggestions and weekly goals | After k3s parity | Backlog |
| v1.3 | Grounded cover letters, follow-up drafts and skills-gap trends | After v1.2 | Backlog |
| Public beta | Verified public signup, recovery, account isolation and abuse controls | Approved local/Free Tier target | After private release and PB1–PB4, unscheduled |
| Later | PWA capture, company feeds, Telegram, extension, referrals, offer comparison and interview practice | See roadmap dependencies | Unscheduled |

The first eight sprints give **16 weeks and 128–160 hours** from kickoff. This is a target for a solo developer. Re-estimate after Sprint 2 and at each demo. Reserve roughly four hours per sprint for tests, documentation and unexpected work. If scope slips, defer polish or extend the schedule. Keep access control, recovery and consent as release gates.

The [roadmap review](ROADMAP.md#open-qaddem-pull-requests) records local evidence for the offline coach and PB1 while the PRs are under review. The offline route uses the local-inference option in Sprint 6. PB1 remains outside the private v1 release sequence.

## Sprint plan

| Sprint | Roadmap tasks | Build and demonstrate |
| --- | --- | --- |
| 1 | 1.1–1.3 | Isolate the VM image. Start web, core and PostgreSQL locally. Migrate and persist a synthetic application through a restart. |
| 2 | 1.4–1.5 | Provision the owner, implement password and Google login, and prove both identities open the same account. Reject a second identity. |
| 3 | 1.6–1.7 | Create, filter and move cards, add notes and verify history. Simulate an unauthorized read and edit. |
| 4 | 1.8–1.9 | Upload two private PDF versions. Verify signed access expires and duplicate job delivery produces one extraction. |
| 5 | 1.10–1.11 | Review Arabic and English text, handle scanned files clearly and select a version. Run a fake match through the queue. |
| 6 | 1.12–1.13 | Test a qualifying free hosted model or local inference, quota exhaustion and evidence. Test refusal, retries and outage. Validate synthetic cases with the fake client. |
| 7 | 2.1–2.3 | Rehearse export, deletion and restore. Review VM sizing, cost and isolation. Prepare repeatable deployment and image checks. |
| 8 | 2.4–2.5 | Deploy on the approved free target, test login and one opt-in real model match, then rehearse rollback and sign off v1. |
| 9 | 2.6 | Implement discovery module, profiles, manual intake and deduplication. Replay a duplicate and verify filters skip scoring. |
| 10 | 2.7–2.8 | Process forwarded multi-job emails and score eligible postings. Demonstrate a mailbox outage without breaking the board. |
| 11 | 2.9–2.10 | Test inbox actions, one immediate alert and a daily digest. Release v1.1 on the same free Compose target before starting the k3s migration. |

## Milestones and release gates

- **M1 — Private access, Sprint 2.** Clean local startup, reproducible migrations, both sign-in paths and negative authorization tests. Keep data synthetic.
- **M2 — Board and private storage, Sprint 4.** Track a job, inspect its timeline and retrieve the right PDF version after a restart.
- **M3 — Match candidate, Sprint 6.** Compare a specific posting and CV revision. Show evidence, decline consent and recover from interrupted background processing. Verify no provider traffic in CI.
- **M4 — v1.0, Sprint 8.** Pass the owner journey over HTTPS, restore a synthetic backup, prove deletion and verify the original VM is unchanged. Require both real login methods and a real model for full v1 acceptance. Record local and EC2 deployments separately.
- **M5 — v1.1, Sprint 11.** Replay two alerts for one opening. Expect one inbox entry, one score, one notification per delivery rule and one saved application.
- **M6 — k3s parity.** Run M4 and M5 smoke tests on k3s with test integrations before considering a cutover.

## Sprint 1 starting checklist

1. **1.1, about 3 hours.** The original VM exclusion fixture and Express tests passed before source retirement. Run `make test-vm-isolation` to check the remaining deployment boundary.
2. **1.2, about 4 hours.** Bootstrap pnpm, Next.js and NestJS. Document one command to start local dependencies and probe core health.
3. **1.3, about 5 hours.** Add the core Prisma schema and migration. Create and retrieve one synthetic Wishlist entry from a test harness. Keep fixture access out of production.
4. **Review, 4–8 hours.** Repeat startup from a clean checkout, test persistence, review the diff and capture sanitized evidence. Move unfinished tasks forward explicitly.

## Decisions needed before live testing

The owner confirmed private Google sign-in. Validate Google OAuth again on the release origin. The local PDF upload limit is 5 MiB. Verify the local model in the full M3 demo and settle backup retention and recovery targets. Only if the AWS checks pass, confirm account, region, hostname, DNS control, instance sizing, SSH /32, isolated state and expected cost. Before v1.1 choose a dedicated mailbox, delivery provider and notification settings. Keep secret values outside the repository.
