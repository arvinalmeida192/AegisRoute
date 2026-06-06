import type { SecretsProvider } from './SecretsProvider.js';

/** Load secrets from process.env (default). */
export class EnvSecretsProvider implements SecretsProvider {
  readonly name = 'env';

  async get(key: string): Promise<string | undefined> {
    return process.env[key];
  }

  async loadAll(): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v) out[k] = v;
    }
    return out;
  }
}
