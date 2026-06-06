# AegisRoute

Context-aware environmental navigation — flood-aware, shade-aware route ranking.

## Monorepo layout

| Path | Description |
|------|-------------|
| `apps/frontend` | React 18 + Vite map application |
| `apps/api` | Node.js Express API |
| `apps/scoring` | Python FastAPI FRS/SS sidecar |
| `packages/shared-types` | Shared TypeScript types |
| `database/migrations` | PostgreSQL + PostGIS schema |
| `openapi/` | OpenAPI 3.1 contract (SDD v1.0 paths) |
| `firebase/` | Firestore rules and indexes |
| `infra/` | nginx, Prometheus, Grafana |
| `docker/` | Dockerfiles |

## Quick start (local)

```bash
cp .env.development.example .env
pnpm install

# Terminal 1 — API (port 3000)
pnpm --filter @aegisroute/api dev

# Terminal 2 — Scoring sidecar
cd apps/scoring && pip install -r requirements.txt && uvicorn app.main:app --port 8000

# Terminal 3 — Frontend (port 3000, proxies /api → localhost:3000)
pnpm --filter @aegisroute/frontend dev
```

Open http://localhost:3000 — route search works without Firebase; set `VITE_FIREBASE_*` for sign-in and personalization.

## Docker dev

```bash
cp .env.development.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

API on **3001**, frontend on **3000** with proxy to `api:3001`.

## Bare-metal frontend + Docker API

If the API runs in Docker but Vite runs locally (`pnpm --filter @aegisroute/frontend dev`):

```bash
docker compose -f docker-compose.yml -f docker-compose.host-access.yml up -d api postgres redis scoring
pnpm --filter @aegisroute/frontend dev
```

Vite proxies `/api` → `http://127.0.0.1:3000` (see `apps/frontend/.env.development`).

## Tests

```bash
pnpm test
pnpm typecheck
```

## Real-time updates

WebSocket server broadcasts route events server-side. The frontend does not yet subscribe to live updates.
