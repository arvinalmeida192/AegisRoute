# AegisRoute — Architecture Overview

## System Diagram

```
┌─────────────────────────────────────────────────────────┐
│                      Client Browser                     │
│                  React 18 + Vite (3000)                 │
└───────────────────────────┬─────────────────────────────┘
                            │ HTTP / REST (/api/v1)
                            ▼
┌─────────────────────────────────────────────────────────┐
│                    API Gateway (nginx)                  │
│               Node.js + Express (3000)                  │
│                                                         │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌──────────┐  │
│  │ Routes  │  │  Auth   │  │ Cache   │  │  Worker  │  │
│  └────┬────┘  └─────────┘  └────┬────┘  └──────────┘  │
└───────┼─────────────────────────┼───────────────────────┘
        │                         │
        ▼                         ▼
┌──────────────┐         ┌────────────────┐
│  PostgreSQL  │         │     Redis      │
│  + PostGIS   │         │ Cache + Queues │
└──────────────┘         └────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────┐
│               Scoring Sidecar                           │
│               Python FastAPI (8000)                     │
│               FRS / SS / spatial overlap                │
└─────────────────────────────────────────────────────────┘
```

Docker dev uses API on port **3001** with Vite proxy; production Docker uses API on **3000**.

## Package Graph

```
@aegisroute/frontend
    └── @aegisroute/shared-types

@aegisroute/api
    └── @aegisroute/shared-types

apps/scoring (Python — outside pnpm workspace)
```

## Key Design Decisions

See [docs/adr/](../adr/) for Architecture Decision Records.

## Environment Variables

All environment variables are documented in `.env.example` at the repo root.
