# Application source

[Qaddem](qaddem/README.md) is the active application. Its pnpm workspace lives in `app/qaddem/`.

- `apps/web` contains the Next.js frontend.
- `apps/core` contains the NestJS API.
- `packages/contracts` contains shared Zod HTTP schemas and inferred TypeScript types.

A monorepo keeps these packages and the infrastructure in one Git repository. pnpm installs dependencies from one workspace lockfile and links local packages. For example, both apps import the same HealthResponse type from @qaddem/contracts.

The [VM learning stack](../vm-track/compose/docker-compose.yaml) still pulls its existing published image. The retired tutorial site can be recovered from Git history at commit 1bc5eb2. CI no longer publishes updates to that image.
