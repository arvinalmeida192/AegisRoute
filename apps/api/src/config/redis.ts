// =============================================================
// apps/api/src/config/redis.ts
// AegisRoute — Redis connection config
// =============================================================

export interface RedisConfig {
  url: string;
  enabled: boolean;
  keyPrefix: string;
}

export function loadRedisConfig(): RedisConfig {
  const url = process.env['REDIS_URL'] ?? 'redis://localhost:6379';
  return {
    url,
    enabled: process.env['REDIS_ENABLED'] !== 'false',
    keyPrefix: process.env['REDIS_KEY_PREFIX'] ?? 'aegis:',
  };
}
