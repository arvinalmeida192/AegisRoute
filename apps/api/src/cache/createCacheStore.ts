import type { ICacheStore } from './index.js';
import { FallbackCacheStore } from './FallbackCacheStore.js';
import { MemoryCacheStore } from './index.js';

let sharedStore: ICacheStore | null = null;

export function createCacheStore(): ICacheStore {
  if (sharedStore) return sharedStore;

  if (process.env['NODE_ENV'] === 'test' || process.env['REDIS_ENABLED'] === 'false') {
    sharedStore = new MemoryCacheStore();
    return sharedStore;
  }

  sharedStore = new FallbackCacheStore();
  return sharedStore;
}
