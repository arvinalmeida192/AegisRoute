import { db } from '../client.js';

export class CacheMetadataRepository {
  async recordHit(cacheKey: string, cacheLayer: 'route' | 'score' | 'weather' | 'tile', ttlSeconds: number, routeId?: string, segmentId?: string): Promise<void> {
    const existing = await db
      .selectFrom('score_cache_metadata')
      .selectAll()
      .where('cache_key', '=', cacheKey)
      .executeTakeFirst();

    if (existing) {
      await db
        .updateTable('score_cache_metadata')
        .set({
          hit_count: existing.hit_count + 1,
          last_hit_at: new Date(),
        })
        .where('cache_key', '=', cacheKey)
        .execute();
      return;
    }

    await db.insertInto('score_cache_metadata').values({
      cache_key: cacheKey,
      cache_layer: cacheLayer,
      route_id: routeId ?? null,
      segment_id: segmentId ?? null,
      ttl_seconds: ttlSeconds,
      hit_count: 1,
      last_hit_at: new Date(),
    }).execute();
  }

  async invalidate(cacheKey: string): Promise<void> {
    await db
      .updateTable('score_cache_metadata')
      .set({ invalidated_at: new Date() })
      .where('cache_key', '=', cacheKey)
      .execute();
  }
}
