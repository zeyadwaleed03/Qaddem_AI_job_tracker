# Project roadmap and current next steps

This is the repository-specific working plan based on the user-provided **AWS & DevOps Learning Project Master Roadmap** (2026-11-24). The supplied roadmap remains the long-term vision; this file records what is actually present and sequences the next work to fit the current repository.

## Current state

The Phase 0 repository baseline and CI-safety prerequisites are complete; app/container hardening is next:

- Terraform provisions a single-AZ VPC/subnet and public EC2 instance with an Elastic IP.
- Ansible installs Docker and deploys a Docker Compose stack. Nginx fronts three small Node/Express app containers; DuckDNS and Certbot provide HTTPS.
- GitHub Actions has pre-commit CI, a Docker Hub image build/push workflow, and manual Terraform bootstrap/deployment workflows using GitHub OIDC.
- The EC2 deployment layer is grouped under `vm-track/`; shared app source, Kubernetes manifests, and Terraform remain at the repository root.
- The package lockfile, Ansible inventory template, and Ansible `.env` template are present. SSH CIDR input is constrained to `/32`; the security group has no port 8080 ingress.
- Flat Kubernetes manifests exist, but there is no Kustomize base/overlay structure or evidence that this is a working EKS deployment.

The repo is **not** yet the target EKS/GitOps platform. A project README, current/target architecture overview, ADR-001, ADR template, runbook template, Makefile, and `.editorconfig` provide an initial documentation and local tooling baseline. The app now has focused tests, health/readiness endpoints, and structured stdout logs; the container runs as non-root with Docker and Compose health checks. Image scanning and SBOM generation remain follow-up work.

## Recommended sequence

### 1. Make CI safe and predictable — complete

Pull requests build the Docker image without logging in to Docker Hub or publishing. Pushes to `main` publish both the commit-SHA tag and `latest`. The Compose deployment currently consumes the untagged image (the `latest` tag), so it remains for compatibility. The Docker job has read-only repository permissions.

**Exit check:** satisfied by the workflow configuration; the GitHub-hosted workflow has not been dispatched as part of this local change.

### 2. Phase 0 baseline - complete

- [x] Add a root README describing the *current* deployment, prerequisites, configuration, and safe cloud-change expectations. Record a cost estimate only after checking current AWS pricing and the actual resource configuration.
- [x] Add `.editorconfig` and a small Makefile for safe local checks, local image build, and Compose validation.
- [x] Keep cloud operations out of the Makefile. Defer a Compose startup target because its current host ports and certificate mounts are not safe-by-default for local use.
- TFLint and yamllint remain intentionally deferred; YAML syntax checks are configured.
- [x] Add docs templates for ADRs and runbooks.
- [x] Write ADR-001 for the intended EKS direction and its trade-offs, while documenting that EC2 is the current platform.
- [x] Document the current and target architectures separately.
- [x] Partially group the EC2 Ansible, local deployment scripts, Compose file, and VM Nginx configuration under `vm-track/`. Keep shared app source, Kubernetes manifests, workflows, and Terraform at their existing root paths, and preserve the VM's remote `/home/<user>/app` layout.
- [x] Move existing ignored local deployment files to their matching `vm-track/` locations without staging them.

**Exit check:** a fresh clone can follow the documented local workflow, and a reviewer can distinguish local checks from commands that create or destroy AWS resources.

### 3. Complete the app/container learning step - in progress

- [x] Replace the placeholder npm test command with focused endpoint tests.
- [x] Add `/healthz` and `/readyz` behavior and structured JSON stdout logs.
- [x] Harden the image (versioned Alpine base, non-root runtime, health check, and small build context); add Compose health checks and explicit service readiness.
- [ ] Add image scanning and SBOM generation to CI when the build/publish flow is safe.

**Exit check:** tests and image checks pass locally and in CI; the container runs without root and exposes useful health signals. Scan/SBOM work remains a separate follow-up.

### 4. Establish AWS foundations before adding cloud resources

Review account safeguards, budgets, tags, state-bucket access, and state migration status before expanding Terraform. Build a plan for a multi-AZ network and ECR as the next infrastructure changes. Require a reviewed plan before any apply, keep state per environment, and verify teardown behavior and leftover billable resources.

**Exit check:** a reviewed Terraform plan is reproducible and the environment can be safely created and removed with state preserved. Cloud changes require explicit approval.

### 5. Continue toward the target in dependency order

After the above, proceed through the supplied roadmap: containerized app → AWS foundations → k3s/Kubernetes fundamentals → HTTPS routing → secure CI/supply chain → EKS → GitOps → observability/SLOs → security and resilience → optional AWS services → capstone.

Treat later roadmap phases as goals, not commitments to build every listed service. Keep the app small, prioritize low-cost learning, and defer EKS/NAT-backed environments when not actively practicing.

## Working agreement

- Take one small milestone at a time; don't attempt a broad directory migration and platform build in a single change.
- For each meaningful milestone, capture the decision (ADR where relevant), update the docs, and retain proof such as a test result, CI run, or dashboard screenshot.
- Before any cloud operation, confirm the account, region, resource scope, expected cost, state location, and whether the operation is create/update/destroy.
- Track actual completion in pull requests and this document rather than assuming a roadmap item is done because a similarly named file exists.
