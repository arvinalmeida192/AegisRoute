// =============================================================
// FallbackCacheStore — Redis with transparent in-memory fallback
// =============================================================

import { loadRedisConfig } from '../config/redis.js';
import type { ICacheStore } from './index.js';
import { MemoryCacheStore } from './index.js';
import { RedisCacheStore } from './RedisCacheStore.js';

export class FallbackCacheStore implements ICacheStore {
  private readonly memory = new MemoryCacheStore();
  private redis: RedisCacheStore | null = null;
  private redisReady = false;

  constructor() {
    const config = loadRedisConfig();
    if (config.enabled && process.env['NODE_ENV'] !== 'test') {
      this.redis = new RedisCacheStore(config);
      void this.initRedis();
    }
  }

  private async initRedis(): Promise<void> {
    if (!this.redis) return;
    try {
      await this.redis.connect();
      await this.redis.exists('__cache_health__');
      this.redisReady = true;
    } catch {
      this.redisReady = false;
      console.warn('[cache] Redis unavailable — using in-memory cache');
    }
  }

  private async withFallback<T>(fn: (store: ICacheStore) => Promise<T>, memoryFn: () => Promise<T>): Promise<T> {
    if (this.redisReady && this.redis) {
      try {
        return await fn(this.redis);
      } catch {
        this.redisReady = false;
        console.warn('[cache] Redis operation failed — falling back to memory');
      }
    }
    return memoryFn();
  }

  get<T>(key: string): Promise<T | null> {
    return this.withFallback(
      (store) => store.get<T>(key),
      () => this.memory.get<T>(key),
    );
  }

  set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    return this.withFallback(
      (store) => store.set(key, value, ttlSeconds),
      () => this.memory.set(key, value, ttlSeconds),
    );
  }

  del(key: string): Promise<void> {
    return this.withFallback(
      (store) => store.del(key),
      () => this.memory.del(key),
    );
  }

  exists(key: string): Promise<boolean> {
    return this.withFallback(
      (store) => store.exists(key),
      () => this.memory.exists(key),
    );
  }

  deleteByPrefix(prefix: string): Promise<number> {
    return this.withFallback(
      (store) => store.deleteByPrefix?.(prefix) ?? Promise.resolve(0),
      () => this.memory.deleteByPrefix(prefix),
    );
  }
}
