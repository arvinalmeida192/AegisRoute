// =============================================================
// apps/api/src/adapters/weather/openweather.adapter.ts
// AegisRoute — OpenWeatherMap adapter (primary weather provider)
//
// API: https://openweathermap.org/current
// Env vars required:
//   OPENWEATHER_API_KEY
// =============================================================

import { httpGet } from '../../lib/http/http-client.js';
import type { IWeatherAdapter } from '../../providers/weather/weather-provider.interface.js';
import type { LatLng } from '../../types/external/routing.js';
import type { NormalizedWeather, OpenWeatherResponse } from '../../types/external/weather.js';
import { makeValidationError } from '../../utils/errors/provider-error.js';
import { withRetry } from '../../utils/retry/retry.js';

const PROVIDER = 'openweather' as const;
const TIMEOUT_MS = 2_000; // ≤ 2 s per SRS
const OWM_URL = 'https://api.openweathermap.org/data/2.5/weather';

const KELVIN_OFFSET = 273.15;

export interface OpenWeatherAdapterConfig {
  apiKey: string;
}

export class OpenWeatherAdapter implements IWeatherAdapter {
  readonly providerName = PROVIDER;
  private readonly apiKey: string;

  constructor(config: OpenWeatherAdapterConfig) {
    this.apiKey = config.apiKey;
  }

  async fetchWeather(location: LatLng): Promise<NormalizedWeather> {
    const params = {
      lat: location.lat,
      lon: location.lng,
      appid: this.apiKey,
      units: 'standard', // Kelvin; we convert ourselves for explicitness
    };

    const { data } = await withRetry(() =>
      httpGet<OpenWeatherResponse>(PROVIDER, OWM_URL, {
        timeoutMs: TIMEOUT_MS,
        params,
      }),
    );

    if (typeof data.cod === 'number' && data.cod !== 200) {
      throw makeValidationError(PROVIDER, data.message ?? `cod=${data.cod}`);
    }

    if (!data.main) {
      throw makeValidationError(PROVIDER, 'Missing "main" block in OWM response');
    }

    return {
      rainfallMmHour: data.rain?.['1h'] ?? 0,
      humidityPct: data.main.humidity,
      temperatureC: data.main.temp - KELVIN_OFFSET,
      fetchedAt: new Date().toISOString(),
      provider: PROVIDER,
    };
  }
}

export function createOpenWeatherAdapter(): OpenWeatherAdapter {
  const apiKey = process.env['OPENWEATHER_API_KEY'];
  if (!apiKey) {
    throw new Error('[config] OPENWEATHER_API_KEY is required');
  }
  return new OpenWeatherAdapter({ apiKey });
}
