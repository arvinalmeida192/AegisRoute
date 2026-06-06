// =============================================================
// apps/api/src/tests/integrations/mock-providers.ts
// AegisRoute — Mock adapters for offline dev + CI
// =============================================================

import type { IRoutingAdapter, FetchRoutesOptions } from '../../providers/routing/routing-provider.interface.js';
import type { IWeatherAdapter } from '../../providers/weather/weather-provider.interface.js';
import type { IGeocodingAdapter } from '../../providers/geocoding/geocoding-provider.interface.js';
import type { LatLng, NormalizedRoute } from '../../types/external/routing.js';
import type { NormalizedWeather } from '../../types/external/weather.js';
import type { NormalizedGeocodingResult } from '../../types/external/geocoding.js';

export class MockRoutingAdapter implements IRoutingAdapter {
  readonly providerName = 'mock-routing';

  async fetchRoutes(
    origin: LatLng,
    destination: LatLng,
    _options: FetchRoutesOptions = {},
  ): Promise<NormalizedRoute[]> {
    return [
      {
        provider: this.providerName,
        geometry: [origin, destination],
        durationSeconds: 600,
        distanceMeters: 5000,
        segments: [
          {
            index: 0,
            coordinates: [origin, destination],
            distanceMeters: 5000,
            durationSeconds: 600,
            bearingDegrees: 0,
            providerMeta: {},
          },
        ],
      },
    ];
  }
}

export class MockWeatherAdapter implements IWeatherAdapter {
  readonly providerName = 'mock-weather';

  async fetchWeather(_location: LatLng): Promise<NormalizedWeather> {
    return {
      rainfallMmHour: 0,
      humidityPct: 60,
      temperatureC: 20,
      fetchedAt: new Date().toISOString(),
      provider: this.providerName,
    };
  }
}

export class MockGeocodingAdapter implements IGeocodingAdapter {
  readonly providerName = 'mock-geocoding';

  async forwardGeocode(_query: string): Promise<NormalizedGeocodingResult[]> {
    return [
      {
        displayName: 'Mock Location',
        coordinates: { lat: 0, lng: 0 },
        provider: this.providerName,
      },
    ];
  }

  async reverseGeocode(_location: LatLng): Promise<NormalizedGeocodingResult> {
    return {
      displayName: 'Mock Location',
      coordinates: _location,
      provider: this.providerName,
    };
  }
}

/** Returns true when MOCK_PROVIDERS=true env is set */
export function isMockMode(): boolean {
  return process.env['MOCK_PROVIDERS'] === 'true';
}
