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

## Target direction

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
- CI currently publishes Docker Hub tags, including `latest`, from a workflow that also runs on pull requests. Make the publishing behavior safe before expanding supply-chain automation.
- Cloud changes must preserve and verify Terraform state; review plans and costs before applying or destroying resources.
