# AWS & DevOps Learning Project

A hands-on project for learning how to build, deploy, and operate cloud applications. The current implementation is a small EC2-based deployment; the longer-term EKS/GitOps direction is a goal, not the current state. See the [roadmap](docs/ROADMAP.md), [architecture](docs/architecture.md), and [ADRs](docs/adr/).

## Qaddem (قدّم)

[Qaddem](docs/qaddem.md) is a private job tracker with an English and Arabic interface, right-to-left layout and light and dark themes. The latest merged version runs locally on Compose with Next.js, a NestJS modular monolith and private PostgreSQL. [ADR-0002](docs/adr/0002-qaddem.md) records the architecture decision.

| Available on `main` | What you can do locally |
| --- | --- |
| Private access | Provision one owner, sign in with a password and link an eligible Google account once OAuth is configured. |
| Applications | Track jobs in a searchable list or board, move them between stages, add notes and review posting revisions and stage history. |
| Documents | Upload, preview, download and delete private PDF versions. Attach an exact version to an application. The background worker extracts English and Arabic text and reports unreadable or image-only PDFs. |

This branch adds opt-in offline AI coaching for exact CV and posting revisions, with an explicit keyword comparison when the local model is unavailable. See the [offline coach setup](app/qaddem/README.md#offline-ai-coach-task-112). The VM deploys independently from its published image, and live Google sign-in requires configuration on the local origin.

The [tracker workspace guide](app/qaddem/README.md) covers local setup. The [roadmap review](docs/ROADMAP.md#open-qaddem-pull-requests) tracks the two open PRs for offline CV matching and verified signup and recovery.

The [release plan](docs/RELEASES.md) targets a private Compose release first, followed by forwarded job alerts and then local k3s. A dedicated EC2 tracker deployment requires verified full-stack coverage and authorization under the [$0 spending policy](docs/FREE_ONLY.md). The EC2 learning stack below deploys independently from its published image.

## EC2 learning deployment

- **Infrastructure:** Terraform provisions a VPC, subnet, EC2 instance, security group, and Elastic IP in one Availability Zone.
- **Configuration:** Ansible installs Docker and deploys the application.
- **Application:** Three Node/Express containers are served through an Nginx container using Docker Compose.
- **DNS and TLS:** DuckDNS updates the domain; Certbot obtains and renews Let's Encrypt certificates.
- **Automation:** CI runs pre-commit, VM isolation checks and local tracker builds and smoke tests. It publishes no images. The separate manual VM deployment still pulls `zeyadwaleed2003/myapp:latest` from Docker Hub. Its availability depends on that external image.

The Kubernetes manifests are learning material and are not the current production deployment. The intended target platform and trade-offs are recorded in [ADR-001](docs/adr/0001-use-eks-as-target-platform.md).

## Repository map

| Path | Purpose |
| --- | --- |
| `app/` | Application workspace overview |
| `app/qaddem/` | Independent pnpm workspace and local Compose project |
| `terraform/` | EC2/VPC infrastructure and Terraform documentation |
| `terraform/bootstrap/` | Terraform state-bucket bootstrap configuration |
| `vm-track/ansible/` | EC2 configuration and deployment playbook |
| `vm-track/scripts/` | Local deployment, certificate, and SSH helpers |
| `vm-track/compose/` | VM Docker Compose and Nginx configuration |
| `k8s/` | Kubernetes learning manifests |
| `.github/workflows/` | CI and manually triggered AWS workflows |
| `docs/` | Roadmap, architecture, ADRs, and runbook templates |

## Contributing

Use short-lived branches and pull requests for changes, including solo work. Follow the [Git workflow and branch protection guidance](docs/GIT_WORKFLOW.md); the [pull request template](.github/PULL_REQUEST_TEMPLATE.md) is used automatically for new PRs.

## Prerequisites

For local checks and application work:

- Git
- Docker Engine with the Docker Compose plugin
- Node.js 22 and Corepack for pnpm workspace development
- Python, PyYAML and pre-commit for repository checks
- Terraform for infrastructure formatting, validation, and plans

For an AWS deployment, also configure AWS authentication, an EC2 key pair, Ansible, and the DNS/TLS settings described in [Terraform setup](terraform/README.md). Follow that guide for backend setup, state migration, required GitHub variables/secrets, and the distinction between an existing deployment and a new environment. AWS deployment requires authorized credentials and can create billable resources.

## Local application workflow

Follow the [tracker setup](app/qaddem/README.md) to start the application. To build the local containers without starting them, run

```bash
make app-build
```

Run `make help` to list the supported local targets:

- `make lint` runs the configured pre-commit hooks on tracked files.
- `make terraform-fmt` checks Terraform formatting without contacting AWS.
- `make app-build` builds the local Qaddem containers.
- `make test-vm-isolation` checks that Ansible copies only VM inputs and the VM uses published images.
- `make compose-config` validates the Compose configuration without starting containers.

`make app-build` requires Docker Engine and builds the image; it does not start the app. There is deliberately no `make up` target yet. The VM Compose file binds host ports 80, 443, and 8080 and mounts certificate directories under `/opt/certbot`; it is designed for the deployed VM, not safe-by-default local startup.

## AWS deployment workflow

Read [Terraform setup and state guidance](terraform/README.md) before provisioning. In particular:

1. Configure AWS credentials and the repository's Terraform backend as described in the Terraform setup guide.
2. Ensure the application Terraform state has been migrated and verified before operating on an existing environment.
3. Configure `terraform/terraform.tfvars` and `vm-track/scripts/.env` from their `.example` files. Use your own SSH `/32`, key path, DuckDNS token/domain, and Let's Encrypt email. Never commit the populated files. If you have an existing ignored `scripts/.env`, it is intentionally left in place; manually move your own local configuration to `vm-track/scripts/.env` or recreate it from the example and transfer the values locally.
4. For a new environment, follow the Terraform setup guide's creation procedure. For an existing environment, inspect the state and plan before making changes. After an intentional destroy, Terraform can retain an empty state object; re-run `Deploy Development` with `create_infrastructure` checked to explicitly confirm recreation. The workflow permits creation only for absent or empty application state and still rejects unexpected non-empty state.
5. Review the Terraform plan, resource scope, and expected AWS charges before any apply. Terraform must provision the EC2 instance before Ansible can configure it.
6. Run `./vm-track/scripts/ansible_exec.sh` from the repository root to configure and deploy an already-provisioned EC2 instance; the script does not create AWS infrastructure.

The GitHub `Bootstrap Terraform State` and `Deploy Development` workflows are manually dispatched. Use them only after reading the state migration and workflow requirements in [terraform/README.md](terraform/README.md).

No project cost estimate is included: actual charges depend on AWS region, resource choices, and how long resources run. Check current AWS pricing and your account's billing tools before provisioning. Destroying infrastructure can interrupt the site and may remove resources or data. Review Terraform state and the plan carefully before any destroy operation; afterward, check for billable leftovers such as Elastic IPs, load balancers, and volumes.

## Checks

The repository's pre-commit configuration includes YAML syntax checks and Terraform formatting/validation. Install pre-commit, then run:

```bash
make lint
```

TFLint and yamllint style checks are not enabled yet; they require tool setup in local/CI environments and a separate review of existing files to avoid unrelated formatting changes.

Follow the [tracker checks](app/qaddem/README.md#start-and-verify) for local smoke tests and the isolated persistence suite, which covers database restart, authentication, applications, PDF storage and background processing.

## Project practices

- Keep changes small and document meaningful architecture decisions as ADRs.
- Keep secrets, private keys, Terraform state, saved plans, and populated variable files out of Git.
- Use a reviewed Terraform plan before cloud changes.
- Keep the current EC2 learning track reproducible while building toward the roadmap in small milestones.
