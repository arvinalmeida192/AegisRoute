// =============================================================
// apps/api/src/services/CacheService/index.ts
// AegisRoute — CacheService (Phase 2 Part B)
//
// Wraps ICacheStore with domain-specific helpers.
// Redis implementation plugged in Phase 3.
// =============================================================

import {
  ICacheStore,
  MemoryCacheStore,
  CACHE_TTL,
  routeCacheKey,
  scoreCacheKey,
  weatherCacheKey,
} from '../../cache/index.js';
import { CacheMetadataRepository } from '../../db/repositories/CacheMetadataRepository.js';
import type { LatLng, RoutingMode, PipelineResult } from '../../types/internal/index.js';

export class CacheService {
  private readonly store: ICacheStore;
  private readonly metadata: CacheMetadataRepository;

  constructor(store?: ICacheStore, metadata?: CacheMetadataRepository) {
    this.store = store ?? new MemoryCacheStore();
    this.metadata = metadata ?? new CacheMetadataRepository();
  }

  private layerFromKey(key: string): 'route' | 'score' | 'weather' | 'tile' {
    if (key.startsWith('route:')) return 'route';
    if (key.startsWith('score:')) return 'score';
    if (key.startsWith('weather:')) return 'weather';
    return 'tile';
  }

  private async trackHit(key: string, ttlSeconds: number): Promise<void> {
    if (process.env['NODE_ENV'] === 'test') return;
    try {
      await this.metadata.recordHit(key, this.layerFromKey(key), ttlSeconds);
    } catch {
      // cache metadata is auxiliary — must not break requests
    }
  }

  // Route cache
  async getRoute(
    origin:      LatLng,
    destination: LatLng,
    mode:        RoutingMode,
    datetime:    Date,
    maxRoutes = 3,
  ): Promise<PipelineResult | null> {
    const key = routeCacheKey(origin, destination, mode, datetime.toISOString(), maxRoutes);
    const hit = await this.store.get<PipelineResult>(key);
    if (hit) {
      await this.trackHit(key, CACHE_TTL['route']!);
    }
    return hit;
  }

  async setRoute(
    origin:      LatLng,
    destination: LatLng,
    mode:        RoutingMode,
    datetime:    Date,
    result:      PipelineResult,
    maxRoutes = 3,
  ): Promise<void> {
    const key = routeCacheKey(origin, destination, mode, datetime.toISOString(), maxRoutes);
    const ttl = CACHE_TTL['route']!;
    await this.store.set(key, result, ttl);
    await this.trackHit(key, ttl);
  }

  // Score cache
  async getScore<T>(segmentId: string, datetime: Date): Promise<T | null> {
    const key = scoreCacheKey(segmentId, datetime.toISOString());
    const hit = await this.store.get<T>(key);
    if (hit) {
      await this.trackHit(key, CACHE_TTL['score']!);
    }
    return hit;
  }

  async setScore<T>(segmentId: string, datetime: Date, score: T): Promise<void> {
    const key = scoreCacheKey(segmentId, datetime.toISOString());
    const ttl = CACHE_TTL['score']!;
    await this.store.set(key, score, ttl);
    await this.trackHit(key, ttl);
  }

  // Weather cache
  async getWeather<T>(lat: number, lng: number, datetime: Date): Promise<T | null> {
    const key = weatherCacheKey(lat, lng, datetime.toISOString());
    const hit = await this.store.get<T>(key);
    if (hit) {
      await this.trackHit(key, CACHE_TTL['weather']!);
    }
    return hit;
  }

  async setWeather<T>(lat: number, lng: number, datetime: Date, data: T): Promise<void> {
    const key = weatherCacheKey(lat, lng, datetime.toISOString());
    const ttl = CACHE_TTL['weather']!;
    await this.store.set(key, data, ttl);
    await this.trackHit(key, ttl);
  }

  /** Invalidate cached route results for a coordinate/mode pair (SDD §11.2). */
  async invalidateRoute(
    origin: LatLng,
    destination: LatLng,
    mode: RoutingMode,
    datetime: Date,
    maxRoutes = 3,
  ): Promise<void> {
    const key = routeCacheKey(origin, destination, mode, datetime.toISOString(), maxRoutes);
    await this.store.del(key);
    if (process.env['NODE_ENV'] !== 'test') {
      try {
        await this.metadata.invalidate(key);
      } catch {
        // auxiliary
      }
    }
  }

  async invalidateScore(segmentId: string, datetime: Date): Promise<void> {
    const key = scoreCacheKey(segmentId, datetime.toISOString());
    await this.store.del(key);
  }

  /** Invalidate all cached route results (e.g. after flood GIS import). */
  async invalidateAllRoutes(): Promise<number> {
    if (this.store.deleteByPrefix) {
      return this.store.deleteByPrefix('route:');
    }
    return 0;
  }
}
