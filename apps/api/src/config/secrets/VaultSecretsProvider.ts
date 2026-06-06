import type { SecretsProvider } from './SecretsProvider.js';

interface VaultKvResponse {
  data?: { data?: Record<string, string> };
}

/** HashiCorp Vault KV v2 secrets provider. */
export class VaultSecretsProvider implements SecretsProvider {
  readonly name = 'vault';
  private cache: Record<string, string> | null = null;

  constructor(
    private readonly addr: string,
    private readonly token: string,
    private readonly path: string,
  ) {}

  async loadAll(): Promise<Record<string, string>> {
    if (this.cache) return this.cache;

    const url = `${this.addr.replace(/\/$/, '')}/v1/${this.path.replace(/^\//, '')}`;
    const res = await fetch(url, {
      headers: { 'X-Vault-Token': this.token },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      throw new Error(`Vault KV read failed: HTTP ${res.status}`);
    }

    const body = (await res.json()) as VaultKvResponse;
    this.cache = body.data?.data ?? {};
    return this.cache;
  }

  async get(key: string): Promise<string | undefined> {
    const all = await this.loadAll();
    return all[key];
  }
}

export function createVaultProviderFromEnv(): VaultSecretsProvider | null {
  const addr = process.env['VAULT_ADDR'];
  const token = process.env['VAULT_TOKEN'];
  const path = process.env['VAULT_PATH'] ?? 'secret/data/aegisroute';
  if (!addr || !token) return null;
  return new VaultSecretsProvider(addr, token, path);
}
