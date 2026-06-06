#!/usr/bin/env bash
# Build frontend and deploy Firebase Hosting + Firestore rules.
#
# Required env (from .env or shell):
#   VITE_FIREBASE_* — Firebase web app config
#
# Optional:
#   AEGIS_API_PUBLIC_URL — public API base (e.g. https://api.yourdomain.com or http://YOUR_VPS_IP)
#                          When set, Firebase Hosting rewrites /api/** to this backend.
#   VITE_API_BASE_URL    — baked into the SPA when NOT using hosting rewrites (cross-origin API)
#
# Usage:
#   ./scripts/deploy/firebase-hosting.sh
#   AEGIS_API_PUBLIC_URL=https://api.example.com ./scripts/deploy/firebase-hosting.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

if [[ ! -f .env ]]; then
  echo "Missing .env"
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

: "${VITE_FIREBASE_API_KEY:?Set VITE_FIREBASE_API_KEY in .env}"
: "${VITE_FIREBASE_AUTH_DOMAIN:?Set VITE_FIREBASE_AUTH_DOMAIN in .env}"
: "${VITE_FIREBASE_PROJECT_ID:?Set VITE_FIREBASE_PROJECT_ID in .env}"
: "${VITE_FIREBASE_APP_ID:?Set VITE_FIREBASE_APP_ID in .env}"

API_PUBLIC="${AEGIS_API_PUBLIC_URL:-}"
VITE_API="${VITE_API_BASE_URL:-}"

if [[ -n "$API_PUBLIC" && -z "$VITE_API" ]]; then
  VITE_API=""
  echo "Using Firebase Hosting rewrite for /api/** -> ${API_PUBLIC}/api/**"
elif [[ -z "$VITE_API" ]]; then
  echo "WARNING: AEGIS_API_PUBLIC_URL not set — SPA will call same-origin /api (works only with a backend proxy)."
fi

echo "==> Building frontend..."
export VITE_API_BASE_URL="$VITE_API"
export VITE_FIREBASE_API_KEY VITE_FIREBASE_AUTH_DOMAIN VITE_FIREBASE_PROJECT_ID VITE_FIREBASE_APP_ID
pnpm --filter @aegisroute/frontend build

FIREBASE_JSON="${ROOT}/firebase.json"
FIREBASE_BACKUP="${ROOT}/firebase.json.bak"
cp "$FIREBASE_JSON" "$FIREBASE_BACKUP"

cleanup() {
  mv -f "$FIREBASE_BACKUP" "$FIREBASE_JSON"
}
trap cleanup EXIT

if [[ -n "$API_PUBLIC" ]]; then
  API_PUBLIC="${API_PUBLIC%/}"
  node <<NODE
const fs = require('fs');
const path = '${FIREBASE_JSON}';
const cfg = JSON.parse(fs.readFileSync(path, 'utf8'));
cfg.hosting.rewrites = [
  { source: '/api/**', destination: '${API_PUBLIC}/api/**' },
  { source: '**', destination: '/index.html' },
];
fs.writeFileSync(path, JSON.stringify(cfg, null, 2) + '\n');
NODE
fi

echo "==> Deploying Firestore rules + Hosting to ${VITE_FIREBASE_PROJECT_ID}..."
firebase deploy --only firestore:rules,firestore:indexes,hosting --non-interactive

echo ""
echo "Deployed:"
echo "  https://${VITE_FIREBASE_AUTH_DOMAIN%.firebaseapp.com}.web.app"
if [[ -n "$API_PUBLIC" ]]; then
  echo "  API rewrite -> ${API_PUBLIC}/api/**"
else
  echo "  Set AEGIS_API_PUBLIC_URL to your public API before users can search routes from Hosting."
fi
