// =============================================================
// apps/api/src/infrastructure/ReadinessService.ts
// AegisRoute — Deployment readiness aggregation
// =============================================================

import { sql } from 'kysely';

import { loadRedisConfig } from '../config/redis.js';
import { db } from '../db/client.js';
import { getScoringHealthReport, checkScoringSidecarHealth } from '../scoring/ScoringHealthService.js';
import { getWebSocketHealth } from '../websocket/WebSocketServer.js';

export interface DependencyStatus {
  status: 'ok' | 'degraded' | 'unavailable';
  latencyMs?: number;
  error?: string;
}

export interface ReadinessReport {
  status: 'ready' | 'degraded' | 'not_ready';
  service: string;
  dependencies: {
    postgres: DependencyStatus;
    redis: DependencyStatus;
    scoring: DependencyStatus & { usingStubFallback?: boolean };
    websocket: DependencyStatus;
  };
  timestamp: string;
}

async function checkPostgres(): Promise<DependencyStatus> {
  const start = Date.now();
  try {
    await sql`SELECT 1`.execute(db);
    return { status: 'ok', latencyMs: Date.now() - start };
  } catch (err) {
    return { status: 'unavailable', error: err instanceof Error ? err.message : String(err) };
  }
}

async function checkRedis(): Promise<DependencyStatus> {
  const config = loadRedisConfig();
  if (!config.enabled) {
    return { status: 'degraded', error: 'Redis disabled' };
  }

  const start = Date.now();
  try {
    const { default: Redis } = await import('ioredis');
    const client = new Redis(config.url, { maxRetriesPerRequest: 1, connectTimeout: 2000, lazyConnect: true });
    await client.connect();
    await client.ping();
    await client.quit();
    return { status: 'ok', latencyMs: Date.now() - start };
  } catch (err) {
    return { status: 'unavailable', error: err instanceof Error ? err.message : String(err) };
  }
}

export async function getReadinessReport(refreshScoring = false): Promise<ReadinessReport> {
  const [postgres, redis, scoringReport, ws] = await Promise.all([
    checkPostgres(),
    checkRedis(),
    refreshScoring ? checkScoringSidecarHealth() : Promise.resolve(getScoringHealthReport()),
    Promise.resolve(getWebSocketHealth()),
  ]);

  const scoring: DependencyStatus & { usingStubFallback?: boolean } = {
    status:
      scoringReport.status === 'healthy'
        ? 'ok'
        : scoringReport.status === 'degraded'
          ? 'degraded'
          : scoringReport.status === 'disabled'
            ? 'degraded'
            : 'unavailable',
    ...(scoringReport.latencyMs !== undefined ? { latencyMs: scoringReport.latencyMs } : {}),
    ...(scoringReport.error !== undefined ? { error: scoringReport.error } : {}),
    usingStubFallback: scoringReport.usingStubFallback,
  };

  const websocket: DependencyStatus = {
    status: ws.status === 'ok' ? 'ok' : 'degraded',
  };

  const criticalOk = postgres.status === 'ok' && redis.status === 'ok';
  const status: ReadinessReport['status'] = criticalOk
    ? scoring.status === 'unavailable'
      ? 'degraded'
      : 'ready'
    : 'not_ready';

  return {
    status,
    service: 'aegisroute-api',
    dependencies: { postgres, redis, scoring, websocket },
    timestamp: new Date().toISOString(),
  };
}
