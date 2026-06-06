# Cloudflare CDN — AegisRoute static asset caching

Place origin at your nginx TLS endpoint (`https://your-domain`).

## Recommended cache rules

See [`cache-rules.json`](cache-rules.json) for a template matching SDD §10:

- **Cache** hashed static assets (`*.js`, `*.css`, fonts, images) — `Cache-Control: public, max-age=31536000, immutable` from origin
- **Bypass** `/api/*` and WebSocket upgrade paths
- **Bypass** `index.html` (SPA shell)

## Setup steps

1. Add site in Cloudflare; point DNS A/AAAA to origin IP.
2. SSL/TLS mode: **Full (strict)** with origin cert from [`scripts/ops/generate-dev-certs.sh`](../../scripts/ops/generate-dev-certs.sh) or Let's Encrypt.
3. Import cache rules from `cache-rules.json` (Rules → Cache Rules → Import).
4. Enable WAF managed rules for municipal dashboard origin.
5. Rate limit `POST /api/v1/routes` at edge (optional; API also rate-limits).

## WebSocket

Ensure **WebSockets** enabled in Cloudflare Network settings for `/api/v1/ws`.
