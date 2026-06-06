import rateLimit from 'express-rate-limit';

import { createRateLimitHandler } from './rateLimitHandler.js';
import { createRedisRateLimitStore } from './redisRateLimitStore.js';

const store = createRedisRateLimitStore('aegis:rl:');

const message = {
  type: 'https://aegisroute.dev/errors/rate-limit',
  title: 'Rate Limit Exceeded',
  status: 429,
  detail: 'Too many requests — please retry later',
};

export const apiRateLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  ...(store ? { store } : {}),
  handler: createRateLimitHandler(message),
});

const routesStore = createRedisRateLimitStore('aegis:rl:routes:');

/** Stricter limiter for expensive POST /api/v1/routes computations. */
export const routesRateLimiter = rateLimit({
  windowMs: 60_000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  ...(routesStore ? { store: routesStore } : {}),
  handler: createRateLimitHandler(message),
});
