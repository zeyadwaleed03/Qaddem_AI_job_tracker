# ADR-0001: Use EKS as the target platform

- **Status:** Accepted as the learning-project target
- **Date:** 2026-11-29
- **Deciders:** Project owner

## Current scope

The [zero-spend policy](../FREE_ONLY.md) limits the EKS target below to architecture study. Use local k3s for live practice. The original validation criteria remain deferred.

## Context

The current project deploys a small application to a single EC2 instance using Terraform, Ansible, Docker Compose, Nginx, DuckDNS, and Certbot. This is a useful low-complexity starting point, but it does not demonstrate managed Kubernetes, multi-AZ workload placement, GitOps, workload identity, or a full delivery and observability lifecycle.

The project goal is to learn professional AWS and DevOps practices end to end. EKS is the eventual managed Kubernetes environment in the supplied project roadmap. Its cost and operational complexity make it unsuitable as the first learning environment or as an always-on default.

## Decision

Keep the existing EC2 deployment as the current working track, learn Kubernetes fundamentals on a lower-cost k3s environment first, and target Amazon EKS for the later managed-Kubernetes milestone. Provision the target infrastructure with Terraform and deploy workloads through GitOps as the project matures.

This decision describes the target direction only. It does not authorize or imply that EKS resources currently exist.

## Alternatives considered

| Alternative | Advantages | Disadvantages |
| --- | --- | --- |
| Keep EC2 and Docker Compose as the final platform | Lowest complexity and cost; builds on the existing deployment | Does not meet the managed Kubernetes and GitOps learning goals |
| Move directly to EKS | Demonstrates AWS managed Kubernetes sooner | Higher cost and complexity; obscures Kubernetes fundamentals and increases early operational risk |
| Use self-managed Kubernetes on EC2 as the final platform | More control and lower managed-service cost | Greater cluster maintenance burden; less representative of the intended managed AWS path |
| Use k3s as the final platform | Lightweight and suitable for learning | Does not provide the intended EKS and AWS managed-service experience |

## Consequences

- Keep the application small and treat infrastructure, automation, and operational practices as the main learning outcomes.
- Use the EC2 track for the initial baseline and k3s for core Kubernetes practice before moving to EKS.
- Design the future EKS environment for private worker nodes across multiple Availability Zones, least-privilege access, and workload identity.
- EKS, NAT gateways, load balancers, storage, and data transfer can create significant charges. Use budgets, review plans, and tear down nonessential environments when not practicing.
- Revisit the platform choice if cost, learning goals, or AWS capabilities materially change.

## Validation

The decision is validated when the project can deploy the same application through a documented, repeatable GitOps flow to EKS and can safely remove the environment without leaving unintended billable resources. That milestone has not yet been reached.
