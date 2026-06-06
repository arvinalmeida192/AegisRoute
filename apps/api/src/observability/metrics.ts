// =============================================================
// apps/api/src/observability/metrics.ts
// Prometheus metrics (SDD core)
// =============================================================

import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const httpRequestDuration = new Histogram({
  name: 'aegisroute_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [registry],
});

export const routeComputationDuration = new Histogram({
  name: 'aegisroute_route_computation_duration_seconds',
  help: 'Route pipeline computation duration',
  buckets: [0.5, 1, 2, 3, 5, 10],
  registers: [registry],
});

export const queueJobDuration = new Histogram({
  name: 'aegisroute_queue_job_duration_seconds',
  help: 'BullMQ job processing duration',
  labelNames: ['queue'] as const,
  buckets: [0.1, 0.5, 1, 5, 30, 60],
  registers: [registry],
});

export const providerErrors = new Counter({
  name: 'aegisroute_provider_errors_total',
  help: 'Provider error count',
  labelNames: ['provider', 'retryable'] as const,
  registers: [registry],
});

export const cacheHits = new Counter({
  name: 'aegisroute_cache_hits_total',
  help: 'Cache hit count',
  labelNames: ['layer'] as const,
  registers: [registry],
});

export const cacheMisses = new Counter({
  name: 'aegisroute_cache_misses_total',
  help: 'Cache miss count',
  labelNames: ['layer'] as const,
  registers: [registry],
});

export const websocketConnections = new Gauge({
  name: 'aegisroute_websocket_connections',
  help: 'Active WebSocket connections',
  labelNames: ['tenant'] as const,
  registers: [registry],
});

export function metricsMiddleware() {
  return (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const elapsed = Number(process.hrtime.bigint() - start) / 1e9;
      const route = (req.route?.path ?? req.path.split('/').slice(0, 4).join('/')) || '/';
      httpRequestDuration.observe(
        { method: req.method, route, status: String(res.statusCode) },
        elapsed,
      );
    });
    next();
  };
}

export async function getMetricsText(): Promise<string> {
  return registry.metrics();
}
