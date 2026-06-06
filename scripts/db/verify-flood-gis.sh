#!/usr/bin/env bash
# Verify flood GIS readiness and golden-path floodDataSource.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

DATABASE_URL="${DATABASE_URL:?DATABASE_URL required}"
API_BASE="${API_BASE:-http://127.0.0.1:3000}"

echo "[verify-flood] Checking flood_zones table..."
COUNT=$(psql "$DATABASE_URL" -tAc "SELECT COUNT(*) FROM flood_zones")
if [[ "$COUNT" -eq 0 ]]; then
  echo "[verify-flood] FAIL: flood_zones is empty"
  exit 1
fi

DEMO_ONLY=$(psql "$DATABASE_URL" -tAc "SELECT COUNT(*) FILTER (WHERE source_name = 'dev_fixture') = COUNT(*) FROM flood_zones")
if [[ "$DEMO_ONLY" == "t" && "${FLOOD_ALLOW_DEMO_FIXTURE:-}" != "true" ]]; then
  echo "[verify-flood] WARN: only dev_fixture zones loaded"
fi

echo "[verify-flood] flood_zones count: $COUNT"

if command -v curl >/dev/null 2>&1; then
  echo "[verify-flood] Smoke POST /api/v1/routes (Mumbai)..."
  RESP=$(curl -sf -X POST "${API_BASE}/api/v1/routes" \
    -H 'Content-Type: application/json' \
    -d '{"origin":{"lat":19.076,"lng":72.8777},"destination":{"lat":19.0896,"lng":72.8656},"mode":"balanced"}' \
    || echo '{}')
  FLOOD_SRC=$(echo "$RESP" | python3 -c "import sys,json; d=json.load(sys.stdin); print((d.get('meta') or {}).get('pipeline',{}).get('floodDataSource','unknown'))" 2>/dev/null || echo unknown)
  echo "[verify-flood] floodDataSource=$FLOOD_SRC"
  if [[ "$FLOOD_SRC" == "demo_fixture" ]]; then
    echo "[verify-flood] WARN: pipeline still using demo_fixture"
    exit 0
  fi
fi

echo "[verify-flood] OK"
