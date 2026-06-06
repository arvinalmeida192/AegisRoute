#!/usr/bin/env bash
# =============================================================
# scripts/db/init.sh
# AegisRoute — PostgreSQL init script
# Executed by Docker entrypoint (docker-entrypoint-initdb.d)
# Runs all numbered migrations in order.
# =============================================================

set -euo pipefail

MIGRATIONS_DIR="/docker-entrypoint-initdb.d/migrations"
SKIP_DEV_SEED="${SKIP_DEV_SEED:-false}"
if [[ "${NODE_ENV:-}" == "production" ]]; then
  SKIP_DEV_SEED="true"
fi

echo "[aegisroute:init] Running AegisRoute migrations..."

for migration in $(ls -1 "${MIGRATIONS_DIR}"/*.sql | sort -V); do
  name=$(basename "$migration")
  if [[ "$SKIP_DEV_SEED" == "true" && "$name" == "0005_dev_seed.sql" ]]; then
    echo "[aegisroute:init] Skipping dev seed: ${name}"
    continue
  fi
  echo "[aegisroute:init] Applying: ${name}"
  psql -v ON_ERROR_STOP=1 \
       --username "$POSTGRES_USER" \
       --dbname "$POSTGRES_DB" \
       -f "$migration"
done

echo "[aegisroute:init] All migrations applied successfully."
