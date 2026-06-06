#!/usr/bin/env bash
# Bring up the full AegisRoute stack on http://localhost (port 80).
# No TLS certificates required — uses docker-compose.local.yml overlay.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  echo "Missing .env — copy .env.development.example to .env and fill values."
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

echo "==> Building images..."
docker compose -f docker-compose.yml -f docker-compose.local.yml build api frontend scoring worker

echo "==> Starting stack (HTTP on port 80, API also on 127.0.0.1:3000)..."
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d

echo "==> Waiting for API health..."
for _ in $(seq 1 60); do
  if docker compose -f docker-compose.yml -f docker-compose.local.yml exec -T api wget -q -O /dev/null http://127.0.0.1:3000/health 2>/dev/null; then
    echo "API is healthy."
    break
  fi
  sleep 2
done

echo ""
echo "AegisRoute is running:"
echo "  App (nginx):  http://localhost"
echo "  API direct:   http://127.0.0.1:3000"
echo ""
echo "Test route search:"
echo '  curl -s -X POST http://localhost/api/v1/routes -H "Content-Type: application/json" \'
echo '    -d '"'"'{"origin":{"lat":19.076,"lng":72.8777},"destination":{"lat":19.112,"lng":72.904},"mode":"balanced","options":{"maxRoutes":3}}'"'"' \'
echo '    | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('"'"'meta'"'"',{}).get('"'"'routeCount'"'"'))"'
