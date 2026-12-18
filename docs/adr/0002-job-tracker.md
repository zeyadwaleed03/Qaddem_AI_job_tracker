# ADR-0002 — Start Job Tracker with a core API and independent workers

- **Status** — Accepted for planning
- **Date** — 2026-12-18

## Context

The [first release](../job-tracker.md) needs login, a board, CV upload and matching. A user should still be able to update an application when a model or job source is down. The [EKS learning goal](0001-use-eks-as-target-platform.md) calls for practice operating independent workloads.

## Decision

Build a modular core API with identity, applications and documents modules. It owns the browser API, authorization, application history and CV metadata. Keep parsing off the HTTP request path in a background process owned by core. Deploy AI matching independently for v1. Introduce a separate discovery worker for the discovery release. Keep RabbitMQ delivery tests ahead of both workers.

Use one PostgreSQL server. Give each service its own database, runtime role and migration history. The core HTTP process and its background process belong to the same service. No other service can read core tables. Use resource IDs and versioned events across service boundaries. Store CV bytes in private object storage.

Keep the Express VM site working. Exclude app/jobtracker/ from its build before adding the tracker workspace. Build tracker images independently. Release v1 and v1.1 on local Compose, then reuse the images on local k3s. A dedicated tracker VM with its own HTTPS hostname remains an option only under the [zero-spend policy](../FREE_ONLY.md). Use free hosted inference with a hard stop or a local model. Keep EKS as a reference design.

## Alternatives and consequences

Five backend APIs upfront would require multiple deployments and coordinated account deletion before the first match. Putting all work in the HTTP process would couple board responsiveness to parsing, inference and mailbox delays. The chosen split adds queue and retry handling early while keeping user-facing workflows together.

A shared PostgreSQL server reduces local setup and cost. Capacity, maintenance and failure of the server affect all services. Test connection limits and restore each database alongside its object and event references.

## When to split further

Review boundaries after measuring queue load, release friction and operational incidents. Extract documents first if parsing needs independent scaling or storage permissions. Extract identity if multiple clients require independent session management. Promote discovery to its own API if inbox queries need independent scaling. Consider notifications when several channels need separate delivery guarantees.

For each extraction, document the trigger, give the new owner a database and role, backfill and reconcile records, switch one writer at a time and rehearse rollback before retiring old tables. Keep public paths stable. Record the decision even if the module stays in core.

## Validation

Test that a worker role cannot connect to another service database, a stopped worker leaves the board usable and replay produces one visible result. Verify the existing VM image excludes tracker files.
