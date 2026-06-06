import { SECRET_KEYS, type SecretKey, type SecretsProvider } from './SecretsProvider.js';
import { EnvSecretsProvider } from './EnvSecretsProvider.js';
import { createVaultProviderFromEnv } from './VaultSecretsProvider.js';
import { logger } from '../../observability/logger.js';

let activeProvider: SecretsProvider = new EnvSecretsProvider();

export function getSecretsProvider(): SecretsProvider {
  return activeProvider;
}

/** Hydrate process.env from Vault when configured; env values take precedence. */
export async function hydrateSecretsFromProvider(): Promise<void> {
  const vault = createVaultProviderFromEnv();
  if (!vault) {
    activeProvider = new EnvSecretsProvider();
    return;
  }

  try {
    const secrets = await vault.loadAll();
    for (const key of SECRET_KEYS) {
      const value = secrets[key as SecretKey];
      if (value && !process.env[key]) {
        process.env[key] = value;
      }
    }
    activeProvider = vault;
    logger.info('secrets_loaded', { provider: 'vault', keys: SECRET_KEYS.filter((k) => secrets[k]) });
  } catch (err) {
    logger.warn('vault_secrets_fallback', {
      error: err instanceof Error ? err.message : String(err),
    });
    activeProvider = new EnvSecretsProvider();
  }
}
