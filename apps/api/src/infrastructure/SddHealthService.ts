// =============================================================
// SDD §9 health — { db, redis, weather, routing } dependency probe
// =============================================================

import { sql } from 'kysely';

import { loadProviderConfig } from '../config/providers.js';
import { loadRedisConfig } from '../config/redis.js';
import { createOpenMeteoAdapter } from '../adapters/weather/open-meteo.adapter.js';
import { db } from '../db/client.js';
import { getScoringHealthReport } from '../scoring/ScoringHealthService.js';

export type SddDependencyState = 'ok' | 'degraded' | 'unavailable';

export interface SddHealthReport {
  status: 'ok' | 'degraded';
  db: SddDependencyState;
  redis: SddDependencyState;
  weather: SddDependencyState;
  routing: SddDependencyState;
  scoring: SddDependencyState;
  timestamp: string;
}

async function probePostgres(): Promise<SddDependencyState> {
  try {
    await sql`SELECT 1`.execute(db);
    return 'ok';
  } catch {
    return 'unavailable';
  }
}

async function probeRedis(): Promise<SddDependencyState> {
  const config = loadRedisConfig();
  if (!config.enabled) return 'degraded';
  try {
    const { default: Redis } = await import('ioredis');
    const client = new Redis(config.url, { maxRetriesPerRequest: 1, connectTimeout: 2000, lazyConnect: true });
    await client.connect();
    await client.ping();
    await client.quit();
    return 'ok';
  } catch {
    return 'unavailable';
  }
}

async function probeWeather(): Promise<SddDependencyState> {
  try {
    await createOpenMeteoAdapter().fetchWeather({ lat: 19.076, lng: 72.8777 });
    return 'ok';
  } catch {
    return 'unavailable';
  }
}

function probeRouting(): SddDependencyState {
  const config = loadProviderConfig();
  if (config.mockMode) return 'degraded';
  if (config.routingProvider === 'osrm' && config.osrmBaseUrl) return 'ok';
  if (config.routingProvider === 'google-directions' && config.googleMapsApiKey) return 'ok';
  return 'unavailable';
}

function probeScoring(): SddDependencyState {
  const report = getScoringHealthReport();
  if (report.status === 'healthy') return 'ok';
  if (report.status === 'degraded' || report.status === 'disabled') return 'degraded';
  return 'unavailable';
}

export async function getSddHealthReport(): Promise<SddHealthReport> {
  const [dbState, redisState, weatherState] = await Promise.all([
    probePostgres(),
    probeRedis(),
    probeWeather(),
  ]);
  const routingState = probeRouting();
  const scoringState = probeScoring();

  const critical = [dbState, redisState].every((s) => s === 'ok');
  const auxiliary = [weatherState, routingState, scoringState].every((s) => s === 'ok');

  return {
    status: critical && auxiliary ? 'ok' : critical ? 'degraded' : 'degraded',
    db: dbState,
    redis: redisState,
    weather: weatherState,
    routing: routingState,
    scoring: scoringState,
    timestamp: new Date().toISOString(),
  };
}
