#!/usr/bin/env bash
# SDD golden-path smoke — health, route compute, route fetch (real OSRM when configured)
set -euo pipefail

API_BASE="${API_BASE:-http://127.0.0.1:3000}"
MAX_ATTEMPTS="${SMOKE_RETRIES:-2}"
JWT_TOKEN="${SMOKE_JWT_TOKEN:-}"

payload='{
  "origin": { "lat": 19.076, "lng": 72.8777 },
  "destination": { "lat": 19.0896, "lng": 72.8656 },
  "mode": "balanced"
}'

attempt=1
while [ "$attempt" -le "$MAX_ATTEMPTS" ]; do
  echo "[smoke] Attempt ${attempt}/${MAX_ATTEMPTS}"

  health_code=$(curl -s -o /tmp/aegis-health.json -w "%{http_code}" "${API_BASE}/api/v1/health")
  if [ "$health_code" -ge 500 ]; then
    echo "[smoke] Health failed: HTTP ${health_code}"
    attempt=$((attempt + 1))
    sleep 5
    continue
  fi
  echo "[smoke] Health OK (HTTP ${health_code})"

  routes_start=$(date +%s%3N)
  routes_code=$(curl -s -o /tmp/aegis-routes.json -w "%{http_code}" \
    -X POST "${API_BASE}/api/v1/routes" \
    -H "Content-Type: application/json" \
    -d "$payload")
  routes_end=$(date +%s%3N)
  routes_ms=$((routes_end - routes_start))

  if [ "$routes_code" != "201" ]; then
    echo "[smoke] POST /routes failed: HTTP ${routes_code}"
    cat /tmp/aegis-routes.json || true
    attempt=$((attempt + 1))
    sleep 5
    continue
  fi

  echo "[smoke] POST /routes OK in ${routes_ms}ms"
  if [ "$routes_ms" -gt 5000 ]; then
    echo "[smoke] WARN route POST exceeded 5s (${routes_ms}ms)"
  fi

  python3 - <<'PY'
import json, sys
with open("/tmp/aegis-routes.json") as f:
    data = json.load(f)
seg = data["data"][0]["segments"][0]
if "frs_normalized" not in seg or seg.get("frs", 0) <= 1:
    print("[smoke] WARN dual FRS fields missing or frs not on 0-100 scale", file=sys.stderr)
flood_src = (data.get("meta") or {}).get("pipeline", {}).get("floodDataSource")
if flood_src == "demo_fixture":
    print("[smoke] WARN floodDataSource=demo_fixture", file=sys.stderr)
elif flood_src:
    print(f"[smoke] floodDataSource={flood_src}")
with open("/tmp/aegis-route-id.txt", "w") as out:
    out.write(data["data"][0]["id"])
PY

  route_id=$(cat /tmp/aegis-route-id.txt)

  get_code=$(curl -s -o /tmp/aegis-route-id.json -w "%{http_code}" \
    "${API_BASE}/api/v1/routes/${route_id}")

  if [ "$get_code" != "200" ]; then
    echo "[smoke] GET /routes/:id failed: HTTP ${get_code}"
    attempt=$((attempt + 1))
    sleep 5
    continue
  fi

  if [ -n "$JWT_TOKEN" ]; then
    alerts_code=$(curl -s -o /tmp/aegis-alerts.json -w "%{http_code}" \
      -H "Authorization: Bearer ${JWT_TOKEN}" \
      "${API_BASE}/api/v1/alerts?limit=5")
    if [ "$alerts_code" = "200" ]; then
      echo "[smoke] Municipal alerts OK"
    else
      echo "[smoke] WARN alerts endpoint HTTP ${alerts_code}"
    fi
  fi

  echo "[smoke] Golden path OK — route_id=${route_id}"
  exit 0
done

echo "[smoke] Golden path failed after ${MAX_ATTEMPTS} attempts"
exit 1
