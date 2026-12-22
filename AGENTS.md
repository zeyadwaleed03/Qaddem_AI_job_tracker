# Project instructions

## Project context

This repository is a learning project for AWS and DevOps. Its current deployment is an EC2 VM provisioned with Terraform, configured with Ansible, and running a Docker Compose application behind Nginx with DuckDNS and Let's Encrypt. The intended longer-term target is documented in [docs/ROADMAP.md](docs/ROADMAP.md); do not mistake that target for infrastructure that already exists.

The root-level `app/`, `terraform/`, `k8s/`, and `.github/workflows/` directories are active. The EC2 deployment layer is grouped under `vm-track/ansible/`, `vm-track/scripts/`, and `vm-track/compose/`; keep the shared app source at `app/` and Terraform rooted at `terraform/`. Preserve the VM's existing remote app layout and deployment behavior.

## Qaddem (قدّم)

- Enforce the [zero-spend policy](docs/FREE_ONLY.md) across every tracker phase. Use existing local resources or verified no-charge services with no paid overages. The owner has confirmed AWS Free Tier access. Allow eligible resources within remaining free allowances or applicable Free Tier credits. Verify full-stack coverage and prevent paid overages before requesting authorization for a specific deployment. Never upgrade, incur charges or assume free capacity. Default to local execution when uncertain.

- Follow the [Qaddem design](docs/qaddem.md) and [phase checklist](docs/ROADMAP.md). Reference the task ID in each milestone PR and mark tasks complete only with evidence.
- Keep tracker source in the pnpm workspace at app/qaddem/. The VM learning stack pulls its existing published image. Keep application source out of VM deployment inputs. Run `make test-vm-isolation` when changing VM deployment or build boundaries.
- Use concrete TypeScript types for known values. Reserve `unknown` for genuinely untrusted boundaries such as raw JSON, caught errors and external callback parameters, and narrow it immediately. Ask the owner about genuinely ambiguous domain types.
- Define HTTP payload and response schemas with Zod in feature folders within the shared contracts package. Export PascalCase inferred types through each feature barrel and the package root barrel. Import public contracts through @qaddem/contracts. Keep backend request validation in NestJS DTO classes using class-validator, class-transformer, mapped types when appropriate, and a global ValidationPipe with whitelist, forbidNonWhitelisted and transform enabled. DTOs implement the shared input contracts. Return typed JSON responses and serialize database dates explicitly. Use TanStack Query with the shared response schemas for feature reads and mutations.
- Follow the [release plan](docs/RELEASES.md). Use pnpm, Next.js, NestJS, Prisma and TanStack Query for browser server state. Centralize HTTP requests, query keys, cache invalidation and sign-out cache clearing. Use a modular monolith with identity, applications, documents, AI coach, discovery, notifications and PostgreSQL-backed jobs inside core. RabbitMQ and service extraction are optional later exercises.
- Use one PostgreSQL database, Prisma migration history and separate runtime and migration roles. Deny anonymous requests by default through a global session guard. Check ownership on every resource operation. Keep ownership checks, restricted access and replay tests in each milestone.
- Keep initial v1 private to one allowlisted owner with password and Google OAuth. The owner approved public signup in a future release. Before enabling it, implement verified registration, recovery, per-account data isolation, abuse controls and the public beta checks in the roadmap. Support versioned English and Arabic text PDFs. Require opt-in and a verified zero-cost hard stop for hosted inference.
- Only if eligible, plan a dedicated tracker EC2 VM with its own Compose project, hostname and Terraform state. Release v1 and v1.1 on Compose before local k3s. Planning does not authorize provisioning or deployment.
- Use synthetic postings, mail and CVs in fixtures and fake providers in CI. Keep personal documents, prompts and alert contents out of Git and logs. Never scrape job boards or automate applications. Keep AI drafts subject to user review.

## Safety and security

- Never read, print, copy into tracked files, or commit credentials, private keys, `.env` files, Terraform state, or populated Terraform variable files. Treat Terraform plans and state as potentially sensitive.
- Do not run `terraform apply`, `terraform destroy`, or dispatch a cloud deployment/bootstrap workflow unless the user explicitly asks for that specific operation. Prefer local formatting and static validation for routine changes.
- Do not change cloud resources or assume an AWS account, region, environment, state bucket, or deployment target. Ask before taking an action with real cost or external impact.
- Keep secrets out of logs and command output. Use the repository's existing secret-handling patterns, including Ansible `no_log` for secret-bearing tasks.
- Keep AWS access least-privileged and avoid introducing long-lived credentials. Prefer GitHub OIDC where workflows need AWS access.
- Do not expose application/admin ports to the internet unless the change requires it and the risk is documented. SSH ingress must remain restricted to a single authorized IPv4 address.

## Compare delivery with the plan

- Before each task, identify its original acceptance criteria, sprint and milestone. Check relevant product requirements, architecture decisions and the zero-spend policy.
- After implementation, compare each criterion with observed behavior. Include the planned outcome, actual result, test evidence, remaining gaps and next action in the [roadmap review](docs/ROADMAP.md#plan-versus-actual) and summarize the comparison for the user.
- Distinguish work scheduled for later from a deviation in completed work. Keep missing, failing or unverified criteria open. Reopen a completed task if it regresses. Fix in-scope drift and retest. Flag changes to agreed scope or architecture for the owner before revising the baseline.
- At sprint and release reviews, verify the whole demo against the release gates. A passing task suite alone cannot establish milestone completion.

## Change practices

- Make small, reviewable changes and preserve the current EC2/Compose learning track while the target platform is developed incrementally.
- Follow existing Terraform, Ansible, shell, YAML, Docker, and GitHub Actions conventions. Keep configuration out of images and do not add real secrets to examples.
- Prefer immutable image tags. Any workflow that builds on pull requests must not publish images or use repository secrets unnecessarily.
- Update the relevant README, roadmap, ADR, or runbook when changing deployment behavior or making an architectural decision.
- For every task, add or update focused tests for changed behavior, including regressions. Run the relevant new and existing tests, fix failures and rerun them before marking the task complete. For documentation-only tasks, validate the affected content and links.
- Review the full diff, including new files, for correctness, security, regressions and unintended changes. Address findings, rerun affected checks and report results or blockers. Never claim an unrun or failing check passed.
- For tracker changes, follow the [workspace checks](app/qaddem/README.md) and run the smoke tests against its isolated Compose stack. For database changes run `node --test checks/persistence.mjs` from app/qaddem/ and review the runtime grants in migrations.
- Run the smallest relevant safe checks, such as pre-commit, Terraform formatting, YAML validation, shell linting, or Docker Compose config validation. State clearly when a check is unavailable or requires credentials.
- Use `make help` for existing local targets and `docs/adr/` for architectural decisions. Verify planned paths exist before using them.
