FROM node:22-alpine
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /workspace
RUN mkdir -p /workspace/objects && chown node:node /workspace /workspace/objects && chmod 700 /workspace/objects
USER 1000:1000
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY --chown=node:node apps/core/package.json apps/core/
COPY --chown=node:node apps/web/package.json apps/web/
COPY --chown=node:node packages/contracts/package.json packages/contracts/
RUN corepack pnpm install --frozen-lockfile --ignore-scripts
COPY --chown=node:node . .
RUN corepack pnpm --filter @qaddem/core exec prisma generate
RUN corepack pnpm typecheck && corepack pnpm --filter @qaddem/web test && corepack pnpm build
USER 0:0
RUN apk add --no-cache poppler-utils=25.12.0-r1
USER 1000:1000
ENV NODE_ENV=production
