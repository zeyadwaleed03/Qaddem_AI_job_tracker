FROM node:22-alpine
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /workspace
RUN chown node:node /workspace
USER 1000:1000
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --chown=node:node apps/core/package.json apps/core/
COPY --chown=node:node apps/web/package.json apps/web/
COPY --chown=node:node packages/contracts/package.json packages/contracts/
RUN corepack pnpm install --frozen-lockfile --ignore-scripts
COPY --chown=node:node . .
RUN corepack pnpm --filter @qaddem/core exec prisma generate
RUN corepack pnpm typecheck && corepack pnpm --filter @qaddem/web test && corepack pnpm build
ENV NODE_ENV=production
