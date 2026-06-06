import type { Store, Options } from 'express-rate-limit';
import { Redis } from 'ioredis';

import { loadRedisConfig } from '../config/redis.js';

/** Redis-backed rate limit store for multi-replica deployments (SDD §10). */
export function createRedisRateLimitStore(prefix = 'rl:'): Store | undefined {
  const config = loadRedisConfig();
  if (!config.enabled) return undefined;

  const client = new Redis(config.url, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });

  let windowMs = 60_000;

  return {
    init(options: Options): void {
      windowMs = options.windowMs;
    },
    async increment(key: string): Promise<{ totalHits: number; resetTime: Date | undefined }> {
      const redisKey = `${prefix}${key}`;
      const count = await client.incr(redisKey);
      if (count === 1) {
        await client.pexpire(redisKey, windowMs);
      }
      const ttl = await client.pttl(redisKey);
      const resetTime = ttl > 0 ? new Date(Date.now() + ttl) : undefined;
      return { totalHits: count, resetTime };
    },
    async decrement(key: string): Promise<void> {
      await client.decr(`${prefix}${key}`);
    },
    async resetKey(key: string): Promise<void> {
      await client.del(`${prefix}${key}`);
    },
  };
}
