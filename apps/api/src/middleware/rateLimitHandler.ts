import type { Request, Response, NextFunction } from 'express';
import type { Options } from 'express-rate-limit';

export interface RateLimitMessage {
  type: string;
  title: string;
  status: number;
  detail: string;
}

export function createRateLimitHandler(message: RateLimitMessage) {
  return (
    _req: Request,
    res: Response,
    _next: NextFunction,
    options: Options,
  ): void => {
    const retryAfterSec = Math.max(1, Math.ceil(options.windowMs / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json(message);
  };
}
