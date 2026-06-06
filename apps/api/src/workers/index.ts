import { createWorker, QUEUE_NAMES } from '../queues/index.js';
import {
  processEnvCacheRefresh,
  processRouteRecompute,
  processWeatherRefresh,
  processWebSocketBroadcast,
} from './processors.js';

export function startWorkers(): void {
  createWorker(QUEUE_NAMES.WEATHER_REFRESH, processWeatherRefresh, 2);
  createWorker(QUEUE_NAMES.ROUTE_RECOMPUTE, processRouteRecompute, 2);
  createWorker(QUEUE_NAMES.ENV_CACHE_REFRESH, processEnvCacheRefresh, 2);
  createWorker(QUEUE_NAMES.WEBSOCKET_BROADCAST, processWebSocketBroadcast, 4);
  console.warn('[workers] SDD BullMQ workers started');
}
