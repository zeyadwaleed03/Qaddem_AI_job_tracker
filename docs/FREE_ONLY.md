# Zero-spend policy for Job Tracker

**Maximum new out-of-pocket spend is $0 across development, CI, releases, labs and recovery.** Use existing hardware and internet access. No hardware purchases, paid plans, paid overages, automatic trial conversions or account upgrades. When eligibility is unclear, run locally or leave the integration disabled. This policy takes precedence over earlier platform goals.

## How to deliver each capability

| Capability | Default at zero additional spend | Conditional option |
| --- | --- | --- |
| Web, API and workers | Linux containers with Compose on existing hardware, private PostgreSQL, RabbitMQ and local object storage | Dedicated EC2 Compose VM only after the AWS checks below |
| Identity and HTTPS | Provision one password account, test OAuth against a local stub and use a trusted local development certificate | Enable real Google OAuth with a verified free client. Use an existing free hostname and no-cost TLS for public hosting |
| CV and AI | Local PDF extraction and an offline CPU model with suitable license and hardware. Test with synthetic inputs and a fake client | Prefer the requested hosted model if its free plan has a hard stop, permits this use and meets privacy requirements. Require consent before sending text |
| Discovery and alerts | Local message import, Mailpit, in-app alerts and digest preview | A free dedicated mailbox and permitted feeds within enforced limits. Disable polling or sending at the limit |
| Delivery | Local builds, tests, scans, SBOMs and local registry | Use hosted CI, storage and registry only with verified free capacity and paid overages disabled |
| Operations | Local k3s, GitOps, metrics, traces, backups and restore drills on existing storage | Eligible AWS Free Tier resources within remaining allowances or credits. Keep an independent encrypted backup outside any expiring environment |
| Learning labs | Model EKS, managed databases, queues and cloud email in design exercises. Practice with k3s, PostgreSQL, RabbitMQ and Mailpit | No paid cloud lab is required for any milestone |

For every external integration, verify the current plan, allowed usage, reset date and what happens at exhaustion. An application counter or billing alert alone cannot guarantee zero charges. Keep paid fallback disabled. Test quota exhaustion with a fake provider and confirm no additional calls are made.

If no real model qualifies or fits available hardware, provide a clearly labeled keyword comparison. Keep AI acceptance pending. Likewise, record stubbed OAuth and preview email as simulations until their real integrations pass. Never expose a local model endpoint publicly to connect it to EC2.

## Before any AWS deployment

The owner has confirmed AWS Free Tier access. Eligible services may use remaining free allowances or applicable Free Tier credits regardless of the account plan, provided the entire deployment stays at $0. The specific AWS Free Plan is optional. Check the [AWS Free Tier rules](https://aws.amazon.com/free/free-tier-faqs/) for the applicable offer.

1. Check the applicable limits, remaining units or credits, reset and expiry dates, and usage shared with existing workloads. Do not ask again about general Free Tier access. Never request credentials or screenshots containing account details.
2. Check the exact region, service availability, instance size, runtime and capacity for the full stack. Include volumes, snapshots, public IPv4, network traffic, logs, registry, DNS, Terraform state and backups. Exclude paid products and actions that could upgrade the account. If any component is uncertain, stay local.
3. Bound usage to prevent paid overages. If that cannot be done, use the local fallback. Record a sanitized estimate of units or credits consumed, a shutdown date with headroom, the next usage check and a tested local restore. Recheck before each run. Avoid relying on an expiring VM as the only copy of personal data.
4. Obtain explicit authorization for the specific deployment. Keep the original VM separate. Schedule migration back to local well before expiry or exhaustion. Obtain separate authorization before teardown and verify retained resources.

This plan neither audits nor changes existing AWS resources, workflows or billing settings. Existing usage may already incur charges.
