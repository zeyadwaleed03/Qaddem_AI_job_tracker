# Project instructions

## Project context

This repository is a learning project for AWS and DevOps. Its current deployment is an EC2 VM provisioned with Terraform, configured with Ansible, and running a Docker Compose application behind Nginx with DuckDNS and Let's Encrypt. The intended longer-term target is documented in [docs/ROADMAP.md](docs/ROADMAP.md); do not mistake that target for infrastructure that already exists.

The root-level `app/`, `terraform/`, `k8s/`, and `.github/workflows/` directories are active. The EC2 deployment layer is grouped under `vm-track/ansible/`, `vm-track/scripts/`, and `vm-track/compose/`; keep the shared app source at `app/` and Terraform rooted at `terraform/`. Preserve the VM's existing remote app layout and deployment behavior.

## Planned workload

- Enforce the [zero-spend policy](docs/FREE_ONLY.md) across every tracker phase. Use existing local resources or verified no-charge services with no paid overages. The owner has confirmed AWS Free Tier access. Allow eligible resources within remaining free allowances or applicable Free Tier credits. Verify full-stack coverage and prevent paid overages before requesting authorization for a specific deployment. Never upgrade, incur charges or assume free capacity. Default to local execution when uncertain.

- Follow the [Job Tracker design](docs/job-tracker.md) and [phase checklist](docs/ROADMAP.md). Reference the task ID in each milestone PR and mark tasks complete only with evidence.
- Keep the current Express project at app/. Before introducing app/jobtracker/, exclude it from the VM Docker build. Use a separate tracker development Compose project. Preserve the VM npm lockfile, image, Nginx routing and remote paths.
- Follow the [release plan](docs/RELEASES.md). Use pnpm, Next.js, NestJS and Prisma. Start with a modular core API and separate AI worker. Add the discovery worker in v1.1. Test RabbitMQ redelivery before introducing workers.
- Use one PostgreSQL server with separate databases, roles and migrations per service. Keep ownership checks, restricted access and replay tests in each milestone.
- Keep v1 private to one allowlisted owner with password and Google OAuth. Support versioned English and Arabic text PDFs. Require opt-in and a verified zero-cost hard stop for hosted inference.
- Only if eligible, plan a dedicated tracker EC2 VM with its own Compose project, hostname and Terraform state. Release v1 and v1.1 on Compose before local k3s. Planning does not authorize provisioning or deployment.
- Use synthetic postings, mail and CVs in fixtures and fake providers in CI. Keep personal documents, prompts and alert contents out of Git and logs. Never scrape job boards or automate applications. Keep AI drafts subject to user review.

## Safety and security

- Never read, print, copy into tracked files, or commit credentials, private keys, `.env` files, Terraform state, or populated Terraform variable files. Treat Terraform plans and state as potentially sensitive.
- Do not run `terraform apply`, `terraform destroy`, or dispatch a cloud deployment/bootstrap workflow unless the user explicitly asks for that specific operation. Prefer local formatting and static validation for routine changes.
- Do not change cloud resources or assume an AWS account, region, environment, state bucket, or deployment target. Ask before taking an action with real cost or external impact.
- Keep secrets out of logs and command output. Use the repository's existing secret-handling patterns, including Ansible `no_log` for secret-bearing tasks.
- Keep AWS access least-privileged and avoid introducing long-lived credentials. Prefer GitHub OIDC where workflows need AWS access.
- Do not expose application/admin ports to the internet unless the change requires it and the risk is documented. SSH ingress must remain restricted to a single authorized IPv4 address.

## Change practices

- Make small, reviewable changes and preserve the current EC2/Compose learning track while the target platform is developed incrementally.
- Follow existing Terraform, Ansible, shell, YAML, Docker, and GitHub Actions conventions. Keep configuration out of images and do not add real secrets to examples.
- Prefer immutable image tags. Any workflow that builds on pull requests must not publish images or use repository secrets unnecessarily.
- Update the relevant README, roadmap, ADR, or runbook when changing deployment behavior or making an architectural decision.
- Add focused tests for new behavior. Run `cd app && npm test` for the Express endpoint suite. Test tracker changes separately as its workspace is introduced.
- Run the smallest relevant safe checks, such as pre-commit, Terraform formatting, YAML validation, shell linting, or Docker Compose config validation. State clearly when a check is unavailable or requires credentials.
- Use `make help` for existing local targets and `docs/adr/` for architectural decisions. Verify planned paths exist before using them.
