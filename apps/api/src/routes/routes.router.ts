// =============================================================
// apps/api/src/routes/routes.router.ts
// AegisRoute — /api/v1/routes HTTP handler
// =============================================================

import { Router, type IRouter, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';

import { SddRoutePersistence } from '../environmental/SddRoutePersistence.js';
import { RouteRepository } from '../db/repositories/RouteRepository.js';
import { createOrchestrator } from '../services/bootstrap.js';
import { routesRateLimiter } from '../middleware/rateLimit.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { sendWithEtag } from '../middleware/etag.js';
import { routeRequestSchema, type RouteRequestBody } from '../validation/routeRequest.schema.js';
import type { RoutingMode } from '../types/internal/index.js';
import { sendProblem, problemFromRequest } from '../utils/problemJson.js';
import { buildRoutesResponse, toRouteResultDTO } from './mappers.js';

const routeIdParamsSchema = z.object({
  id: z.string().uuid(),
});

const router: IRouter = Router();
const orchestrator = createOrchestrator();
const persistence = new SddRoutePersistence();
const routeRepo = new RouteRepository();

router.post('/', routesRateLimiter, validateBody(routeRequestSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const body = req.body as RouteRequestBody;

    const result = await orchestrator.process({
      origin: body.origin,
      destination: body.destination,
      mode: body.mode as RoutingMode,
      transportProfile: body.transportProfile,
      ...(body.datetime ? { datetime: new Date(body.datetime) } : {}),
      ...(body.options
        ? {
            options: {
              maxRoutes: body.options.maxRoutes ?? 3,
              ...(body.options.avoidHighways !== undefined ? { avoidHighways: body.options.avoidHighways } : {}),
            },
          }
        : { options: { maxRoutes: 3 } }),
    });

    const dtos = result.routes.map(toRouteResultDTO);

    const enriched = await persistence.persistPipelineResult(result, dtos);

    const responseParams: Parameters<typeof buildRoutesResponse>[1] = {
      requestId: result.requestId,
      computedAt: result.computedAt,
      degraded: result.metadata.degraded,
      providers: result.metadata.providers,
      floodDataSource: result.metadata.floodDataSource,
      scoringUsedStubFallback: result.metadata.scoringUsedStubFallback,
    };
    if (result.metadata.predictionMode !== undefined) {
      responseParams.predictionMode = result.metadata.predictionMode;
    }
    if (result.metadata.forecastProvider !== undefined) {
      responseParams.forecastProvider = result.metadata.forecastProvider;
    }
    if (result.metadata.forecastHorizonHours !== undefined) {
      responseParams.forecastHorizonHours = result.metadata.forecastHorizonHours;
    }
    if (result.metadata.segmentsWithClampedForecast !== undefined) {
      responseParams.segmentsWithClampedForecast = result.metadata.segmentsWithClampedForecast;
    }

    const response = buildRoutesResponse(enriched, responseParams);

    return res
      .status(201)
      .set('X-Route-Count', String(response.meta.routeCount))
      .json(response);
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', validateParams(routeIdParamsSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params as z.infer<typeof routeIdParamsSchema>;

    const fromDb = await routeRepo.getRouteById(id);
    if (fromDb) {
      return sendWithEtag(req, res, { data: fromDb }, 300);
    }

    const fromMemory = persistence.getStoredRoute(id);
    if (fromMemory) {
      return sendWithEtag(req, res, { data: fromMemory }, 300);
    }

    return sendProblem(res, problemFromRequest(req, {
      type: 'https://aegisroute.dev/errors/not-found',
      title: 'not-found',
      status: 404,
      detail: 'Route not found',
    }));
  } catch (err) {
    return next(err);
  }
});

export { router as routesRouter };
