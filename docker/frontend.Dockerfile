# =============================================================
# docker/frontend.Dockerfile
# AegisRoute — React 18 + Vite frontend Dockerfile
# Stages: deps → development | builder → production
# =============================================================

ARG NODE_VERSION=20

# ── Stage 1: install deps ─────────────────────────────────────
FROM node:${NODE_VERSION}-alpine AS deps
RUN corepack enable && corepack prepare pnpm@9.5.0 --activate
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/frontend/package.json ./apps/frontend/
RUN pnpm install --frozen-lockfile --filter @aegisroute/frontend...

# ── Stage 2: development (Vite dev server) ────────────────────
FROM deps AS development
WORKDIR /app
EXPOSE 3000
CMD ["pnpm", "--filter", "@aegisroute/frontend", "dev", "--", "--host"]

# ── Stage 3: builder ──────────────────────────────────────────
FROM deps AS builder
COPY apps/frontend ./apps/frontend
ARG VITE_API_BASE_URL=/api
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_APP_ID
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_FIREBASE_API_KEY=${VITE_FIREBASE_API_KEY}
ENV VITE_FIREBASE_AUTH_DOMAIN=${VITE_FIREBASE_AUTH_DOMAIN}
ENV VITE_FIREBASE_PROJECT_ID=${VITE_FIREBASE_PROJECT_ID}
ENV VITE_FIREBASE_APP_ID=${VITE_FIREBASE_APP_ID}
RUN pnpm --filter @aegisroute/frontend build

# ── Stage 4: production (nginx static) ───────────────────────
FROM nginx:1.27-alpine AS production
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html
COPY docker/nginx-spa.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
