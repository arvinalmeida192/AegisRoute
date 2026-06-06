// RFC 7807 Problem Details — application/problem+json responses

import type { Response } from 'express';

export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  requestId?: string;
  field?: string;
  errors?: Array<{ field: string; message: string }>;
}

export function sendProblem(res: Response, problem: ProblemDetail): Response {
  const body: ProblemDetail = { ...problem };
  if (body.requestId === undefined) delete body.requestId;
  if (body.field === undefined) delete body.field;
  if (body.instance === undefined) delete body.instance;
  if (body.errors === undefined) delete body.errors;
  return res
    .status(problem.status)
    .type('application/problem+json')
    .json(body);
}

/** Build problem payload with optional requestId (exactOptionalPropertyTypes-safe). */
export function problemFromRequest(
  req: { path: string; requestId?: string },
  partial: Omit<ProblemDetail, 'instance' | 'requestId'>,
): ProblemDetail {
  return {
    ...partial,
    instance: req.path,
    ...(req.requestId !== undefined ? { requestId: req.requestId } : {}),
  };
}
