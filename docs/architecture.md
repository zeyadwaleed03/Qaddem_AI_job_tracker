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

The repository groups this EC2 deployment layer under `vm-track/ansible/`, `vm-track/scripts/`, and `vm-track/compose/`. The shared application source and Docker build context remain at `app/`, and Terraform remains at `terraform/`. During deployment, Ansible combines those source files under the existing `/home/<user>/app` directory on the VM.

The repository also contains Kubernetes manifests, but they are not currently integrated into this deployment path. Likewise, the target EKS, GitOps, observability, and multi-environment designs below are not yet present.

## Planned Job Tracker workload

The tracker has one browser-facing API. Identity, applications and documents are modules inside that API. They can call each other directly. The document processor runs in the background and shares the core database. The AI worker runs separately so a slow model call does not block board edits.

### How the pieces connect on Compose

Follow the [zero-spend policy](FREE_ONLY.md). Use the same topology locally and on a dedicated VM only when AWS Free Tier allowances or credits cover the full stack. External integrations are conditional on free access. Use local substitutes for development.

Arrows show who initiates a request. Solid two-way arrows through RabbitMQ represent queued work and results. The dashed arrow is a private HTTP request. The discovery worker and its database join in v1.1.

```mermaid
flowchart TB
    Browser[Browser] -->|HTTPS| Proxy[Nginx]
    Proxy -->|Pages| Web[Next.js]
    Proxy -->|/api| Core["NestJS core API<br/>Identity · Applications · Documents"]
    Proxy -->|Signed transfers only| Store[Private CV storage]
    Core -->|Sign upload and download URLs| Store
    Core -->|Sign-in| Google[Google OAuth]
    Core <-->|Requests and results| MQ[RabbitMQ]
    MQ -->|Document uploaded| Parser[Core document processor]
    Parser -->|Read PDF| Store
    MQ <-->|Match and score jobs| AI[AI worker]
    AI -.->|Authorized match inputs| Core
    AI -->|With consent and budget| Model[Local or free hosted model]
    MQ <-->|Profiles and inbox updates| Discovery[Discovery worker v1.1]
    Discovery -->|Read forwarded alerts| Mail[Dedicated mailbox]
    subgraph PG["One PostgreSQL server"]
        CoreDB[(Core database)]
        AiDB[(AI database)]
        DiscoveryDB[(Discovery database)]
    end
    Core --> CoreDB
    Parser --> CoreDB
    AI --> AiDB
    Discovery --> DiscoveryDB
```

The browser loads Next.js through Nginx. Code running in the browser calls /api on the same hostname. Nginx routes those calls to core. Core authorizes each PDF transfer and returns a short-lived signed URL. After upload confirmation, the processor reads the file and stores the extracted text and version status in the core database.

### What happens when you click Match

```mermaid
sequenceDiagram
    participant UI as Browser via Nginx
    participant Core as Core API
    participant Q as RabbitMQ
    participant AI as AI worker
    participant Model as Hosted model
    UI->>Core: Match a posting revision and CV version with consent
    Core->>Core: Check ownership and save pending job plus outbox event
    Core-->>UI: Return job ID and pending status
    Core->>Q: Publish match.requested with references
    Q->>AI: Deliver job
    AI->>Core: Request inputs using private job-scoped access
    Core-->>AI: Return authorized text for this job
    AI->>AI: Check consent, cache and usage allowance
    opt Permitted cache miss
        AI->>Model: Send minimized text
        Model-->>AI: Return analysis
    end
    AI->>AI: Save validated result or failure and outbox event
    AI->>Q: Publish match.completed or match.failed
    Q->>Core: Deliver outcome
    Core->>Core: Update match status and display data
    UI->>Core: Poll job ID
    Core-->>UI: Return status and available evidence
```

The AI worker has no credentials for the core database. Core can answer board requests while a match waits in the queue. In v1.1, discovery sends eligible postings for scoring through RabbitMQ. It sends inbox updates back to core, where Save to Wishlist creates an application. See the [service contracts](job-tracker.md#service-contracts) and [decision record](adr/0002-job-tracker.md).

### Deployment progression

On the dedicated tracker VM, use a TLS reverse proxy for the web app, API and narrowly scoped signed object transfers. Keep the storage console and internal service ports private. Store backups outside the VM and rehearse recovery after complete VM loss. The tracker has its own Terraform state, deployment inventory and hostname. The existing Express VM keeps its current configuration.

Core exposes one public API through the web origin. Workers have no public routes. On Kubernetes, Gateway API routes the UI and /api paths over HTTPS. Run internal schedules for due reminders and source polling. Keep the existing flat Kubernetes examples separate from tracker overlays.

Each service runs migrations against its own PostgreSQL database. Restrict database connections by role and test denied access.

| Environment | Workload and data | How to verify |
| --- | --- | --- |
| Local Compose | Web, core, document processing, AI worker, PostgreSQL, RabbitMQ and private object storage | Restart the stack and inspect a saved match |
| Optional Free Tier tracker EC2 | Separate HTTPS hostname and Compose project for v1, then add discovery for v1.1 | Verify both logins, a consented match and later alert replay |
| k3s | Reuse tracker images, add persistent volumes, probes, internal services and scheduled work | Stop the AI worker and update a board card |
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
- CI builds on pull requests. Only pushes to main publish Docker Hub tags. The VM still consumes `latest`.
- Cloud changes must preserve and verify Terraform state; review plans and costs before applying or destroying resources.
