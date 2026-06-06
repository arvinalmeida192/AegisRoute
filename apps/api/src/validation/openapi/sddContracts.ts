import { z } from 'zod';

export const routeSegmentSchema = z.object({
  id: z.string().uuid(),
  sequence: z.number().int().min(0),
  length_m: z.number(),
  bearing_deg: z.number(),
  frs: z.number().min(0).max(100),
  frs_normalized: z.number().min(0).max(1),
  frs_tier: z.enum(['low', 'moderate', 'high', 'critical']),
  ss: z.number(),
  name: z.string().nullable().optional(),
  geometry: z
    .object({
      type: z.literal('LineString'),
      coordinates: z.array(z.tuple([z.number(), z.number()])),
    })
    .optional(),
  elevation: z
    .object({
      start_m: z.number(),
      end_m: z.number(),
      delta_m: z.number(),
    })
    .nullable()
    .optional(),
});

export const routeResultSchema = z.object({
  id: z.string().uuid(),
  rank: z.number().int().min(1),
  recommended: z.boolean(),
  mode: z.string(),
  duration_s: z.number(),
  distance_m: z.number(),
  segments: z.array(routeSegmentSchema).min(1),
  summary: z.object({
    avgFrs100: z.number(),
    maxFrs100: z.number(),
    avgFrs: z.number(),
    maxFrs: z.number(),
    maxFrsTier: z.enum(['low', 'moderate', 'high', 'critical']),
    avgSs: z.number(),
    criticalSegmentCount: z.number().int().min(0),
  }),
  computedAt: z.string(),
  degraded: z.boolean().optional(),
});

export const postRoutesResponseSchema = z.object({
  data: z.array(routeResultSchema).min(1),
  meta: z.object({
    requestId: z.string(),
    computedAt: z.string(),
    routeCount: z.number().int().min(1),
    degraded: z.boolean().optional(),
    pipeline: z
      .object({
        scoringUsedStubFallback: z.boolean(),
        providers: z
          .array(
            z.object({
              name: z.string(),
              status: z.enum(['ok', 'degraded', 'unavailable']),
              error: z.string().optional(),
            }),
          )
          .optional(),
        floodDataSource: z.string().optional(),
      })
      .optional(),
  }),
});

export const getRouteByIdResponseSchema = z.object({
  data: routeResultSchema,
});

const dependencyStatusSchema = z.object({
  status: z.enum(['healthy', 'unhealthy', 'unknown']),
  latency_ms: z.number().nullable().optional(),
  error: z.string().nullable().optional(),
});

export const healthStatusSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'unhealthy']),
  version: z.string(),
  uptime: z.number().int().min(0),
  dependencies: z.object({
    database: dependencyStatusSchema,
    redis: dependencyStatusSchema,
    scoringSidecar: dependencyStatusSchema,
    openweathermap: dependencyStatusSchema,
    routing: dependencyStatusSchema.optional(),
    weather: dependencyStatusSchema.optional(),
  }),
});

export const weatherResponseSchema = z.object({
  data: z.object({
    rainfall_mm_h: z.number(),
    humidity_pct: z.number(),
    temperature_c: z.number(),
    fetched_at: z.string(),
    location: z.object({ lat: z.number(), lng: z.number() }),
  }),
});

const frsScoreSchema = z.object({
  value: z.number().min(0).max(100).optional(),
  frs: z.number().min(0).max(100).optional(),
  frs_normalized: z.number().min(0).max(1).optional(),
  tier: z.string().optional(),
  rainfallMmHr: z.number().nullable().optional(),
  floodOverlapPct: z.number().nullable().optional(),
});

const ssScoreSchema = z.object({
  value: z.number().min(0).max(1).optional(),
  ss: z.number().min(0).max(1).optional(),
  canopyPct: z.number().optional(),
  shadowPct: z.number().optional(),
});

export const segmentScoreResponseSchema = z.object({
  data: z.object({
    segmentId: z.string().uuid(),
    frs: frsScoreSchema.nullable(),
    ss: ssScoreSchema.nullable(),
    weather: z.record(z.string(), z.unknown()),
    scoredAt: z.string(),
  }),
});

export const problemJsonSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number(),
  detail: z.string(),
});
