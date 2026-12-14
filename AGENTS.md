# Project instructions

## Project context

This repository is a learning project for AWS and DevOps. Its current deployment is an EC2 VM provisioned with Terraform, configured with Ansible, and running a Docker Compose application behind Nginx with DuckDNS and Let's Encrypt. The intended longer-term target is documented in [docs/ROADMAP.md](docs/ROADMAP.md); do not mistake that target for infrastructure that already exists.

The root-level `app/`, `terraform/`, `k8s/`, and `.github/workflows/` directories are active. The EC2 deployment layer is grouped under `vm-track/ansible/`, `vm-track/scripts/`, and `vm-track/compose/`; keep the shared app source at `app/` and Terraform rooted at `terraform/`. Preserve the VM's existing remote app layout and deployment behavior.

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
- Add focused tests for new behavior. The current `app` test script is only a failing placeholder; do not treat it as a working test suite.
- Run the smallest relevant safe checks, such as pre-commit, Terraform formatting, YAML validation, shell linting, or Docker Compose config validation. State clearly when a check is unavailable or requires credentials.
- Do not assume a `Makefile`, root README, ADR collection, or standardized project layout exists until it has been added.
