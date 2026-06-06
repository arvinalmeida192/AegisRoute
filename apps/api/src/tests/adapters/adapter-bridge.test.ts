import { describe, expect, it } from 'vitest';

import { RoutingAdapterBridge } from '../../adapters/routing/adapter-bridge.js';
import { OsrmAdapter } from '../../adapters/routing/osrm.adapter.js';
import type { InternalRouteRequest } from '../../types/internal/index.js';

const ORIGIN = { lat: 19.076, lng: 72.8777 };
const DESTINATION = { lat: 19.112, lng: 72.904 };

function makeRequest(maxRoutes: number): InternalRouteRequest {
  return {
    requestId: 'req-bridge-test',
    origin: ORIGIN,
    destination: DESTINATION,
    mode: 'balanced',
    transportProfile: 'driving',
    datetime: new Date(),
    options: { maxRoutes, avoidHighways: false },
  };
}

describe('RoutingAdapterBridge', () => {
  it('returns requested number of distinct routes from OSRM', async () => {
    const bridge = new RoutingAdapterBridge(
      new OsrmAdapter({ baseUrl: 'http://router.project-osrm.org', timeoutMs: 15000 }),
    );

    const routes = await bridge.fetchRoutes(makeRequest(3));
    expect(routes).toHaveLength(3);
    expect(new Set(routes.map((r) => r.distanceM)).size).toBeGreaterThan(1);
  }, 30_000);
});
