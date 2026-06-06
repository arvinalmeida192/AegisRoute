// Resilient OSRM — tries multiple mirrors before failing (SDD §8.1)

import type { IRoutingAdapter, FetchRoutesOptions } from '../../providers/routing/routing-provider.interface.js';
import type { LatLng, NormalizedRoute } from '../../types/external/routing.js';
import { ProviderError, isRetryableProviderError } from '../../utils/errors/provider-error.js';
import { withRetry } from '../../utils/retry/retry.js';
import { loadProviderConfig } from '../../config/providers.js';
import { OsrmAdapter } from './osrm.adapter.js';
import { resolveOsrmEndpoints, type OsrmProfile } from './osrm-endpoints.js';

export class ResilientOsrmAdapter implements IRoutingAdapter {
  readonly providerName = 'osrm' as const;

  async fetchRoutes(
    origin: LatLng,
    destination: LatLng,
    options: FetchRoutesOptions = {},
  ): Promise<NormalizedRoute[]> {
    const profile = (options.profile ?? 'driving') as OsrmProfile;
    const endpoints = resolveOsrmEndpoints(profile);
    const timeoutMs = loadProviderConfig().osrmTimeoutMs;
    const attemptsPerEndpoint = endpoints.length > 1 ? 2 : 3;

    let lastErr: unknown;

    for (let i = 0; i < endpoints.length; i++) {
      const baseUrl = endpoints[i]!;
      const adapter = new OsrmAdapter({ baseUrl, timeoutMs });

      try {
        return await withRetry(
          () => adapter.fetchRoutes(origin, destination, options),
          {
            maxAttempts: attemptsPerEndpoint,
            baseDelayMs: 400,
            maxDelayMs: 3_000,
          },
        );
      } catch (err) {
        lastErr = err;
        // Definitive routing failures (NoRoute, bad coords) won't succeed on another mirror
        if (err instanceof ProviderError && !isRetryableProviderError(err)) {
          throw err;
        }
        // Try next mirror
        if (i < endpoints.length - 1) continue;
      }
    }

    throw lastErr instanceof Error
      ? lastErr
      : new ProviderError('All OSRM endpoints failed', {
          provider: 'osrm',
          retryable: false,
          isTimeout: false,
        });
  }
}

export function createResilientOsrmAdapter(): ResilientOsrmAdapter {
  return new ResilientOsrmAdapter();
}
