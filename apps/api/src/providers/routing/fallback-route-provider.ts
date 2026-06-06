// =============================================================
// FallbackRouteProvider — OSRM primary, Google Directions fallback
// SDD §8.1 / contracts/external-apis.md §1.1
// =============================================================

import type { IRouteProvider } from '../../services/RouteService/index.js';
import type { InternalRouteRequest, RawProviderRoute } from '../../types/internal/index.js';
import { RoutingAdapterBridge } from '../../adapters/routing/adapter-bridge.js';
import { ProviderError } from '../../utils/errors/provider-error.js';
import { createRoutingAdapter } from './routing-provider.factory.js';

export class FallbackRouteProvider implements IRouteProvider {
  private readonly primary: IRouteProvider;
  private readonly fallback: IRouteProvider | null;

  constructor(primary?: IRouteProvider, fallback?: IRouteProvider | null) {
    this.primary = primary ?? new RoutingAdapterBridge(createRoutingAdapter('osrm'));
    this.fallback =
      fallback === undefined
        ? createGoogleFallback()
        : fallback;
  }

  async fetchRoutes(request: InternalRouteRequest): Promise<RawProviderRoute[]> {
    try {
      return await this.primary.fetchRoutes(request);
    } catch (primaryErr) {
      if (!this.fallback) {
        throw enrichRoutingError(primaryErr);
      }
      try {
        return await this.fallback.fetchRoutes(request);
      } catch (fallbackErr) {
        throw enrichRoutingError(primaryErr, fallbackErr);
      }
    }
  }
}

function enrichRoutingError(primary: unknown, fallback?: unknown): Error {
  const primaryMsg = primary instanceof Error ? primary.message : String(primary);
  const fallbackMsg =
    fallback instanceof Error ? fallback.message : fallback !== undefined ? String(fallback) : null;

  const detail = fallbackMsg
    ? `OSRM mirrors exhausted (${primaryMsg}); Google fallback failed (${fallbackMsg})`
    : `OSRM routing failed after mirror retries (${primaryMsg})`;

  if (primary instanceof ProviderError) return primary;

  return new ProviderError(detail, {
    provider: 'osrm',
    retryable: false,
    isTimeout: false,
  });
}

function createGoogleFallback(): IRouteProvider | null {
  if (!process.env['GOOGLE_MAPS_API_KEY']) return null;
  try {
    return new RoutingAdapterBridge(createRoutingAdapter('google-directions'));
  } catch {
    return null;
  }
}
