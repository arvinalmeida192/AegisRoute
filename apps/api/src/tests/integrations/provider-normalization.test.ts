// =============================================================
// apps/api/src/tests/integrations/provider-normalization.test.ts
// AegisRoute — Provider integration test scaffolding
// =============================================================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { LatLng } from '../../types/external/routing.js';
import { OsrmAdapter } from '../../adapters/routing/osrm.adapter.js';
import { OpenWeatherAdapter } from '../../adapters/weather/openweather.adapter.js';
import { OpenMeteoAdapter } from '../../adapters/weather/open-meteo.adapter.js';
import { NominatimAdapter } from '../../adapters/geocoding/nominatim.adapter.js';
import { ProviderError } from '../../utils/errors/provider-error.js';
import { decodePolyline } from '../../lib/http/polyline.js';
import { withRetry } from '../../utils/retry/retry.js';

// Minimal encoded polyline for a 2-point segment
const ENCODED_2PT = '_p~iF~ps|U_ulLnnqC';

const ORIGIN: LatLng = { lat: 51.5074, lng: -0.1278 };
const DEST: LatLng = { lat: 48.8566, lng: 2.3522 };

// =============================================================
// Polyline decoder
// =============================================================

describe('decodePolyline', () => {
  it('decodes a known 2-point polyline', () => {
    const result = decodePolyline(ENCODED_2PT);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ lat: expect.any(Number), lng: expect.any(Number) });
  });

  it('returns empty array for empty string', () => {
    expect(decodePolyline('')).toHaveLength(0);
  });
});

// =============================================================
// Retry utility
// =============================================================

describe('withRetry', () => {
  it('returns immediately on success', async () => {
    const fn = vi.fn().mockResolvedValue('ok');
    const result = await withRetry(fn, { maxAttempts: 3 });
    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('retries on retryable ProviderError', async () => {
    const retryableErr = new ProviderError('network fail', {
      provider: 'osrm',
      retryable: true,
      isTimeout: false,
    });
    const fn = vi.fn()
      .mockRejectedValueOnce(retryableErr)
      .mockResolvedValue('recovered');

    const result = await withRetry(fn, { maxAttempts: 3, baseDelayMs: 0 });
    expect(result).toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('does NOT retry non-retryable ProviderError', async () => {
    const nonRetryable = new ProviderError('validation fail', {
      provider: 'osrm',
      retryable: false,
      isTimeout: false,
    });
    const fn = vi.fn().mockRejectedValue(nonRetryable);

    await expect(withRetry(fn, { maxAttempts: 3, baseDelayMs: 0 })).rejects.toThrow(nonRetryable);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('exhausts maxAttempts and throws last error', async () => {
    const err = new ProviderError('timeout', {
      provider: 'osrm',
      retryable: true,
      isTimeout: true,
    });
    const fn = vi.fn().mockRejectedValue(err);

    await expect(withRetry(fn, { maxAttempts: 2, baseDelayMs: 0 })).rejects.toThrow(err);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

// =============================================================
// OSRM adapter — mocked HTTP
// =============================================================

describe('OsrmAdapter', () => {
  let adapter: OsrmAdapter;

  beforeEach(() => {
    adapter = new OsrmAdapter({ baseUrl: 'http://mock-osrm' });
  });

  it('normalizes a valid OSRM response', async () => {
    const mockResponse = {
      code: 'Ok',
      routes: [
        {
          geometry: { type: 'LineString', coordinates: [[-0.1278, 51.5074], [2.3522, 48.8566]] },
          distance: 450_000,
          duration: 16_200,
          legs: [
            {
              distance: 450_000,
              duration: 16_200,
              steps: [
                {
                  geometry: { type: 'LineString', coordinates: [[-0.1278, 51.5074], [2.3522, 48.8566]] },
                  distance: 450_000,
                  duration: 16_200,
                  maneuver: { bearing_after: 135 },
                },
              ],
            },
          ],
        },
      ],
      waypoints: [],
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockResponse,
    }));

    const routes = await adapter.fetchRoutes(ORIGIN, DEST);
    expect(routes).toHaveLength(1);
    const [route] = routes;
    expect(route!.provider).toBe('osrm');
    expect(route!.distanceMeters).toBe(450_000);
    expect(route!.durationSeconds).toBe(16_200);
    expect(route!.geometry).toHaveLength(2);
    expect(route!.segments).toHaveLength(1);
    expect(route!.segments[0]!.bearingDegrees).toBe(135);
    vi.unstubAllGlobals();
  });

  it('throws ProviderError on OSRM code != Ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ code: 'NoRoute', routes: [] }),
    }));

    await expect(adapter.fetchRoutes(ORIGIN, DEST)).rejects.toBeInstanceOf(ProviderError);
    vi.unstubAllGlobals();
  });

  it('throws ProviderError on invalid coordinates (empty routes)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ code: 'Ok', routes: [], waypoints: [] }),
    }));

    await expect(adapter.fetchRoutes(ORIGIN, DEST)).rejects.toBeInstanceOf(ProviderError);
    vi.unstubAllGlobals();
  });
});

// =============================================================
// OpenWeather adapter — mocked HTTP
// =============================================================

describe('OpenWeatherAdapter', () => {
  let adapter: OpenWeatherAdapter;

  beforeEach(() => {
    adapter = new OpenWeatherAdapter({ apiKey: 'test-key' });
  });

  it('normalizes a valid OWM response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        main: { temp: 300.15, humidity: 72 },
        rain: { '1h': 1.5 },
        dt: Date.now() / 1000,
        cod: 200,
      }),
    }));

    const result = await adapter.fetchWeather(ORIGIN);
    expect(result.provider).toBe('openweather');
    expect(result.temperatureC).toBeCloseTo(27, 0);
    expect(result.humidityPct).toBe(72);
    expect(result.rainfallMmHour).toBe(1.5);
    vi.unstubAllGlobals();
  });

  it('defaults rainfall to 0 when rain block absent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        main: { temp: 290, humidity: 50 },
        dt: Date.now() / 1000,
        cod: 200,
      }),
    }));

    const result = await adapter.fetchWeather(ORIGIN);
    expect(result.rainfallMmHour).toBe(0);
    vi.unstubAllGlobals();
  });
});

// =============================================================
// Weather failover: OpenWeather → Open-Meteo
// =============================================================

describe('Weather failover', () => {
  it('falls back to Open-Meteo when OpenWeather fails', async () => {
    const primary = new OpenWeatherAdapter({ apiKey: 'bad-key' });
    const fallback = new OpenMeteoAdapter();

    vi.spyOn(primary, 'fetchWeather').mockRejectedValue(
      new ProviderError('upstream 401', { provider: 'openweather', retryable: false, isTimeout: false }),
    );

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        current_weather: { temperature: 22, windspeed: 10, weathercode: 1 },
        hourly: {
          time: ['2024-01-01T00:00'],
          relativehumidity_2m: [65],
          precipitation: [0.2],
        },
      }),
    }));

    let result;
    try {
      result = await primary.fetchWeather(ORIGIN);
    } catch {
      result = await fallback.fetchWeather(ORIGIN);
    }

    expect(result.provider).toBe('open-meteo');
    expect(result.temperatureC).toBe(22);
    vi.unstubAllGlobals();
  });
});

// =============================================================
// Nominatim adapter — mocked HTTP
// =============================================================

describe('NominatimAdapter', () => {
  let adapter: NominatimAdapter;

  beforeEach(() => {
    adapter = new NominatimAdapter({ baseUrl: 'http://mock-nominatim' });
  });

  it('normalizes forward geocoding results', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          place_id: 1,
          display_name: 'London, England',
          lat: '51.5074',
          lon: '-0.1278',
          boundingbox: ['51.2867', '51.6918', '-0.5104', '0.3340'],
        },
      ],
    }));

    const results = await adapter.forwardGeocode('London');
    expect(results).toHaveLength(1);
    expect(results[0]!.provider).toBe('nominatim');
    expect(results[0]!.coordinates).toMatchObject({ lat: 51.5074, lng: -0.1278 });
    expect(results[0]!.boundingBox).toHaveLength(4);
    vi.unstubAllGlobals();
  });

  it('normalizes reverse geocoding result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        place_id: 2,
        display_name: 'Eiffel Tower, Paris',
        lat: '48.8584',
        lon: '2.2945',
      }),
    }));

    const result = await adapter.reverseGeocode({ lat: 48.8584, lng: 2.2945 });
    expect(result.displayName).toBe('Eiffel Tower, Paris');
    vi.unstubAllGlobals();
  });
});
