// =============================================================
// apps/api/src/routes/weather.router.ts
// =============================================================

import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';
import { createOpenMeteoAdapter } from '../adapters/weather/open-meteo.adapter.js';
import { fetchWeatherWithFallback } from '../providers/weather/index.js';
import { validateQuery } from '../middleware/validateQuery.js';
import { sendWithEtag } from '../middleware/etag.js';
import { CacheManager } from '../cache/CacheManager.js';
import { createCacheStore } from '../cache/createCacheStore.js';
import { CACHE_TTL, weatherCacheKey } from '../cache/index.js';
import { weatherQuerySchema } from '../validation/routeRequest.schema.js';
import type { LatLng } from '../types/internal/index.js';
import type { NormalizedWeather } from '../types/external/weather.js';
import { AegisError } from '../types/internal/index.js';

const router: IRouter = Router();
const weatherCache = new CacheManager(createCacheStore());

async function fetchWeather(location: LatLng): Promise<NormalizedWeather> {
  if (process.env['OPENWEATHER_API_KEY']) {
    return fetchWeatherWithFallback(location);
  }
  return createOpenMeteoAdapter().fetchWeather(location);
}

router.get('/', validateQuery(weatherQuerySchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { lat, lng } = req.query as unknown as { lat: number; lng: number };
    const location: LatLng = { lat, lng };
    const cacheKey = weatherCacheKey(lat, lng, new Date().toISOString());
    const weather = await weatherCache.getStaleWhileRevalidate({
      key: cacheKey,
      ttlSeconds: CACHE_TTL['weather']!,
      staleTtlSeconds: CACHE_TTL['weather']! * 2,
      fetcher: () => fetchWeather(location),
    });

    const body = {
      data: {
        rainfall_mm_h: weather.rainfallMmHour,
        humidity_pct: weather.humidityPct,
        temperature_c: weather.temperatureC,
        fetched_at: weather.fetchedAt,
        location: { lat, lng },
        provider: weather.provider,
      },
    };

    return sendWithEtag(req, res, body, CACHE_TTL['weather']!);
  } catch (err) {
    if (err instanceof Error && err.message.includes('provider')) {
      return next(new AegisError('provider-unavailable', 'Weather provider unavailable', 502));
    }
    return next(err);
  }
});

export { router as weatherRouter };
