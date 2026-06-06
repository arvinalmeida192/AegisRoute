// =============================================================
// apps/api/src/config/scoring.ts
// AegisRoute — Scoring sidecar config
// =============================================================

import { isProduction } from './env.js';

export interface ScoringConfig {
  baseUrl: string;
  timeoutMs: number;
  enabled: boolean;
  retryAttempts: number;
  healthTimeoutMs: number;
  healthRetryAttempts: number;
  allowStubFallback: boolean;
  /** Fail startup in production when sidecar is unreachable */
  strictStartup: boolean;
}

export function loadScoringConfig(): ScoringConfig {
  const baseUrl = process.env['SCORING_SERVICE_URL'] ?? 'http://localhost:8000';
  const allowStubFallback = process.env['SCORING_ALLOW_STUB_FALLBACK'] === 'true';

  return {
    baseUrl,
    timeoutMs: Number(process.env['SCORING_TIMEOUT_MS'] ?? 5000),
    enabled: process.env['SCORING_ENABLED'] !== 'false',
    retryAttempts: Number(process.env['SCORING_RETRY_ATTEMPTS'] ?? 3),
    healthTimeoutMs: Number(process.env['SCORING_HEALTH_TIMEOUT_MS'] ?? 3000),
    healthRetryAttempts: Number(process.env['SCORING_HEALTH_RETRY_ATTEMPTS'] ?? 3),
    allowStubFallback,
    strictStartup: isProduction() && !allowStubFallback,
  };
}
