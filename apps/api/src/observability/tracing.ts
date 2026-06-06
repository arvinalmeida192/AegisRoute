// =============================================================
// apps/api/src/observability/tracing.ts
// AegisRoute — Distributed tracing hooks (Phase 4)
// =============================================================

import { logger } from './logger.js';

export interface TraceSpan {
  name: string;
  requestId?: string;
  tenantId?: string;
  startMs: number;
  metadata?: Record<string, unknown>;
}

const activeSpans = new Map<string, TraceSpan>();

export function startSpan(name: string, ctx: { requestId?: string; tenantId?: string; metadata?: Record<string, unknown> } = {}): string {
  const id = `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  activeSpans.set(id, {
    name,
    startMs: Date.now(),
    ...(ctx.requestId !== undefined ? { requestId: ctx.requestId } : {}),
    ...(ctx.tenantId !== undefined ? { tenantId: ctx.tenantId } : {}),
    ...(ctx.metadata !== undefined ? { metadata: ctx.metadata } : {}),
  });
  return id;
}

export function endSpan(spanId: string): void {
  const span = activeSpans.get(spanId);
  if (!span) return;
  activeSpans.delete(spanId);
  logger.info(`span:${span.name}`, {
    durationMs: Date.now() - span.startMs,
    ...(span.requestId !== undefined ? { requestId: span.requestId } : {}),
    ...(span.tenantId !== undefined ? { tenantId: span.tenantId } : {}),
    ...span.metadata,
  });
}

export async function withSpan<T>(
  name: string,
  fn: () => Promise<T>,
  ctx: { requestId?: string; tenantId?: string } = {},
): Promise<T> {
  const spanId = startSpan(name, ctx);
  try {
    return await fn();
  } finally {
    endSpan(spanId);
  }
}
