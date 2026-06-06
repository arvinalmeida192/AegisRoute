# Secrets management

AegisRoute loads secrets at API boot via [`apps/api/src/config/secrets/index.ts`](../../apps/api/src/config/secrets/index.ts).

## Default: environment variables

Set in `.env` or compose `environment:` block. Never commit secrets.

## Optional: HashiCorp Vault KV v2

```bash
export VAULT_ADDR=https://vault.example.com
export VAULT_TOKEN=s.xxxxx
export VAULT_PATH=secret/data/aegisroute
```

Vault data keys (same names as env):

- `DATABASE_URL`
- `OPENWEATHER_API_KEY`
- `SENDGRID_API_KEY`
- `GOOGLE_MAPS_API_KEY`

Env values **override** Vault when both are set.

## Firebase Admin credentials

- **Never** commit `configs/secrets/firebase-service-account.json` or paste private keys into the repo.
- Use `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` in server env (or a secret manager).
- If a service account JSON was ever shared outside a trusted environment, **rotate the key** in the Firebase console and revoke the old key immediately.

## Rotation checklist

1. Generate a new Firebase Admin key in the Firebase console.
2. Update staging secrets, deploy, verify `/api/v1/auth/me` and user endpoints.
3. Update production secrets and deploy.
4. Revoke the previous key in Firebase / secret store.

## Boot order

1. `hydrateSecretsFromProvider()` in [`apps/api/src/index.ts`](../../apps/api/src/index.ts)
2. `assertProductionEnvironment()`
3. Flood GIS + scoring sidecar validation
