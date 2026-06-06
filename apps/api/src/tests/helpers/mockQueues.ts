/** No-op queue enqueue mocks for integration tests (no Redis required). */
import { vi } from 'vitest';

export const queueMocks = {
  enqueueWeatherRefresh: vi.fn().mockResolvedValue(undefined),
  enqueueRouteRecompute: vi.fn().mockResolvedValue(undefined),
  enqueueEnvCacheRefresh: vi.fn().mockResolvedValue(undefined),
  enqueueWebSocketBroadcast: vi.fn().mockResolvedValue(undefined),
};
