import { createCacheStore } from '../cache/createCacheStore.js';
import { RouteOrchestrator } from '../orchestration/index.js';
import { RoutingAdapterBridge } from '../adapters/routing/adapter-bridge.js';
import { loadProviderConfig } from '../config/providers.js';
import { createRoutingAdapter } from '../providers/routing/index.js';
import { FallbackRouteProvider } from '../providers/routing/fallback-route-provider.js';
import { CacheService } from './CacheService/index.js';
import { EnvironmentalEnrichmentService } from '../environmental/EnvironmentalEnrichment.js';
import { createFRSClient } from '../scoring/HttpFRSClient.js';
import { createSSClient } from '../scoring/HttpSSClient.js';
import type { IRouteProvider } from './RouteService/index.js';

function createRouteProvider(): IRouteProvider | undefined {
  const config = loadProviderConfig();
  if (config.mockMode) return undefined;

  if (config.routingProvider === 'google-directions' && !config.googleMapsApiKey) {
    return undefined;
  }

  try {
    if (config.routingProvider === 'google-directions' && config.googleMapsApiKey) {
      return new RoutingAdapterBridge(createRoutingAdapter('google-directions'));
    }
    return new FallbackRouteProvider();
  } catch {
    return undefined;
  }
}

export function createOrchestrator(): RouteOrchestrator {
  const routeProvider = createRouteProvider();
  const cacheService = new CacheService(createCacheStore());
  const enrichmentService = new EnvironmentalEnrichmentService(cacheService);

  return new RouteOrchestrator({
    useCache: true,
    cacheService,
    routeService: routeProvider ? { provider: routeProvider } : {},
    scoringService: {
      frsClient: createFRSClient(),
      ssClient: createSSClient(),
      cacheService,
    },
    enrichmentService,
  });
}
