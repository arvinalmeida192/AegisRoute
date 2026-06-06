// =============================================================
// apps/api/src/queues/index.ts
// SDD BullMQ queues only
// =============================================================

import { Queue, Worker, type Job } from 'bullmq';

import { loadRedisConfig } from '../config/redis.js';

export const QUEUE_NAMES = {
  WEATHER_REFRESH: 'weather-refresh',
  ROUTE_RECOMPUTE: 'route-recompute',
  ENV_CACHE_REFRESH: 'environmental-cache-refresh',
  WEBSOCKET_BROADCAST: 'websocket-broadcast',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

function connectionOptions() {
  const config = loadRedisConfig();
  return { url: config.url, maxRetriesPerRequest: null as null };
}

export function createQueue(name: QueueName): Queue {
  return new Queue(name, {
    connection: connectionOptions(),
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 50,
    },
  });
}

export function createWorker(
  name: QueueName,
  processor: (job: Job) => Promise<void>,
  concurrency = 2,
): Worker {
  return new Worker(name, processor, {
    connection: connectionOptions(),
    concurrency,
  });
}

export async function enqueueWeatherRefresh(payload: Record<string, unknown>): Promise<void> {
  const q = createQueue(QUEUE_NAMES.WEATHER_REFRESH);
  await q.add('refresh', payload);
  await q.close();
}

export async function enqueueRouteRecompute(payload: Record<string, unknown>): Promise<void> {
  const q = createQueue(QUEUE_NAMES.ROUTE_RECOMPUTE);
  await q.add('recompute', payload);
  await q.close();
}

export async function enqueueEnvCacheRefresh(payload: Record<string, unknown>): Promise<void> {
  const q = createQueue(QUEUE_NAMES.ENV_CACHE_REFRESH);
  await q.add('refresh', payload, { jobId: `env-cache-${payload['key'] ?? Date.now()}` });
  await q.close();
}

export async function enqueueWebSocketBroadcast(payload: Record<string, unknown>): Promise<void> {
  const q = createQueue(QUEUE_NAMES.WEBSOCKET_BROADCAST);
  await q.add('broadcast', payload);
  await q.close();
}
