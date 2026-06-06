// =============================================================
// apps/api/src/adapters/weather/open-meteo.adapter.ts
// AegisRoute — Open-Meteo adapter (fallback weather provider)
//
// API: https://api.open-meteo.com/v1/forecast
// No API key required.
// =============================================================

import { httpGet } from '../../lib/http/http-client.js';
import type { IWeatherAdapter } from '../../providers/weather/weather-provider.interface.js';
import type { LatLng } from '../../types/external/routing.js';
import type { NormalizedWeather, OpenMeteoResponse } from '../../types/external/weather.js';
import { makeValidationError } from '../../utils/errors/provider-error.js';
import { withRetry } from '../../utils/retry/retry.js';

const PROVIDER = 'open-meteo' as const;
const TIMEOUT_MS = 2_000;
const BASE_URL = 'https://api.open-meteo.com/v1/forecast';

export class OpenMeteoAdapter implements IWeatherAdapter {
  readonly providerName = PROVIDER;

  async fetchWeather(location: LatLng): Promise<NormalizedWeather> {
    const params = {
      latitude: location.lat,
      longitude: location.lng,
      current_weather: 'true',
      hourly: 'relativehumidity_2m,precipitation',
      forecast_days: '1',
      timezone: 'UTC',
    };

    const { data } = await withRetry(() =>
      httpGet<OpenMeteoResponse>(PROVIDER, BASE_URL, { timeoutMs: TIMEOUT_MS, params }),
    );

    if (data.error) {
      throw makeValidationError(PROVIDER, data.reason ?? 'Open-Meteo returned error=true');
    }

    if (!data.current_weather) {
      throw makeValidationError(PROVIDER, 'Missing current_weather in Open-Meteo response');
    }

    // Take the first hourly value as an approximation for current conditions
    const humidity = data.hourly?.relativehumidity_2m?.[0] ?? 0;
    const precipitation = data.hourly?.precipitation?.[0] ?? 0;

    return {
      rainfallMmHour: precipitation,
      humidityPct: humidity,
      temperatureC: data.current_weather.temperature,
      fetchedAt: new Date().toISOString(),
      provider: PROVIDER,
    };
  }
}

export function createOpenMeteoAdapter(): OpenMeteoAdapter {
  return new OpenMeteoAdapter();
}
