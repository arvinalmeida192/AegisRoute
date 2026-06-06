// =============================================================
// apps/api/src/config/env.ts
// AegisRoute — Production environment validation
// =============================================================

import { existsSync } from 'fs';
import { resolve } from 'path';

export function isProduction(): boolean {
  return process.env['NODE_ENV'] === 'production';
}

export function isStaging(): boolean {
  return process.env['NODE_ENV'] === 'staging';
}

export function isTest(): boolean {
  return process.env['NODE_ENV'] === 'test';
}

/** Environments that require strict security configuration. */
export function requiresStrictSecurity(): boolean {
  return isProduction() || isStaging();
}

export function getCorsOrigins(): string[] | true {
  const raw = process.env['CORS_ORIGIN'];
  if (!raw || raw === '*') {
    return requiresStrictSecurity() ? [] : true;
  }
  return raw.split(',').map((o) => o.trim()).filter(Boolean);
}

export function requireWebSocketAuth(): boolean {
  if (isTest()) return false;
  if (process.env['WS_REQUIRE_AUTH'] === 'true') return true;
  if (process.env['WS_REQUIRE_AUTH'] === 'false') return false;
  return requiresStrictSecurity();
}

export interface EnvValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

function hasFirebaseAdminConfig(): boolean {
  const serviceAccountPath = process.env['FIREBASE_SERVICE_ACCOUNT_PATH']?.trim();
  if (serviceAccountPath) {
    const candidates = [
      resolve(process.cwd(), serviceAccountPath),
      resolve(process.cwd(), '../../', serviceAccountPath),
      resolve(process.cwd(), '../../../', serviceAccountPath),
    ];
    if (candidates.some((p) => existsSync(p))) return true;
  }

  return Boolean(
    process.env['FIREBASE_PROJECT_ID']?.trim()
    && process.env['FIREBASE_CLIENT_EMAIL']?.trim()
    && process.env['FIREBASE_PRIVATE_KEY']?.trim(),
  );
}

export function validateEnvironment(): EnvValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (requiresStrictSecurity()) {
    const cors = process.env['CORS_ORIGIN'];
    if (!cors || cors === '*') {
      errors.push('CORS_ORIGIN must be an explicit origin list in production/staging (wildcard forbidden)');
    }

    if (!process.env['DATABASE_URL']) {
      errors.push('DATABASE_URL is required in production/staging');
    }

    if (!process.env['REDIS_URL']) {
      errors.push('REDIS_URL is required in production/staging');
    }

    if (!hasFirebaseAdminConfig()) {
      errors.push(
        'Firebase Admin is required in production/staging (FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY)',
      );
    }

    if (process.env['MOCK_PROVIDERS'] === 'true') {
      errors.push('MOCK_PROVIDERS must not be true in production/staging');
    }

    if (process.env['SCORING_ALLOW_STUB_FALLBACK'] === 'true') {
      errors.push('SCORING_ALLOW_STUB_FALLBACK must not be true in production/staging');
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function assertProductionEnvironment(): void {
  const result = validateEnvironment();
  if (!result.ok) {
    throw new Error(`Environment validation failed:\n${result.errors.map((e) => `  - ${e}`).join('\n')}`);
  }
}
