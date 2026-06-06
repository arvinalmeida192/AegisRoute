#!/usr/bin/env bash
# Production TLS certs for docker-compose.yml (HTTPS on 443).
set -euo pipefail
"$(dirname "$0")/../ops/generate-dev-certs.sh"
