#!/usr/bin/env bash
# Generate self-signed TLS certs for local docker-compose HTTPS.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CERT_DIR="${ROOT}/infra/nginx/certs"
mkdir -p "$CERT_DIR"

openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "${CERT_DIR}/privkey.pem" \
  -out "${CERT_DIR}/fullchain.pem" \
  -subj "/CN=localhost/O=AegisRoute Dev"

echo "Generated ${CERT_DIR}/fullchain.pem and privkey.pem"
