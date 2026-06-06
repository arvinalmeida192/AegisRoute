// =============================================================
// apps/api/src/config/database.ts
// AegisRoute — Database configuration loader
// Validates presence of required DB env vars at startup.
// Business config (query timeouts, retry policy) is Dev A's concern.
// =============================================================

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(`[config] Missing required environment variable: ${key}`);
  }
  return val;
}

function optionalEnvInt(key: string, defaultValue: number): number {
  const raw = process.env[key];
  if (!raw) return defaultValue;
  const parsed = parseInt(raw, 10);
  if (isNaN(parsed)) {
    throw new Error(`[config] Environment variable ${key} must be an integer, got: "${raw}"`);
  }
  return parsed;
}

export interface DatabaseConfig {
  databaseUrl:        string;
  poolMax:            number;
  idleTimeoutMs:      number;
  connectionTimeoutMs: number;
}

export interface RedisConfig {
  url:      string;
  password: string | undefined;
}

export const dbConfig: DatabaseConfig = {
  databaseUrl:         requireEnv('DATABASE_URL'),
  poolMax:             optionalEnvInt('DB_POOL_MAX', 20),
  idleTimeoutMs:       optionalEnvInt('DB_IDLE_TIMEOUT_MS', 30_000),
  connectionTimeoutMs: optionalEnvInt('DB_CONNECT_TIMEOUT_MS', 5_000),
};

export const redisConfig: RedisConfig = {
  url:      requireEnv('REDIS_URL'),
  password: process.env['REDIS_PASSWORD'] || undefined,
};

// =============================================================
// Redis cache namespace constants
// Documented here as the source-of-truth for all cache keys.
// Cache services (implemented by other devs) must reference these.
// =============================================================
export const CACHE_NS = {
  /** Cached computed routes: key = route_request_id */
  ROUTE:   'aegis:route:',
  /** Cached weather API responses: key = lat,lon,timestamp_bucket */
  WEATHER: 'aegis:weather:',
  /** Cached FRS/SS scores: key = segment_id */
  SCORE:   'aegis:score:',
} as const;

export type CacheNamespace = keyof typeof CACHE_NS;
