// =============================================================
// apps/api/src/adapters/routing/adapter-bridge.ts
// Bridges IRoutingAdapter → IRouteProvider with mandatory route count.
// =============================================================

import type { IRoutingAdapter, FetchRoutesOptions } from '../../providers/routing/routing-provider.interface.js';
import type { IRouteProvider } from '../../services/RouteService/index.js';
import type { RawProviderRoute, InternalRouteRequest, GeoLineString } from '../../types/internal/index.js';
import { expandToMaxRoutes } from './route-candidate-utils.js';

export class RoutingAdapterBridge implements IRouteProvider {
  constructor(private readonly adapter: IRoutingAdapter) {}

  async fetchRoutes(request: InternalRouteRequest): Promise<RawProviderRoute[]> {
    const profile = mapTransportToOsrmProfile(request.transportProfile);
    const maxRoutes = Math.max(1, request.options.maxRoutes ?? 1);

    const normalizedRoutes = await expandToMaxRoutes(
      (via) => {
        const fetchOptions: FetchRoutesOptions = {
          profile,
          alternatives: maxRoutes > 1 && !via,
        };
        if (via) fetchOptions.via = [via];
        return this.adapter.fetchRoutes(request.origin, request.destination, fetchOptions);
      },
      request.origin,
      request.destination,
      maxRoutes,
    );

    return normalizedRoutes.map((route): RawProviderRoute => {
      const geometry: GeoLineString = {
        type: 'LineString',
        coordinates: route.geometry.map((p) => [p.lng, p.lat] as [number, number]),
      };
      return {
        providerRouteId: `${route.provider}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        provider: route.provider,
        geometry,
        durationS: route.durationSeconds,
        distanceM: route.distanceMeters,
      };
    });
  }
}

function mapTransportToOsrmProfile(
  transport: InternalRouteRequest['transportProfile'],
): 'driving' | 'cycling' | 'walking' {
  switch (transport) {
    case 'walking':
    case 'transit':
      return 'walking';
    case 'cycling':
      return 'cycling';
    default:
      return 'driving';
  }
}
