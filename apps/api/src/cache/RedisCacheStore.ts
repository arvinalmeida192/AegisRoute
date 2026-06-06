// =============================================================
// apps/api/src/cache/RedisCacheStore.ts
// AegisRoute — Redis-backed cache store (Phase 3)
// =============================================================

import { Redis } from 'ioredis';

import { loadRedisConfig } from '../config/redis.js';
import type { ICacheStore } from './index.js';

export class RedisCacheStore implements ICacheStore {
  private readonly client: Redis;
  private readonly prefix: string;

  constructor(config = loadRedisConfig()) {
    this.client = new Redis(config.url, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      enableOfflineQueue: false,
      connectTimeout: 2_000,
      retryStrategy: () => null,
    });
    this.prefix = config.keyPrefix;
    this.client.on('error', () => {
      // Suppress unhandled error events; FallbackCacheStore handles degradation.
    });
  }

  async connect(): Promise<void> {
    if (this.client.status === 'wait') await this.client.connect();
  }

  private key(k: string): string {
    return `${this.prefix}${k}`;
  }

  async get<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(this.key(key));
    if (!raw) return null;
    return JSON.parse(raw) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.client.set(this.key(key), JSON.stringify(value), 'EX', ttlSeconds);
  }

  async del(key: string): Promise<void> {
    await this.client.del(this.key(key));
  }

  async exists(key: string): Promise<boolean> {
    return (await this.client.exists(this.key(key))) === 1;
  }

  async deleteByPrefix(prefix: string): Promise<number> {
    const pattern = this.key(`${prefix}*`);
    let cursor = '0';
    let deleted = 0;
    do {
      const [next, keys] = await this.client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = next;
      if (keys.length > 0) {
        deleted += await this.client.del(...keys);
      }
    } while (cursor !== '0');
    return deleted;
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
  }
}
