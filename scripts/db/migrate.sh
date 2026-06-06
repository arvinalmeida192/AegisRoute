#!/usr/bin/env bash
# =============================================================
# scripts/db/migrate.sh
# AegisRoute — Manual migration runner
# Usage: ./scripts/db/migrate.sh [--env development|staging|production]
# Requires: DATABASE_URL or POSTGRES_* env vars set
# Skips 0005_dev_seed.sql when NODE_ENV=production or SKIP_DEV_SEED=true
# =============================================================

set -euo pipefail

MIGRATIONS_DIR="$(dirname "$0")/../../database/migrations"
SKIP_DEV_SEED="${SKIP_DEV_SEED:-false}"
if [[ "${NODE_ENV:-}" == "production" ]]; then
  SKIP_DEV_SEED="true"
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  : "${POSTGRES_USER:?POSTGRES_USER must be set}"
  : "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD must be set}"
  : "${POSTGRES_DB:?POSTGRES_DB must be set}"
  : "${POSTGRES_HOST:=localhost}"
  : "${POSTGRES_PORT:=5432}"
  export DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}"
fi

echo "[aegisroute:migrate] Target: ${DATABASE_URL//:*@/:***@}"
echo "[aegisroute:migrate] Migrations dir: ${MIGRATIONS_DIR}"

for migration in $(ls -1 "${MIGRATIONS_DIR}"/*.sql | sort -V); do
  name=$(basename "$migration")
  if [[ "$SKIP_DEV_SEED" == "true" && "$name" == "0005_dev_seed.sql" ]]; then
    echo "[aegisroute:migrate] Skipping dev seed: ${name}"
    continue
  fi
  echo "[aegisroute:migrate] Applying: ${name}"
  psql -v ON_ERROR_STOP=1 "${DATABASE_URL}" -f "${migration}"
  echo "[aegisroute:migrate] OK: ${name}"
done

echo "[aegisroute:migrate] Done."
