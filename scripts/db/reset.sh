#!/usr/bin/env bash
# =============================================================
# scripts/db/reset.sh
# AegisRoute — Dev database reset (DROP + re-migrate)
# WARNING: Destroys all data. Dev/CI only.
# Usage: ./scripts/db/reset.sh
# =============================================================

set -euo pipefail

if [[ "${NODE_ENV:-}" == "production" ]] || [[ "${NODE_ENV:-}" == "staging" ]]; then
  echo "[aegisroute:reset] ERROR: reset is not allowed in production or staging."
  exit 1
fi

: "${POSTGRES_USER:?}"
: "${POSTGRES_PASSWORD:?}"
: "${POSTGRES_DB:?}"
: "${POSTGRES_HOST:=localhost}"
: "${POSTGRES_PORT:=5432}"

export PGPASSWORD="${POSTGRES_PASSWORD}"

echo "[aegisroute:reset] Dropping database: ${POSTGRES_DB}"
psql -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}" \
  -c "DROP DATABASE IF EXISTS ${POSTGRES_DB};"

echo "[aegisroute:reset] Creating database: ${POSTGRES_DB}"
psql -h "${POSTGRES_HOST}" -p "${POSTGRES_PORT}" -U "${POSTGRES_USER}" \
  -c "CREATE DATABASE ${POSTGRES_DB};"

echo "[aegisroute:reset] Running migrations..."
bash "$(dirname "$0")/migrate.sh"

echo "[aegisroute:reset] Reset complete."
