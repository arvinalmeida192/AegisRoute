// =============================================================
// apps/api/src/providers/routing/routing-provider.factory.ts
// AegisRoute — Routing provider factory
//
// Env vars:
//   ROUTING_PROVIDER=osrm|google-directions (default: osrm)
// =============================================================

import { createResilientOsrmAdapter } from '../../adapters/routing/resilient-osrm.adapter.js';
import { createGoogleDirectionsAdapter } from '../../adapters/routing/google-directions.adapter.js';
import type { IRoutingAdapter } from './routing-provider.interface.js';

export type RoutingProviderName = 'osrm' | 'google-directions';

export function createRoutingAdapter(
  provider?: RoutingProviderName,
): IRoutingAdapter {
  const selected = provider ?? (process.env['ROUTING_PROVIDER'] as RoutingProviderName) ?? 'osrm';

  switch (selected) {
    case 'osrm':
      return createResilientOsrmAdapter();
    case 'google-directions':
      return createGoogleDirectionsAdapter();
    default:
      throw new Error(`[config] Unknown ROUTING_PROVIDER="${selected}". Valid: osrm, google-directions`);
  }
}
