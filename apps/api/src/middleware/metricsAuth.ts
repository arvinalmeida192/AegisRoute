import type { Request, Response, NextFunction } from 'express';

/**
 * When METRICS_TOKEN is set, require `Authorization: Bearer <token>` or `X-Metrics-Token: <token>`.
 * When unset (dev), metrics endpoint remains open.
 */
export function metricsAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  const expected = process.env['METRICS_TOKEN'];
  if (!expected) {
    next();
    return;
  }

  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : null;
  const headerToken = typeof req.headers['x-metrics-token'] === 'string'
    ? req.headers['x-metrics-token']
    : null;

  if (bearer === expected || headerToken === expected) {
    next();
    return;
  }

  res.status(401).json({ error: 'Unauthorized' });
}
