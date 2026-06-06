import type { Request, Response, NextFunction } from 'express';
import { ZodError, ZodSchema } from 'zod';

import { sendProblem, problemFromRequest } from '../utils/problemJson.js';

function validationProblem(req: Request, error: ZodError) {
  return problemFromRequest(req, {
    type: 'https://aegisroute.dev/errors/validation',
    title: 'Validation Error',
    status: 422,
    detail: error.issues.map((e) => `${e.path.map(String).join('.')}: ${e.message}`).join('; '),
    errors: error.issues.map((e) => ({
      field: e.path.map(String).join('.'),
      message: e.message,
    })),
  });
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      sendProblem(res, validationProblem(req, result.error));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      sendProblem(res, validationProblem(req, result.error));
      return;
    }
    req.params = result.data as typeof req.params;
    next();
  };
}
