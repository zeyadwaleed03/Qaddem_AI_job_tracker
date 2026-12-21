# ADR-0002 — Qaddem as a modular monolith

- **Status** — Accepted, revised 2026-12-19 with owner approval

## Decision

One Next.js frontend and one NestJS backend serve the private tracker. Core contains identity, applications, documents, AI coach, discovery, notifications and background jobs. Use one PostgreSQL database and Prisma migration history, with separate runtime and migration roles. Use private object storage for CVs. Slow work runs through durable PostgreSQL jobs with bounded retries and idempotency. The job processor belongs to core and may run as a second process from the same image if needed.

The core API validates sessions centrally. Password login and Google OAuth establish the same owner identity. All protected routes deny anonymous requests by default. Use opaque session IDs in HTTP-only cookies, store their hashes and expiry in PostgreSQL, reject cross-origin writes and revoke sessions on logout. Check resource ownership in every data operation.

For the first releases, browser sessions use opaque cookies with a server-side PostgreSQL record. The central API can check and revoke a session on each request, including after logout. This suits one backend and supports password and Google sign-in through the same session mechanism. The initial release is private. A later public beta will migrate singleton enrollment to verified multi-account registration while retaining per-account ownership and revocable sessions. The database lookup is acceptable at the expected load. Use HTTP-only, same-site cookies and HTTPS Secure cookies in hosted environments, with origin checks for mutations. Revisit bearer tokens if a separate native client or independently deployed API needs them.

The Next.js browser client uses TanStack Query for API data, native fetch for transport, and React state for interface-only values. Keep authentication enforced in core. Invalidate related query keys after mutations and discard private caches on sign-out.

## Consequences

This replaces the earlier independent-worker and database-per-service plan. It removes replication of data and internal network contracts for the first releases. RabbitMQ and service extraction become optional learning exercises after v1.1, only when justified by measured needs. PostgreSQL and the VM boundary established in Sprint 1 remain in use. Local Compose and later k3s deploy the same application. Follow [zero-spend policy](../FREE_ONLY.md).

## Validation

Verify session rejection, ownership, durable job recovery, provider outage handling, one stored result after replay, and the existing published-image VM isolation. See the [roadmap](../ROADMAP.md).
