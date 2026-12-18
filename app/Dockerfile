FROM node:22-alpine

ENV NODE_ENV=production

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .

RUN addgroup -S -g 10001 appgroup \
    && adduser -S -u 10001 -G appgroup appuser \
    && chown -R appuser:appgroup /app

USER 10001

EXPOSE 8080

# hadolint ignore=DL3025
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q --spider "http://127.0.0.1:${PORT:-8080}/healthz" || exit 1

CMD ["node", "server.js"]
