import type { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(422).json({
        type: 'https://aegisroute.dev/errors/validation',
        title: 'Validation Error',
        status: 422,
        detail: result.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
        instance: req.path,
        requestId: req.requestId,
      });
      return;
    }
    req.query = result.data as typeof req.query;
    next();
  };
}
