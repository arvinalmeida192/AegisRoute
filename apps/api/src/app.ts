// =============================================================
// apps/api/src/app.ts
// AegisRoute API — SDD core Express application
// =============================================================

import cors from 'cors';
import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';

import { getCorsOrigins, isProduction } from './config/env.js';
import { floodZonesRouter } from './routes/flood-zones.router.js';
import { geocodeRouter } from './routes/geocode.router.js';
import { authRouter } from './routes/auth.router.js';
import { userRouter } from './routes/user.router.js';
import { routesRouter } from './routes/routes.router.js';
import { scoresRouter } from './routes/scores.router.js';
import { weatherRouter } from './routes/weather.router.js';
import { wsHealthRouter } from './routes/ws-health.router.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { metricsAuthMiddleware } from './middleware/metricsAuth.js';
import { etagMiddleware } from './middleware/etag.js';
import { getMetricsText, metricsMiddleware } from './observability/metrics.js';
import { logger } from './observability/logger.js';
import { getOpenApiHealthReport, openApiHealthHttpStatus } from './infrastructure/OpenApiHealthService.js';
import { getReadinessReport } from './infrastructure/ReadinessService.js';
import { getSddHealthReport } from './infrastructure/SddHealthService.js';
import { AegisError } from './types/internal/index.js';
import { ProviderError } from './utils/errors/provider-error.js';
import { sendProblem, problemFromRequest } from './utils/problemJson.js';

function buildCorsOptions() {
  const origins = getCorsOrigins();
  if (origins === true) {
    return { origin: true as const, credentials: false };
  }
  return {
    origin: origins,
    credentials: false,
  };
}

function buildHelmetOptions() {
  const prod = isProduction();
  return {
    contentSecurityPolicy: prod
      ? {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'"],
            imgSrc: ["'self'", 'data:', 'https://*.basemaps.cartocdn.com'],
            connectSrc: ["'self'", 'wss:', 'https:'],
            frameAncestors: ["'none'"],
          },
        }
      : {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'https://*.basemaps.cartocdn.com'],
          },
        },
    hsts: prod ? { maxAge: 31_536_000, includeSubDomains: true } : false,
  };
}

export function createApp(): Express {
  const app = express();

  app.use(requestIdMiddleware);
  app.use(metricsMiddleware());
  app.use(apiRateLimiter);
  app.use(etagMiddleware);
  app.use(cors(buildCorsOptions()));
  app.use(helmet(buildHelmetOptions()));
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'aegisroute-api' });
  });

  app.get('/health/ready', async (_req, res) => {
    const report = await getReadinessReport(true);
    res.status(report.status === 'not_ready' ? 503 : 200).json(report);
  });

  app.get('/api/v1/health', async (req, res) => {
    const verbose = req.query['verbose'] === 'true';
    if (verbose) {
      const [sdd, readiness, openApi] = await Promise.all([
        getSddHealthReport(),
        getReadinessReport(false),
        getOpenApiHealthReport(),
      ]);
      const httpStatus = openApiHealthHttpStatus(openApi);
      return res.status(httpStatus).json({ ...openApi, sdd, readiness });
    }

    const report = await getOpenApiHealthReport();
    return res.status(openApiHealthHttpStatus(report)).json(report);
  });

  app.get('/metrics', metricsAuthMiddleware, async (_req, res) => {
    res.set('Content-Type', 'text/plain; version=0.0.4');
    res.send(await getMetricsText());
  });

  app.use('/api/v1/routes', routesRouter);
  app.use('/api/v1/weather', weatherRouter);
  app.use('/api/v1/geocode', geocodeRouter);
  app.use('/api/v1/scores', scoresRouter);
  app.use('/api/v1/flood-zones', floodZonesRouter);
  app.use('/api/v1/ws', wsHealthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/user', userRouter);

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ProviderError) {
      const isRouting = err.meta.provider === 'osrm' || err.meta.provider === 'google-directions';
      const status = isRouting ? 503 : err.meta.statusCode === 429 ? 429 : 502;
      return sendProblem(res, problemFromRequest(req, {
        type: `https://aegisroute.dev/errors/${isRouting ? 'routing-unavailable' : 'provider-unavailable'}`,
        title: isRouting ? 'routing-unavailable' : 'provider-unavailable',
        detail: err.message,
        status,
      }));
    }

    if (err instanceof AegisError) {
      return sendProblem(res, problemFromRequest(req, {
        type: `https://aegisroute.dev/errors/${err.errorType}`,
        title: err.errorType,
        detail: err.detail,
        status: err.status,
        ...(err.field !== undefined ? { field: err.field } : {}),
      }));
    }

    logger.error('unhandled_error', {
      ...(req.requestId !== undefined ? { requestId: req.requestId } : {}),
      error: String(err),
    });
    return sendProblem(res, problemFromRequest(req, {
      type: 'https://aegisroute.dev/errors/internal',
      title: 'internal-error',
      detail: 'An unexpected error occurred',
      status: 500,
    }));
  });

  return app;
}
