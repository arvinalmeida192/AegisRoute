# =============================================================
# docker/api.Dockerfile
# AegisRoute — Node.js API multi-stage Dockerfile
# Stages: deps → builder → development | production
# =============================================================

ARG NODE_VERSION=20

# ── Stage 1: install deps ─────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS deps
RUN corepack enable && corepack prepare pnpm@9.5.0 --activate
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY configs/typescript ./configs/typescript
COPY apps/api/package.json ./apps/api/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/shared-types ./packages/shared-types
RUN pnpm install --frozen-lockfile --filter @aegisroute/api...
RUN pnpm --filter @aegisroute/shared-types build

# ── Stage 2: builder ──────────────────────────────────────────
FROM deps AS builder
COPY apps/api ./apps/api
RUN pnpm --filter @aegisroute/api build

# ── Stage 3: development (hot-reload) ─────────────────────────
FROM deps AS development
WORKDIR /app
COPY docker/api-dev-entrypoint.sh /usr/local/bin/api-dev-entrypoint.sh
RUN chmod +x /usr/local/bin/api-dev-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/api-dev-entrypoint.sh"]
EXPOSE 3001
CMD ["pnpm", "--filter", "@aegisroute/api", "dev"]

# ── Stage 4: production ───────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS production
WORKDIR /app/apps/api
ENV NODE_ENV=production

COPY --from=builder /app/apps/api/dist ./dist
COPY --from=builder /app/apps/api/package.json ./package.json
COPY --from=deps /app/node_modules /app/node_modules
COPY --from=deps /app/apps/api/node_modules ./node_modules
COPY --from=deps /app/packages/shared-types /app/packages/shared-types

ENV PORT=3000
EXPOSE 3000
USER node
CMD ["node", "dist/index.js"]
