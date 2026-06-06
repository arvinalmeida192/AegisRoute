import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ResilientOsrmAdapter } from '../../adapters/routing/resilient-osrm.adapter.js';
import { ProviderError } from '../../utils/errors/provider-error.js';
import type { LatLng } from '../../types/external/routing.js';

const ORIGIN: LatLng = { lat: 19.076, lng: 72.8777 };
const DEST: LatLng = { lat: 19.0896, lng: 72.8656 };

const OK_ROUTE = {
  code: 'Ok',
  routes: [
    {
      geometry: { type: 'LineString', coordinates: [[72.8777, 19.076], [72.8656, 19.0896]] },
      distance: 2500,
      duration: 600,
      legs: [
        {
          distance: 2500,
          duration: 600,
          steps: [
            {
              geometry: { type: 'LineString', coordinates: [[72.8777, 19.076], [72.8656, 19.0896]] },
              distance: 2500,
              duration: 600,
              maneuver: { bearing_after: 90 },
            },
          ],
        },
      ],
    },
  ],
  waypoints: [],
};

describe('ResilientOsrmAdapter', () => {
  beforeEach(() => {
    process.env['OSRM_BASE_URL'] = 'http://primary-osrm.test';
    process.env['OSRM_FALLBACK_URLS'] = 'http://fallback-osrm.test';
    process.env['OSRM_BUILTIN_MIRRORS'] = 'false';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env['OSRM_BASE_URL'];
    delete process.env['OSRM_FALLBACK_URLS'];
    delete process.env['OSRM_BUILTIN_MIRRORS'];
  });

  it('falls back to second mirror when primary returns HTTP 503', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => OK_ROUTE });

    vi.stubGlobal('fetch', fetch);

    const adapter = new ResilientOsrmAdapter();
    const routes = await adapter.fetchRoutes(ORIGIN, DEST);

    expect(routes).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(String(fetch.mock.calls[0]![0])).toContain('primary-osrm.test');
    expect(String(fetch.mock.calls[2]![0])).toContain('fallback-osrm.test');
  });

  it('does not retry mirrors on NoRoute validation failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ code: 'NoRoute', routes: [] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const adapter = new ResilientOsrmAdapter();
    await expect(adapter.fetchRoutes(ORIGIN, DEST)).rejects.toBeInstanceOf(ProviderError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
