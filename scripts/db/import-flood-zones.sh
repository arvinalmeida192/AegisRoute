#!/usr/bin/env bash
# Import flood zone GeoJSON into PostGIS (Mumbai sample by default)
#
# Usage:
#   ./scripts/db/import-flood-zones.sh [--docker] [geojson] [--replace]
#
# --docker  Auto-connect to Postgres:
#             • host port (e.g. localhost:5433) when exposed
#             • Docker bridge IP when prod compose has no host mapping
#             • runs inside the Postgres network namespace as a last resort
#             • creates dev Postgres on localhost:5433 only when no container exists
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

USE_DOCKER=false
if [[ "${1:-}" == "--docker" ]]; then
  USE_DOCKER=true
  shift
fi

GEOJSON="${1:-$ROOT/database/fixtures/mumbai-flood-zones.sample.geojson}"
REPLACE="${REPLACE:-false}"

ARGS=("$GEOJSON")
if [ "$REPLACE" = "true" ] || [ "${2:-}" == "--replace" ] || [ "${3:-}" == "--replace" ]; then
  ARGS+=("--replace")
fi

POSTGRES_USER="${POSTGRES_USER:-aegis_dev}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-devpassword}"
POSTGRES_DB="${POSTGRES_DB:-aegisroute_dev}"
POSTGRES_PORT="${POSTGRES_PORT:-5433}"

wait_for_postgres() {
  local container="$1"
  local attempts=0
  until docker exec "$container" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" -q 2>/dev/null; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 30 ]; then
      echo "[import] Postgres did not become ready in time" >&2
      return 1
    fi
    sleep 1
  done
}

find_postgres_container() {
  docker ps -a --filter "name=aegisroute-postgres-1" --format '{{.Names}}' 2>/dev/null | head -1
}

run_import_via_node() {
  node "$ROOT/scripts/db/import-flood-zones.mjs" "${ARGS[@]}"
}

run_import_in_postgres_network() {
  local pg_container="$1"
  local geojson_in_container="/work/${GEOJSON#"$ROOT"/}"
  local docker_args=("$geojson_in_container")
  if [ "$REPLACE" = "true" ] || [ "${2:-}" == "--replace" ] || [ "${3:-}" == "--replace" ]; then
    docker_args+=("--replace")
  fi
  echo "[import] Running import inside Postgres network (${pg_container})..." >&2
  docker run --rm \
    --network "container:${pg_container}" \
    -v "$ROOT:/work" -w /work \
    -e "DATABASE_URL=postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@127.0.0.1:5432/${POSTGRES_DB}" \
    -e "REPLACE=${REPLACE}" \
    node:20-alpine node /work/scripts/db/import-flood-zones.mjs "${docker_args[@]}"
}

ensure_docker_postgres() {
  local pg_container host_port pg_ip status

  pg_container="$(find_postgres_container)"

  if [ -n "$pg_container" ]; then
    status="$(docker inspect -f '{{.State.Status}}' "$pg_container")"
    if [ "$status" != "running" ]; then
      echo "[import] Starting Postgres container (${pg_container})..." >&2
      docker start "$pg_container" >/dev/null
      wait_for_postgres "$pg_container"
    fi

    host_port="$(docker port "$pg_container" 5432/tcp 2>/dev/null | head -1 | cut -d: -f2 || true)"
    if [ -n "$host_port" ]; then
      export DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@127.0.0.1:${host_port}/${POSTGRES_DB}"
      echo "[import] DATABASE_URL=${DATABASE_URL//:*@/:***@}"
      return 0
    fi

    pg_ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$pg_container" 2>/dev/null || true)"
    if [ -n "$pg_ip" ]; then
      export DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${pg_ip}:5432/${POSTGRES_DB}"
      echo "[import] Using Postgres container IP ${pg_ip}" >&2
      echo "[import] DATABASE_URL=${DATABASE_URL//:*@/:***@}"
      return 0
    fi

    run_import_in_postgres_network "$pg_container"
    exit $?
  fi

  echo "[import] No Postgres container — creating dev Postgres on localhost:${POSTGRES_PORT}..." >&2
  docker compose -f docker-compose.yml -f docker-compose.dev.yml up postgres -d --wait
  export DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@127.0.0.1:${POSTGRES_PORT}/${POSTGRES_DB}"
  echo "[import] DATABASE_URL=${DATABASE_URL//:*@/:***@}"
}

if $USE_DOCKER; then
  ensure_docker_postgres
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo "DATABASE_URL is required (or pass --docker to connect automatically)"
  exit 1
fi

# Prefer IPv4 — Node may try ::1 first when DATABASE_URL uses localhost.
if [[ "$DATABASE_URL" == *"@localhost:"* ]]; then
  export DATABASE_URL="${DATABASE_URL/@localhost:/@127.0.0.1:}"
fi

run_import_via_node
