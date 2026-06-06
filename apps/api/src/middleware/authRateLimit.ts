import rateLimit from 'express-rate-limit';

import { createRateLimitHandler } from './rateLimitHandler.js';
import { createRedisRateLimitStore } from './redisRateLimitStore.js';

const store = createRedisRateLimitStore('aegis:rl:auth:');

const message = {
  type: 'https://aegisroute.dev/errors/rate-limit',
  title: 'Rate Limit Exceeded',
  status: 429,
  detail: 'Too many authentication attempts — please retry later',
};

/** Strict limiter for server-side auth actions (not profile reads). */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  ...(store ? { store } : {}),
  handler: createRateLimitHandler(message),
});
