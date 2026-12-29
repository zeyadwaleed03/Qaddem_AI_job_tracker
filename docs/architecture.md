# Architecture

This document distinguishes the **current deployment** from the **target architecture**. The target is a learning objective and is not deployed by the current repository.

## Current deployment

```mermaid
flowchart LR
    User --> DNS[DuckDNS]
    DNS --> EIP[EC2 Elastic IP]
    subgraph AWS["AWS - one Availability Zone"]
        VPC[VPC and public subnet]
        SG[Security group: HTTP, HTTPS, restricted SSH]
        EC2[Ubuntu EC2 instance]
        VPC --> SG --> EC2
    end
    EIP --> EC2
    subgraph VM["EC2: Docker Compose"]
        Nginx[Nginx: HTTP and HTTPS]
        App1[Node app 1]
        App2[Node app 2]
        App3[Node app 3]
        Nginx --> App1
        Nginx --> App2
        Nginx --> App3
    end
    Ansible[Ansible deployment] --> EC2
    Certbot[Certbot and renewal] --> Nginx
```

Terraform creates the network and VM. Ansible installs Docker and runs the Compose stack. Nginx proxies requests to three Node/Express containers. DuckDNS points the domain at the instance, while Certbot obtains and renews the TLS certificate.

The repository groups this EC2 deployment layer under `vm-track/ansible/`, `vm-track/scripts/`, and `vm-track/compose/`. Ansible copies Compose, Nginx and certificate automation into the existing `/home/<user>/app` directory. The VM pulls the previously published tutorial image. Tracker source stays in `app/qaddem/` and is excluded from Ansible transfers.

The repository also contains Kubernetes manifests, but they are not currently integrated into this deployment path. Likewise, the target EKS, GitOps, observability, and multi-environment designs below are not yet present.

## Qaddem workload

The local Compose stack runs a Next.js frontend and a NestJS modular monolith. The UI calls the core API at the same origin. The diagram includes planned integrations. Nginx or a Kubernetes Gateway provides HTTPS in future hosted deployments.

```mermaid
flowchart TD
    Browser --> Web[Next.js]
    Web --> Guard[Core API session guard]
    subgraph Core[NestJS modular monolith]
        Guard --> Auth[Identity]
        Guard --> Apps[Applications]
        Guard --> Docs[Documents]
        Guard --> AI[AI coach]
        Guard --> Discover[Discovery]
        Guard --> Notify[Notifications]
        Jobs[Background jobs] --> AI
        Jobs --> Discover
        Jobs --> Notify
        Jobs --> Docs
    end
    Core --> DB[(PostgreSQL)]
    Docs --> Store[Private object storage]
    AI --> Model[Free model]
    Discover --> Mail[Forwarded alerts]
    Auth --> Google[Google OAuth]
```

The guard validates opaque session cookies on every protected request. Core stores password hashes and session token hashes in PostgreSQL. Application modules derive the owner from the validated session. Requests that change data require the configured web origin. Hosted sessions require HTTPS and Secure cookies. Local loopback uses HTTP during development.

Slow tasks are recorded as PostgreSQL jobs and processed separately from the HTTP request. A job records status, owner, inputs, attempts and retry time. A processor claims jobs atomically, validates ownership and consent when applicable, performs bounded work, and persists results. A restarted processor recovers expired claims. RabbitMQ and service extraction are later optional exercises. See [ADR-0002](adr/0002-qaddem.md).

Task 1.9 runs the document processor inside core. Completing a PDF upload and creating its unique job happen in the same database transaction. The worker claims queued jobs with row locks, uses a 30-second lease and a per-claim token, and stores a checksum only if the claim is still valid. It retries failed work up to three attempts per cycle. The authenticated Documents screen polls job status and offers explicit retry after failure. Task 1.10 extends the result with local Poppler text extraction and explicit readable, no-text or unreadable statuses. A short-lived subprocess reads private bytes from standard input, has bounded runtime and output, and stores the extracted text with the lease-fenced result. The owner loads it through a version-specific authenticated endpoint; completed integrity-only jobs are requeued by the migration.

### Local database boundary

The current Compose project runs the core database in PostgreSQL 17 with a persistent volume. It disables TCP and shares a Unix socket with core and a one-shot Prisma migration service. Peer authentication maps each process to a distinct PostgreSQL role. Web has no socket mount. The [workspace guide](../app/qaddem/README.md) covers startup, migration and recovery checks.

This is a local Linux-container configuration. A future networked deployment needs its own database connection and authentication design. The same database holds owner, session, application, document version and durable document job records.

### Private PDF storage

For the zero-spend Compose track, core stores PDF bytes under opaque version IDs on a dedicated private named volume. PostgreSQL holds owner, filename, size, version number, upload status and immutable application-to-version references. The browser requests a short-lived HMAC-signed upload or download URL through the authenticated core API. Links bind operation, owner, version and expiry. The current single-process signing key is generated on startup, so restarting core invalidates outstanding links. The volume is mounted only by core. A future S3-compatible adapter can preserve the same document contracts.

### Deployment progression

The [open PRs](ROADMAP.md#open-qaddem-pull-requests) exercise two additions locally. Offline matching runs in a CPU model container on a private network shared with core and uses the existing PostgreSQL job queue. Verified signup and recovery keep the existing account identity and use Mailpit for the local email rehearsal.

On the dedicated tracker VM, use a TLS reverse proxy for the web app, API and narrowly scoped signed object transfers. Keep the storage console and internal service ports private. Store backups outside the VM and rehearse recovery after complete VM loss. The tracker has its own Terraform state, deployment inventory and hostname. The existing Express VM keeps its current configuration.

Core exposes one public API through the web origin. Background processing remains internal. On Kubernetes, Gateway API routes the UI and /api paths over HTTPS. Run internal schedules for due reminders and source polling. Keep the existing flat Kubernetes examples separate from tracker overlays.

Core owns the PostgreSQL database and migration history. Restrict database connections by role and test denied access.

| Environment | Workload and data | How to verify |
| --- | --- | --- |
| Local Compose | Web, core, PostgreSQL and private object storage | Restart the stack and retrieve an application and its attached PDF version |
| Optional Free Tier tracker EC2 | Separate HTTPS hostname and Compose project for v1, then add discovery for v1.1 | Verify both logins, a consented match and later alert replay |
| k3s | Reuse tracker images, add persistent volumes, probes, internal services and scheduled work | Interrupt a background job and verify recovery |
| EKS design exercise | Render target manifests offline | Rehearse GitOps and rollback on local k3s |

## EKS and GitOps reference design

The cloud components below are for study only. Run GitOps exercises locally.

```mermaid
flowchart LR
    Developer --> PR[Pull request]
    PR --> CI[CI: test, scan, build, SBOM, sign]
    CI --> Registry[Amazon ECR]
    Registry --> Git[Git image-tag update]
    Git --> GitOps[Argo CD]
    GitOps --> EKS[Amazon EKS]
    User --> DNS[Route 53 or DuckDNS]
    DNS --> Gateway[Gateway and automated TLS]
    Gateway --> EKS
    TF[Terraform: AWS foundations and EKS] --> EKS
    EKS --> Obs[Metrics, logs, traces, alerts]
    Secrets[AWS Secrets Manager] --> EKS
```

The detailed intended phases and completion criteria are in the [project roadmap](ROADMAP.md). The decision to target EKS, and the reasons to learn on a lower-cost platform first, are documented in [ADR-001](adr/0001-use-eks-as-target-platform.md).

## Current boundaries and follow-up

- The current network is single-AZ and public; it is a learning deployment, not a production reference architecture.
- The Compose configuration references an image registry and certificate paths; a fresh local checkout does not by itself provide the deployed TLS setup.
- CI builds and tests the tracker without publishing. The VM still consumes `latest` from the existing repository. Rebuilding the retired image requires the earlier source from Git history.
- Cloud changes must preserve and verify Terraform state; review plans and costs before applying or destroying resources.
