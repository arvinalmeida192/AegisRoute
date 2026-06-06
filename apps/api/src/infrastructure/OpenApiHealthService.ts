// OpenAPI HealthStatus.yaml mapper — SDD GET /api/v1/health

import { sql } from 'kysely';

import { createOpenMeteoAdapter } from '../adapters/weather/open-meteo.adapter.js';
import { loadProviderConfig } from '../config/providers.js';
import { loadRedisConfig } from '../config/redis.js';
import { db } from '../db/client.js';
import { getScoringHealthReport, checkScoringSidecarHealth } from '../scoring/ScoringHealthService.js';

export type OpenApiHealthStatus = 'healthy' | 'degraded' | 'unhealthy';
export type DependencyHealthStatus = 'healthy' | 'unhealthy' | 'unknown';

export interface OpenApiDependencyStatus {
  status: DependencyHealthStatus;
  latency_ms?: number | null;
  error?: string | null;
}

export interface OpenApiHealthReport {
  status: OpenApiHealthStatus;
  version: string;
  uptime: number;
  dependencies: {
    database: OpenApiDependencyStatus;
    redis: OpenApiDependencyStatus;
    scoringSidecar: OpenApiDependencyStatus;
    openweathermap: OpenApiDependencyStatus;
    /** SDD §9 alias for openweathermap probe */
    weather: OpenApiDependencyStatus;
    /** SDD §9 routing provider probe */
    routing: OpenApiDependencyStatus;
  };
}

function appVersion(): string {
  return process.env['APP_VERSION'] ?? '1.0.0';
}

async function probeDatabase(): Promise<OpenApiDependencyStatus> {
  const start = Date.now();
  try {
    await sql`SELECT 1`.execute(db);
    return { status: 'healthy', latency_ms: Date.now() - start };
  } catch (err) {
    return {
      status: 'unhealthy',
      latency_ms: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function probeRedis(): Promise<OpenApiDependencyStatus> {
  const config = loadRedisConfig();
  if (!config.enabled) {
    return { status: 'unknown', latency_ms: null, error: 'Redis disabled' };
  }
  const start = Date.now();
  try {
    const { default: Redis } = await import('ioredis');
    const client = new Redis(config.url, { maxRetriesPerRequest: 1, connectTimeout: 2000, lazyConnect: true });
    await client.connect();
    await client.ping();
    await client.quit();
    return { status: 'healthy', latency_ms: Date.now() - start };
  } catch (err) {
    return {
      status: 'unhealthy',
      latency_ms: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function probeScoringSidecar(): Promise<OpenApiDependencyStatus> {
  const report = await checkScoringSidecarHealth();
  if (report.status === 'healthy') {
    return { status: 'healthy', latency_ms: report.latencyMs ?? null };
  }
  if (report.status === 'disabled') {
    return { status: 'unknown', latency_ms: null, error: report.error ?? 'Scoring disabled' };
  }
  return {
    status: 'unhealthy',
    latency_ms: report.latencyMs ?? null,
    error: report.error ?? 'Scoring sidecar unavailable',
  };
}

async function probeOpenWeather(): Promise<OpenApiDependencyStatus> {
  const start = Date.now();
  try {
    await createOpenMeteoAdapter().fetchWeather({ lat: 19.076, lng: 72.8777 });
    return { status: 'healthy', latency_ms: Date.now() - start };
  } catch (err) {
    return {
      status: 'unhealthy',
      latency_ms: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function probeRouting(): OpenApiDependencyStatus {
  const config = loadProviderConfig();
  if (config.mockMode) {
    return { status: 'unknown', latency_ms: null, error: 'MOCK_PROVIDERS enabled' };
  }
  if (config.routingProvider === 'osrm' && config.osrmBaseUrl) {
    return { status: 'healthy', latency_ms: null };
  }
  if (config.routingProvider === 'google-directions' && config.googleMapsApiKey) {
    return { status: 'healthy', latency_ms: null };
  }
  return {
    status: 'unhealthy',
    latency_ms: null,
    error: 'No routing provider configured (OSRM_BASE_URL or GOOGLE_MAPS_API_KEY)',
  };
}

function aggregateStatus(deps: OpenApiHealthReport['dependencies']): OpenApiHealthStatus {
  const critical = [deps.database, deps.redis];
  if (critical.some((d) => d.status === 'unhealthy')) return 'unhealthy';

  const scoringReport = getScoringHealthReport();
  const routing = loadProviderConfig();
  const auxiliaryUnhealthy =
    deps.openweathermap.status === 'unhealthy' ||
    deps.scoringSidecar.status === 'unhealthy' ||
    deps.routing.status === 'unhealthy' ||
    (routing.mockMode && process.env['MOCK_PROVIDERS'] === 'true');

  if (auxiliaryUnhealthy || scoringReport.usingStubFallback) return 'degraded';
  if (critical.some((d) => d.status === 'unknown')) return 'degraded';
  return 'healthy';
}

export async function getOpenApiHealthReport(): Promise<OpenApiHealthReport> {
  const [database, redis, scoringSidecar, openweathermap] = await Promise.all([
    probeDatabase(),
    probeRedis(),
    probeScoringSidecar(),
    probeOpenWeather(),
  ]);

  const routing = probeRouting();
  const weather = openweathermap;
  const dependencies = { database, redis, scoringSidecar, openweathermap, weather, routing };
  return {
    status: aggregateStatus(dependencies),
    version: appVersion(),
    uptime: Math.floor(process.uptime()),
    dependencies,
  };
}

export function openApiHealthHttpStatus(report: OpenApiHealthReport): number {
  return report.status === 'unhealthy' ? 503 : 200;
}
