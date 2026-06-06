// =============================================================
// Open-Meteo hourly forecast adapter (predictive FRS)
// =============================================================

import { httpGet } from '../../lib/http/http-client.js';
import type { LatLng } from '../../types/external/routing.js';
import { makeValidationError } from '../../utils/errors/provider-error.js';
import { withRetry } from '../../utils/retry/retry.js';
import { loadPredictionConfig } from '../../config/prediction.js';

const PROVIDER = 'open-meteo' as const;
const TIMEOUT_MS = 3_000;
const BASE_URL = 'https://api.open-meteo.com/v1/forecast';

export interface HourlyForecastSeries {
  times: Date[];
  precipitationMm: number[];
  precipitationProbabilityPct: number[];
  humidityPct: number[];
  fetchedAt: string;
  provider: string;
}

export interface ForecastSample {
  precipitationMmHr: number;
  precipitationProbabilityPct: number;
  humidityPct: number;
  forecastClamped: boolean;
}

interface OpenMeteoForecastResponse {
  hourly?: {
    time: string[];
    precipitation?: number[];
    precipitation_probability?: number[];
    relativehumidity_2m?: number[];
  };
  error?: boolean;
  reason?: string;
}

function roundCoord(v: number): string {
  return v.toFixed(3);
}

export function forecastLocationKey(location: LatLng): string {
  return `${roundCoord(location.lat)},${roundCoord(location.lng)}`;
}

export class OpenMeteoForecastAdapter {
  async fetchHourlyForecast(location: LatLng): Promise<HourlyForecastSeries> {
    const config = loadPredictionConfig();
    const params = {
      latitude: location.lat,
      longitude: location.lng,
      hourly: 'precipitation,precipitation_probability,relativehumidity_2m',
      forecast_hours: String(config.forecastHorizonH),
      timezone: 'UTC',
    };

    const { data } = await withRetry(() =>
      httpGet<OpenMeteoForecastResponse>(PROVIDER, BASE_URL, {
        timeoutMs: TIMEOUT_MS,
        params,
      }),
    );

    if (data.error) {
      throw makeValidationError(PROVIDER, data.reason ?? 'Open-Meteo forecast error');
    }

    const hourly = data.hourly;
    if (!hourly?.time?.length) {
      throw makeValidationError(PROVIDER, 'Missing hourly forecast data');
    }

    return {
      times: hourly.time.map((t) => new Date(t)),
      precipitationMm: hourly.precipitation ?? hourly.time.map(() => 0),
      precipitationProbabilityPct: hourly.precipitation_probability ?? hourly.time.map(() => 0),
      humidityPct: hourly.relativehumidity_2m ?? hourly.time.map(() => 0),
      fetchedAt: new Date().toISOString(),
      provider: PROVIDER,
    };
  }
}

function lerp(a: number, b: number, frac: number): number {
  return a + (b - a) * frac;
}

function coerceDate(value: Date | string | number): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Redis/JSON cache stores `times` as ISO strings — restore Date objects before sampling */
export function normalizeHourlyForecastSeries(
  series: HourlyForecastSeries,
): HourlyForecastSeries {
  return {
    ...series,
    times: series.times.map(coerceDate),
  };
}

/** Interpolate forecast fields at arbitrary UTC instant */
export function sampleForecastAt(
  series: HourlyForecastSeries,
  at: Date | string,
): ForecastSample {
  const normalized = normalizeHourlyForecastSeries(series);
  const instant = coerceDate(at);
  const times = normalized.times;
  if (times.length === 0) {
    return {
      precipitationMmHr: 0,
      precipitationProbabilityPct: 0,
      humidityPct: 0,
      forecastClamped: true,
    };
  }

  const tMs = instant.getTime();
  const firstMs = times[0]!.getTime();
  const lastMs = times[times.length - 1]!.getTime();

  if (tMs <= firstMs) {
    return {
      precipitationMmHr: normalized.precipitationMm[0] ?? 0,
      precipitationProbabilityPct: normalized.precipitationProbabilityPct[0] ?? 0,
      humidityPct: normalized.humidityPct[0] ?? 0,
      forecastClamped: false,
    };
  }

  if (tMs >= lastMs) {
    const last = times.length - 1;
    return {
      precipitationMmHr: normalized.precipitationMm[last] ?? 0,
      precipitationProbabilityPct: normalized.precipitationProbabilityPct[last] ?? 0,
      humidityPct: normalized.humidityPct[last] ?? 0,
      forecastClamped: true,
    };
  }

  const elapsedH = (tMs - firstMs) / 3_600_000;
  const idx = Math.floor(elapsedH);
  const frac = elapsedH - idx;
  const next = Math.min(idx + 1, times.length - 1);

  return {
    precipitationMmHr: lerp(normalized.precipitationMm[idx] ?? 0, normalized.precipitationMm[next] ?? 0, frac),
    precipitationProbabilityPct: lerp(
      normalized.precipitationProbabilityPct[idx] ?? 0,
      normalized.precipitationProbabilityPct[next] ?? 0,
      frac,
    ),
    humidityPct: lerp(normalized.humidityPct[idx] ?? 0, normalized.humidityPct[next] ?? 0, frac),
    forecastClamped: false,
  };
}

/** Sum precipitation mm over lookback window ending at `at` */
export function antecedentSaturationIndex(
  series: HourlyForecastSeries,
  at: Date | string,
  lookbackHours: number,
  capacityMm: number,
): number {
  const normalized = normalizeHourlyForecastSeries(series);
  const endMs = coerceDate(at).getTime();
  const startMs = endMs - lookbackHours * 3_600_000;
  let totalMm = 0;

  for (let i = 0; i < normalized.times.length; i++) {
    const t = normalized.times[i]!.getTime();
    if (t > endMs) break;
    if (t >= startMs) {
      totalMm += normalized.precipitationMm[i] ?? 0;
    }
  }

  return Math.min(1, Math.max(0, totalMm / Math.max(capacityMm, 1)));
}

export function nowcastWeight(
  departureTime: Date | string,
  at: Date | string,
  tauSeconds: number,
): number {
  const deltaS = Math.max(0, (coerceDate(at).getTime() - coerceDate(departureTime).getTime()) / 1000);
  return Math.exp(-deltaS / tauSeconds);
}

let sharedAdapter: OpenMeteoForecastAdapter | null = null;

export function createOpenMeteoForecastAdapter(): OpenMeteoForecastAdapter {
  if (!sharedAdapter) sharedAdapter = new OpenMeteoForecastAdapter();
  return sharedAdapter;
}
