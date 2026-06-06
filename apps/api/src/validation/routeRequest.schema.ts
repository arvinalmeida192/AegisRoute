// =============================================================
// Route request validation (SDD POST /api/v1/routes)
// =============================================================

import { z } from 'zod';

const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const routeRequestSchema = z.object({
  origin: latLngSchema,
  destination: latLngSchema,
  mode: z.enum(['fastest', 'flood-safe', 'shaded', 'balanced']),
  datetime: z.string().datetime().optional(),
  transportProfile: z.enum(['walking', 'cycling', 'driving', 'transit']).optional().default('driving'),
  options: z
    .object({
      maxRoutes: z.number().int().min(1).max(5).optional(),
      avoidHighways: z.boolean().optional(),
      maxFrsThreshold: z.number().min(0).max(1).optional(),
    })
    .optional(),
});

export type RouteRequestBody = z.infer<typeof routeRequestSchema>;

export const weatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});
