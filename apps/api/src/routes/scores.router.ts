import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';

import { createCacheStore } from '../cache/createCacheStore.js';
import { ScoreRepository } from '../db/repositories/ScoreRepository.js';
import { routeStore } from '../services/RouteStore.js';
import { CacheService } from '../services/CacheService/index.js';
import { validateParams } from '../middleware/validate.js';
import { sendProblem, problemFromRequest } from '../utils/problemJson.js';
import { dbTierToApiTier } from '../utils/tierMapper.js';

const router: IRouter = Router();
const scores = new ScoreRepository();
const scoreCache = new CacheService(createCacheStore());

const segmentIdParamsSchema = z.object({
  id: z.string().uuid(),
});

function parseWeatherSnapshot(raw: unknown): Record<string, unknown> | null {
  if (raw == null) return null;
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

function buildWeatherContext(
  rainfallMmHr: number | null,
  snapshot: Record<string, unknown> | null,
): Record<string, unknown> {
  if (snapshot && Object.keys(snapshot).length > 0) {
    return snapshot;
  }
  return {
    rainfall_mm_hr: rainfallMmHr ?? 0,
    provider: 'unknown',
    fetched_at: new Date().toISOString(),
  };
}

function formatFrsResponse(normalized: number, tier: string, extras?: {
  rainfallMmHr?: number | null;
  floodOverlapPct?: number | null;
}) {
  return {
    frs: normalized * 100,
    frs_normalized: normalized,
    value: normalized * 100,
    tier: dbTierToApiTier(tier),
    ...extras,
  };
}

router.get('/segment/:id', validateParams(segmentIdParamsSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id: segmentId } = req.params as z.infer<typeof segmentIdParamsSchema>;

    const cached = await scoreCache.getScore<{
      frs: { value: number; tier: string; rainfallMmHr?: number | null; floodOverlapPct?: number | null };
      ss: { value: number; canopyPct: number; shadowPct: number };
      scoredAt: string;
    }>(segmentId, new Date());

    if (cached) {
      const frsNorm = cached.frs.value;
      return res
        .set('X-Score-Computed-At', cached.scoredAt)
        .json({
          data: {
            segmentId,
            frs: formatFrsResponse(frsNorm, cached.frs.tier, {
              rainfallMmHr: cached.frs.rainfallMmHr ?? null,
              floodOverlapPct: cached.frs.floodOverlapPct ?? null,
            }),
            ss: {
              ss: cached.ss.value,
              value: cached.ss.value,
              canopyPct: cached.ss.canopyPct,
              shadowPct: cached.ss.shadowPct,
            },
            weather: { rainfall_mm_h: cached.frs.rainfallMmHr ?? 0, fetched_at: cached.scoredAt },
            scoredAt: cached.scoredAt,
          },
        });
    }

    const stored = routeStore.getBySegmentId?.(segmentId);
    if (stored) {
      const scoredAt = new Date().toISOString();
      return res
        .set('X-Score-Computed-At', scoredAt)
        .json({
          data: {
            segmentId,
            frs: stored.frs,
            ss: stored.ss,
            weather: buildWeatherContext(null, null),
            scoredAt,
          },
        });
    }

    const [flood, shade] = await Promise.all([
      scores.getLatestFloodScore(segmentId),
      scores.getLatestShadeScore(segmentId),
    ]);

    if (!flood && !shade) {
      return sendProblem(res, problemFromRequest(req, {
        type: 'https://aegisroute.dev/errors/not-found',
        title: 'not-found',
        status: 404,
        detail: 'No scores found for segment',
      }));
    }

    const scoredAt = (flood?.scored_at ?? shade?.scored_at ?? new Date()).toISOString();
    const weatherSnapshot = parseWeatherSnapshot(flood?.weather_snapshot);

    return res
      .set('X-Score-Computed-At', scoredAt)
      .json({
        data: {
          segmentId,
          frs: flood
            ? formatFrsResponse(Number(flood.frs_value), flood.tier, {
                rainfallMmHr: flood.rainfall_mm_hr != null ? Number(flood.rainfall_mm_hr) : null,
                floodOverlapPct: flood.flood_overlap_pct != null ? Number(flood.flood_overlap_pct) : null,
              })
            : null,
          ss: shade
            ? {
                ss: Number(shade.ss_value),
                value: Number(shade.ss_value),
                canopyPct: Number(shade.canopy_pct),
                shadowPct: Number(shade.shadow_pct),
              }
            : null,
          weather: buildWeatherContext(
            flood?.rainfall_mm_hr != null ? Number(flood.rainfall_mm_hr) : null,
            weatherSnapshot,
          ),
          scoredAt,
        },
      });
  } catch (err) {
    return next(err);
  }
});

export { router as scoresRouter };
