import { describe, it, expect } from 'vitest';

import { FallbackCacheStore } from '../../cache/FallbackCacheStore.js';

describe('FallbackCacheStore', () => {
  it('uses memory when Redis is unavailable', async () => {
    process.env['REDIS_URL'] = 'redis://127.0.0.1:6399';
    const store = new FallbackCacheStore();

    await store.set('test-key', { value: 42 }, 60);
    const result = await store.get<{ value: number }>('test-key');

    expect(result).toEqual({ value: 42 });
  });
});
