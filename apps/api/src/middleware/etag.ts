import { createHash } from 'crypto';
import type { Request, Response, NextFunction } from 'express';

function computeEtag(body: unknown): string {
  const json = JSON.stringify(body);
  return `"${createHash('sha256').update(json).digest('hex').slice(0, 16)}"`;
}

/** Conditional GET with ETag for cacheable read endpoints (SDD §11). */
export function sendWithEtag(req: Request, res: Response, body: unknown, maxAgeSec = 60): Response {
  const etag = computeEtag(body);
  res.set('ETag', etag);
  res.set('Cache-Control', `private, max-age=${maxAgeSec}`);

  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch === etag) {
    return res.status(304).end();
  }

  return res.json(body);
}

export function etagMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.locals['sendWithEtag'] = sendWithEtag;
  next();
}
