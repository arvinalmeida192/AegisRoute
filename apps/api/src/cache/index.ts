// =============================================================
// apps/api/src/cache/index.ts
// AegisRoute — Cache orchestration scaffolding (Phase 2 Part B)
//
// Defines:
//   - TTL configuration
//   - Cache-key generators
//   - ICacheStore abstraction (Redis wired in Phase 3)
// =============================================================

import { createHash } from 'crypto';

import type { LatLng, RoutingMode } from '../types/internal/index.js';

// -------------------------------------------------------------
// TTL config
// -------------------------------------------------------------

export const CACHE_TTL: Record<string, number> = {
  route:   300,   // 5 min
  score:   3600,  // 1 hour
  weather: 600,   // 10 min
  forecast: 900, // 15 min (hourly Open-Meteo)
  tile:    86400, // 24 hours (static environmental tiles)
  geocode: 3600,  // 1 hour — place names are stable
} as const;

// -------------------------------------------------------------
// Cache key generators
// -------------------------------------------------------------

/** Geohash-style bucket (4 decimal places ≈ 11m) */
function geoBucket(lat: number, lng: number): string {
  return `${roundCoord(lat)},${roundCoord(lng)}`;
}

/** Datetime hour bucket for cache stability */
function timeBucket(datetimeISO: string): string {
  return datetimeISO.slice(0, 13);
}

/** SHA256 deterministic cache key */
function shaKey(parts: string[]): string {
  return createHash('sha256').update(parts.join(':')).digest('hex').slice(0, 32);
}

/** Stable key for a route request */
export function routeCacheKey(
  origin:      LatLng,
  destination: LatLng,
  mode:        RoutingMode,
  datetimeISO: string,
  maxRoutes = 3,
): string {
  return `route:${shaKey([
    geoBucket(origin.lat, origin.lng),
    geoBucket(destination.lat, destination.lng),
    mode,
    timeBucket(datetimeISO),
    String(maxRoutes),
  ])}`;
}

/** Key for a segment's score */
export function scoreCacheKey(segmentId: string, datetimeISO: string): string {
  return `score:${shaKey([segmentId, timeBucket(datetimeISO)])}`;
}

/** Key for weather data near a coordinate */
export function weatherCacheKey(lat: number, lng: number, datetimeISO: string): string {
  return `weather:${shaKey([geoBucket(lat, lng), timeBucket(datetimeISO)])}`;
}

/** Key for hourly forecast series at a coordinate */
export function forecastCacheKey(lat: number, lng: number, departureHourISO: string): string {
  return `forecast:${shaKey([lat.toFixed(3), lng.toFixed(3), timeBucket(departureHourISO)])}`;
}

export function tileCacheKey(layer: string, z: number, x: number, y: number): string {
  return `tile:${shaKey([layer, String(z), String(x), String(y)])}`;
}

/** Key for forward-geocode autocomplete queries */
export function geocodeCacheKey(query: string, limit: number): string {
  return `geocode:${shaKey([query.trim().toLowerCase(), String(limit)])}`;
}

// -------------------------------------------------------------
// Cache store abstraction
// -------------------------------------------------------------

export interface ICacheStore {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  deleteByPrefix?(prefix: string): Promise<number>;
}

// -------------------------------------------------------------
// No-op in-memory store (Phase 2B placeholder)
// -------------------------------------------------------------

export class MemoryCacheStore implements ICacheStore {
  private store = new Map<string, { value: unknown; expiresAt: number }>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry || Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async exists(key: string): Promise<boolean> {
    return (await this.get(key)) !== null;
  }

  async deleteByPrefix(prefix: string): Promise<number> {
    let count = 0;
    for (const key of [...this.store.keys()]) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        count++;
      }
    }
    return count;
  }
}

// -------------------------------------------------------------
// Helpers
// -------------------------------------------------------------

/** Rounds coordinate to 4 decimal places (~11 m precision) */
function roundCoord(v: number): string {
  return v.toFixed(4);
}
