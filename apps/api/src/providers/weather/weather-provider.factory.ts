// =============================================================
// apps/api/src/providers/weather/weather-provider.factory.ts
// AegisRoute — Weather provider factory + failover
//
// Env vars:
//   WEATHER_PROVIDER=openweather|open-meteo (default: openweather)
// =============================================================

import { createOpenWeatherAdapter } from '../../adapters/weather/openweather.adapter.js';
import { createOpenMeteoAdapter } from '../../adapters/weather/open-meteo.adapter.js';
import type { IWeatherAdapter } from './weather-provider.interface.js';
import type { LatLng } from '../../types/external/routing.js';
import type { NormalizedWeather } from '../../types/external/weather.js';
import { ProviderError } from '../../utils/errors/provider-error.js';

export type WeatherProviderName = 'openweather' | 'open-meteo';

export function createWeatherAdapter(
  provider?: WeatherProviderName,
): IWeatherAdapter {
  const selected = provider ?? (process.env['WEATHER_PROVIDER'] as WeatherProviderName) ?? 'openweather';

  switch (selected) {
    case 'openweather':
      return createOpenWeatherAdapter();
    case 'open-meteo':
      return createOpenMeteoAdapter();
    default:
      throw new Error(`[config] Unknown WEATHER_PROVIDER="${selected}". Valid: openweather, open-meteo`);
  }
}

/**
 * Fetch weather with automatic fallback to Open-Meteo if primary fails.
 * Used by the routing engine — not exposed externally.
 */
export async function fetchWeatherWithFallback(
  location: LatLng,
): Promise<NormalizedWeather> {
  const primary = createWeatherAdapter();

  try {
    return await primary.fetchWeather(location);
  } catch (err) {
    if (err instanceof ProviderError && primary.providerName !== 'open-meteo') {
      const fallback = createOpenMeteoAdapter();
      return fallback.fetchWeather(location);
    }
    throw err;
  }
}
