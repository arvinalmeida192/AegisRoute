# AegisRoute — Database & Infrastructure

Developer B — Phase 1 Part B

---

## Quick Start (Local)

```bash
# 1. Copy env template
cp .env.development.example .env

# 2. Start postgres + redis only (fastest path to DB-ready state)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up postgres redis -d

# 3. Migrations run automatically via docker-entrypoint-initdb.d on first boot.
#    For subsequent runs against an existing volume:
./scripts/db/migrate.sh

# 4. Full dev stack (all services, hot-reload)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up
```

---

## Migration System

Migrations live in `database/migrations/` and are plain SQL files, numbered for deterministic execution order.

| File | Purpose |
|------|---------|
| `0001_extensions.sql` | Enable `postgis`, `pgcrypto` |
| `0002_core_tables.sql` | All foundational tables, FK constraints, triggers |
| `0003_indexes.sql` | GIST spatial indexes + performance indexes |
| `0004_seed_modes.sql` | Routing mode reference data |
| `0005_dev_seed.sql` | Dev fixture data (**skipped when NODE_ENV=production**) |
| `0006_sdd_cache_metadata.sql` | Score cache metadata (SDD §11) |
| `0012_route_preference_mode.sql` | SDD preference_mode + transport_profile columns |

**Running migrations:**

```bash
# Against local postgres via script
DATABASE_URL=postgresql://aegis_dev:devpassword@localhost:5433/aegisroute_dev \
  ./scripts/db/migrate.sh

# Reset dev DB from scratch (destroys data — dev only)
NODE_ENV=development ./scripts/db/reset.sh
```

All migrations are **idempotent** (`CREATE ... IF NOT EXISTS`, `INSERT ... ON CONFLICT DO NOTHING`).

---

## PostGIS

PostGIS 3.4 is enabled via `0001_extensions.sql`. Key spatial conventions:

- All geometries use **SRID 4326** (WGS84 lon/lat)
- Point columns: `GEOMETRY(Point, 4326)`
- Route/segment lines: `GEOMETRY(LineString, 4326)`
- Flood zones: `GEOMETRY(MultiPolygon, 4326)`
- All geometry columns have **GIST indexes**
- Use `ST_AsGeoJSON(col)` when returning geometry in API responses
- Use `ST_GeomFromText(wkt, 4326)` for inserting from WKT

**Flood overlap example query:**

```sql
SELECT
  rs.id AS segment_id,
  ROUND(
    (ST_Length(ST_Intersection(rs.geometry, fz.geom)::geography)
     / NULLIF(ST_Length(rs.geometry::geography), 0)) * 100,
    2
  ) AS overlap_pct
FROM route_segments rs
JOIN flood_zones fz
  ON ST_Intersects(rs.geometry, fz.geom)
WHERE rs.route_id = $1
  AND fz.severity IN ('high', 'extreme');
```

---

## Redis Cache Namespaces

Defined in `apps/api/src/config/database.ts` as `CACHE_NS`.

| Namespace constant | Key pattern | Purpose |
|---|---|---|
| `CACHE_NS.ROUTE` | `aegis:route:<request_id>` | Cached computed routes |
| `CACHE_NS.WEATHER` | `aegis:weather:<lat,lon,bucket>` | Weather API response cache |
| `CACHE_NS.SCORE` | `aegis:score:<segment_id>` | FRS/SS score cache |
| `CACHE_NS.ALERT_QUEUE` | `aegis:alerts:queue` | Outbound alert notification queue (list) |
| `CACHE_NS.ALERT_DEDUP` | `aegis:alerts:dedup:<segment_id:tier>` | Alert deduplication set |

Cache services and queue processors are implemented by other developers. These namespaces are the source of truth.

---

## Docker Services

| Service | Image | Port | Purpose |
|---|---|---|---|
| `postgres` | postgis/postgis:16-3.4-alpine | 5432 | Primary database |
| `redis` | redis:7-alpine | 6379 | Cache + alert queues |
| `api` | custom | 3000 | Node.js Express API |
| `scoring` | custom | 8000 | Python FastAPI scoring |
| `frontend` | custom | 80 | React SPA (via nginx) |
| `nginx` | nginx:1.27-alpine | 80/443 | Reverse proxy |
| `prometheus` | prom/prometheus:v2.54.1 | 9090 | Metrics scraping |
| `grafana` | grafana/grafana:11.2.0 | 3001 | Dashboards |

Networks are isolated: `db_net` (internal), `cache_net` (internal), `app_net`, `monitoring_net`.

---

## Environment Variables

See `.env.example` for the full contract. Minimum required for DB boot:

```
DATABASE_URL
POSTGRES_USER
POSTGRES_PASSWORD
POSTGRES_DB
REDIS_URL
```

Copy the appropriate example file and fill in real values. **Never commit `.env`.**

---

## Flood Zone GIS (Mumbai / SDD)

Production route scoring requires non-demo flood polygons in `flood_zones`. Dev seed (`0005_dev_seed.sql`) inserts a London `dev_fixture` zone only — not suitable for Mumbai deployments.

**Import Mumbai sample zones (SDD validation):**

```bash
# Easiest — starts dev Postgres and imports in one step:
REPLACE=true ./scripts/db/import-flood-zones.sh --docker

# Or when Postgres is already on localhost:5433 (dev compose):
DATABASE_URL=postgresql://aegis_dev:devpassword@localhost:5433/aegisroute_dev \
  REPLACE=true ./scripts/db/import-flood-zones.sh
```

**Automated verify:**

```bash
./scripts/db/verify-flood-gis.sh
```

**Swap authoritative municipal GeoJSON:** export zones from municipal GIS as GeoJSON FeatureCollection with properties `source_name`, `source_ref`, `severity` (`low|medium|high|extreme`). Run import with `REPLACE=true`, then verify.

```bash
curl -s -X POST http://localhost:3000/api/v1/routes \
  -H 'Content-Type: application/json' \
  -d '{"origin":{"lat":19.076,"lng":72.8777},"destination":{"lat":19.0896,"lng":72.8656},"mode":"balanced"}' \
  | jq '.meta.pipeline.floodDataSource'
# Expected: "postgis" (not "demo_fixture")
```

**Smoke test coordinates (Mumbai):** origin `19.076, 72.8777` → destination `19.0896, 72.8656`

Production API startup validates flood GIS unless `FLOOD_ALLOW_DEMO_FIXTURE=true` (emergency/staging only).
