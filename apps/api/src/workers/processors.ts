import type { Job } from 'bullmq';

import { createCacheStore } from '../cache/createCacheStore.js';
import { CacheManager } from '../cache/CacheManager.js';
import { CACHE_TTL } from '../cache/index.js';
import { createOrchestrator } from '../services/bootstrap.js';
import { fetchWeatherWithFallback } from '../providers/weather/index.js';
import { publishEvent } from '../realtime/EventBus.js';
import { STREAM_EVENTS } from '../realtime/EventTypes.js';
import type { LatLng, RoutingMode } from '../types/internal/index.js';

const cache = new CacheManager(createCacheStore());
const orchestrator = createOrchestrator();

export async function processWeatherRefresh(job: Job): Promise<void> {
  const { lat, lng } = job.data as { lat: number; lng: number };
  const key = `weather:refresh:${lat},${lng}`;
  await cache.getOrFetch({
    key,
    ttlSeconds: CACHE_TTL['weather']!,
    fetcher: async () => fetchWeatherWithFallback({ lat, lng }),
  });
}

export async function processRouteRecompute(job: Job): Promise<void> {
  const data = job.data as {
    origin: LatLng;
    destination: LatLng;
    mode: RoutingMode;
    datetime?: string;
  };
  await orchestrator.process({
    origin: data.origin,
    destination: data.destination,
    mode: data.mode,
    ...(data.datetime ? { datetime: new Date(data.datetime) } : {}),
  });
}

export async function processEnvCacheRefresh(job: Job): Promise<void> {
  const { key } = job.data as { key: string };
  await cache.invalidate(key);
}

export async function processWebSocketBroadcast(job: Job): Promise<void> {
  const data = job.data as { type: string; payload: Record<string, unknown> };
  publishEvent({
    type: data.type as (typeof STREAM_EVENTS)[keyof typeof STREAM_EVENTS],
    payload: data.payload,
  });
}
