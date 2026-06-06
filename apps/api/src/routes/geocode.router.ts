// =============================================================
// SDD §8 — Geocoding (Nominatim) for address search
// =============================================================

import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';

import { ResilientGeocodingAdapter } from '../adapters/geocoding/resilient-geocoding.adapter.js';
import { createGeocodingAdapter } from '../providers/geocoding/geocoding-provider.factory.js';
import { CacheManager } from '../cache/CacheManager.js';
import { createCacheStore } from '../cache/createCacheStore.js';
import { CACHE_TTL, geocodeCacheKey } from '../cache/index.js';
import { validateQuery } from '../middleware/validateQuery.js';
import { ProviderError } from '../utils/errors/provider-error.js';
import { sendProblem, problemFromRequest } from '../utils/problemJson.js';

const router: IRouter = Router();
const geocodeCache = new CacheManager(createCacheStore());
const geocodingAdapter = createGeocodingAdapter();

interface GeocodeResultDto {
  label: string;
  lat: number;
  lng: number;
  provider: string;
}

const forwardSchema = z.object({
  q: z.string().min(2).max(200),
  limit: z.coerce.number().int().min(1).max(10).optional().default(5),
});

const reverseSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

router.get('/', validateQuery(forwardSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { q, limit } = req.query as unknown as z.infer<typeof forwardSchema>;
    const cacheKey = geocodeCacheKey(q, limit);
    const { value: results, fromCache } = await geocodeCache.getOrFetch({
      key: cacheKey,
      ttlSeconds: CACHE_TTL['geocode'] ?? 3600,
      fetcher: async (): Promise<GeocodeResultDto[]> => {
        const raw = await geocodingAdapter.forwardGeocode(q);
        return raw.slice(0, limit).map((r) => ({
          label: r.displayName,
          lat: r.coordinates.lat,
          lng: r.coordinates.lng,
          provider: r.provider,
        }));
      },
    });
    const degraded =
      !fromCache &&
      geocodingAdapter instanceof ResilientGeocodingAdapter &&
      geocodingAdapter.didUseFallback();

    if (fromCache) {
      res.set('X-Geocode-Cache', 'hit');
    }

    return res.json({
      query: q,
      results,
      ...(degraded ? { meta: { degraded: true, provider: 'fixture' } } : {}),
    });
  } catch (err) {
    if (err instanceof ProviderError) {
      return sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/provider-unavailable',
        title: 'provider-unavailable',
        detail: err.message,
        status: 502,
      }));
    }
    return next(err);
  }
});

router.get('/reverse', validateQuery(reverseSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { lat, lng } = req.query as unknown as z.infer<typeof reverseSchema>;
    const result = await geocodingAdapter.reverseGeocode({ lat, lng });
    const degraded = geocodingAdapter instanceof ResilientGeocodingAdapter && geocodingAdapter.didUseFallback();

    return res.json({
      label: result.displayName,
      lat: result.coordinates.lat,
      lng: result.coordinates.lng,
      provider: result.provider,
      ...(degraded ? { meta: { degraded: true, provider: 'fixture' } } : {}),
    });
  } catch (err) {
    return next(err);
  }
});

export { router as geocodeRouter };
