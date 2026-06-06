// =============================================================
// apps/api/src/observability/logger.ts
// AegisRoute — Structured logging (Phase 4)
// =============================================================

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  requestId?: string;
  tenantId?: string;
  actorId?: string;
  queue?: string;
  jobId?: string;
  websocketId?: string;
  durationMs?: number;
  [key: string]: unknown;
}

function emit(level: LogLevel, message: string, ctx: LogContext = {}): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    service: 'aegisroute-api',
    ...ctx,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, ctx?: LogContext) => emit('debug', msg, ctx),
  info: (msg: string, ctx?: LogContext) => emit('info', msg, ctx),
  warn: (msg: string, ctx?: LogContext) => emit('warn', msg, ctx),
  error: (msg: string, ctx?: LogContext) => emit('error', msg, ctx),
};
