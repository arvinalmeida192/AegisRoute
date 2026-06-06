// =============================================================
// apps/api/src/scoring/ScoringHealthService.ts
// AegisRoute — Scoring sidecar health + readiness validation
// =============================================================

import { isProduction, isTest } from '../config/env.js';
import { loadScoringConfig } from '../config/scoring.js';
import { logger } from '../observability/logger.js';
import { withRetry } from '../utils/retry/index.js';

export type ScoringHealthStatus = 'healthy' | 'degraded' | 'disabled' | 'unavailable';

export interface ScoringHealthReport {
  status: ScoringHealthStatus;
  enabled: boolean;
  baseUrl: string;
  usingStubFallback: boolean;
  lastCheckAt: string;
  latencyMs?: number;
  error?: string;
}

let lastReport: ScoringHealthReport = {
  status: 'disabled',
  enabled: false,
  baseUrl: '',
  usingStubFallback: false,
  lastCheckAt: new Date(0).toISOString(),
};

let sidecarReachable = false;

export function getScoringHealthReport(): ScoringHealthReport {
  return { ...lastReport };
}

export function isScoringSidecarReachable(): boolean {
  return sidecarReachable;
}

export function markScoringSidecarUnavailable(error: string): void {
  sidecarReachable = false;
  const config = loadScoringConfig();
  lastReport = {
    status: config.enabled ? 'degraded' : 'disabled',
    enabled: config.enabled,
    baseUrl: config.baseUrl,
    usingStubFallback: true,
    lastCheckAt: new Date().toISOString(),
    error,
  };
}

export function markScoringSidecarHealthy(latencyMs: number): void {
  sidecarReachable = true;
  const config = loadScoringConfig();
  lastReport = {
    status: 'healthy',
    enabled: config.enabled,
    baseUrl: config.baseUrl,
    usingStubFallback: false,
    lastCheckAt: new Date().toISOString(),
    latencyMs,
  };
}

export async function checkScoringSidecarHealth(): Promise<ScoringHealthReport> {
  const config = loadScoringConfig();

  if (!config.enabled) {
    sidecarReachable = false;
    lastReport = {
      status: 'disabled',
      enabled: false,
      baseUrl: config.baseUrl,
      usingStubFallback: true,
      lastCheckAt: new Date().toISOString(),
    };
    return { ...lastReport };
  }

  const start = Date.now();
  try {
    await withRetry(
      async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), config.healthTimeoutMs);
        try {
          const res = await fetch(`${config.baseUrl}/health`, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          });
          if (!res.ok) {
            throw new Error(`Scoring sidecar health check failed: HTTP ${res.status}`);
          }
          const body = (await res.json()) as { status?: string };
          if (body.status && body.status !== 'ok' && body.status !== 'healthy') {
            throw new Error(`Scoring sidecar reported status: ${body.status}`);
          }
        } finally {
          clearTimeout(timer);
        }
      },
      { maxAttempts: config.healthRetryAttempts, baseDelayMs: 300 },
    );

    markScoringSidecarHealthy(Date.now() - start);
    return { ...lastReport };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    markScoringSidecarUnavailable(message);
    return { ...lastReport };
  }
}

export async function validateScoringSidecarAtStartup(): Promise<void> {
  if (isTest()) return;

  const config = loadScoringConfig();
  if (!config.enabled) {
    logger.info('scoring_sidecar_disabled', { message: 'Using stub scoring clients' });
    return;
  }

  const report = await checkScoringSidecarHealth();
  if (report.status === 'healthy') {
    logger.info('scoring_sidecar_ready', { baseUrl: config.baseUrl, latencyMs: report.latencyMs });
    return;
  }

  const strict = config.strictStartup && isProduction();
  if (strict) {
    throw new Error(
      `Scoring sidecar unavailable at startup (${config.baseUrl}): ${report.error ?? 'unknown error'}. ` +
        'Set SCORING_ALLOW_STUB_FALLBACK=true to start with stub scoring.',
    );
  }

  logger.warn('scoring_sidecar_degraded', {
    baseUrl: config.baseUrl,
    error: report.error,
    fallback: 'stub',
  });
}
