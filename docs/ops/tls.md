# TLS termination

## Local development

```bash
./scripts/ops/generate-dev-certs.sh
docker compose up nginx
```

Certs are written to `infra/nginx/certs/` and mounted into nginx. HTTPS on port **443**; HTTP on port **80** (no forced redirect for local dev).

## Production

1. Obtain certificates (Let's Encrypt certbot, your CA, or Cloudflare origin cert).
2. Place `fullchain.pem` and `privkey.pem` in `infra/nginx/certs/` (gitignored).
3. Nginx loads TLS via [`infra/nginx/conf.d/app-tls.conf`](../../infra/nginx/conf.d/app-tls.conf) when certs are present.
4. HTTP→HTTPS redirect is configured in `app.conf` — **nginx will fail** until certs exist; use HTTP-only for local prod-like testing or generate dev certs first.
5. Renew certs before expiry (certbot timer or your CA process).

```bash
# Example: copy issued certs into the mount path
cp /etc/letsencrypt/live/your-domain/fullchain.pem infra/nginx/certs/
cp /etc/letsencrypt/live/your-domain/privkey.pem infra/nginx/certs/
docker compose restart nginx
```

## Cloudflare

Use **Full (strict)** mode; origin serves TLS via nginx. See [`infra/cloudflare/README.md`](../../infra/cloudflare/README.md).
