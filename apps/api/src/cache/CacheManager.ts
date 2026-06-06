// =============================================================
// apps/api/src/cache/CacheManager.ts
// AegisRoute — Multi-layer cache with SWR + read-through
// =============================================================

import { createHash } from 'crypto';

import type { ICacheStore } from './index.js';

export interface CacheGetOptions<T> {
  key: string;
  ttlSeconds: number;
  fetcher: () => Promise<T>;
  staleTtlSeconds?: number;
}

interface StaleEntry<T> {
  value: T;
  fetchedAt: number;
}

export class CacheManager {
  constructor(private readonly store: ICacheStore) {}

  /** SHA256-based deterministic cache key */
  static hashKey(parts: string[]): string {
    return createHash('sha256').update(parts.join(':')).digest('hex');
  }

  /** Read-through cache */
  async getOrFetch<T>(opts: CacheGetOptions<T>): Promise<{ value: T; fromCache: boolean }> {
    const cached = await this.store.get<T>(opts.key);
    if (cached !== null) {
      return { value: cached, fromCache: true };
    }
    const value = await opts.fetcher();
    await this.store.set(opts.key, value, opts.ttlSeconds);
    return { value, fromCache: false };
  }

  /** Stale-while-revalidate */
  async getStaleWhileRevalidate<T>(opts: CacheGetOptions<T>): Promise<T> {
    const staleKey = `${opts.key}:stale`;
    const cached = await this.store.get<T>(opts.key);
    if (cached !== null) return cached;

    const stale = await this.store.get<StaleEntry<T>>(staleKey);
    if (stale) {
      void opts.fetcher().then(async (fresh) => {
        await this.store.set(opts.key, fresh, opts.ttlSeconds);
        await this.store.set(staleKey, { value: fresh, fetchedAt: Date.now() }, opts.staleTtlSeconds ?? opts.ttlSeconds * 2);
      });
      return stale.value;
    }

    const value = await opts.fetcher();
    await this.store.set(opts.key, value, opts.ttlSeconds);
    return value;
  }

  async invalidate(key: string): Promise<void> {
    await this.store.del(key);
    await this.store.del(`${key}:stale`);
  }
}
