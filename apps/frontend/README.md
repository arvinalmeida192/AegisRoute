# AegisRoute Frontend

React 18 + Vite SPA for context-aware environmental navigation.

## Stack

- React 18, TypeScript 5, Vite 5
- Zustand (slice architecture)
- React Leaflet + Leaflet
- Tailwind CSS 3
- Firebase Auth (optional — search works without it)

## Zustand Slices

| Slice | Purpose |
|---|---|
| `routeSlice` | Route candidates, selection, loading/error |
| `mapSlice` | Center, zoom, layer visibility |
| `prefSlice` | Routing mode, max routes, avoid highways |
| `locationSlice` | Origin, destination, GPS detection |
| `authSlice` | Firebase session, profile |
| `userSlice` | Saved places, recent searches |

## Dev

From monorepo root:

```bash
pnpm install
pnpm --filter @aegisroute/frontend dev   # http://localhost:3000
pnpm --filter @aegisroute/frontend typecheck
pnpm --filter @aegisroute/frontend test
```

## API Proxy

Configured in `apps/frontend/.env.development` (loaded automatically in `vite dev`).

- **Bare-metal frontend + bare-metal API:** `/api` → `http://127.0.0.1:3000`
- **Bare-metal frontend + Docker API:** expose API first, then start Vite:
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.host-access.yml up -d api
  pnpm --filter @aegisroute/frontend dev
  ```
  If port 3000 is taken by the API, Vite may start on 3002 — that is fine; the proxy still targets port 3000.
- **Docker dev compose:** `VITE_API_PROXY_TARGET=http://api:3001` (set in `docker-compose.dev.yml`)

## Firebase (optional)

Set `VITE_FIREBASE_*` in `apps/frontend/.env` for sign-in and personalization. Route search and geocode work without Firebase configured.

Production Docker builds must pass `VITE_FIREBASE_*` as build args (see `docker/frontend.Dockerfile`).
