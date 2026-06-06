#!/bin/sh
set -e

cd /app

# Anonymous node_modules volumes shadow image layers; refresh when deps are missing
# or the lockfile changed (e.g. after adding bcrypt/bullmq locally).
if [ ! -e apps/api/node_modules/bcrypt ] || [ ! -e apps/api/node_modules/bullmq ]; then
  echo "[api-dev-entrypoint] Installing API workspace dependencies..."
  pnpm install --frozen-lockfile --filter @aegisroute/api...
  pnpm --filter @aegisroute/shared-types build
fi

exec "$@"
