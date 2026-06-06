// =============================================================
// apps/api/src/realtime/EventBus.ts
// AegisRoute — Internal event bus for real-time streaming (SDD)
// =============================================================

import crypto from 'crypto';

import { logger } from '../observability/logger.js';
import type { StreamEvent, StreamEventType, SubscriptionChannel } from './EventTypes.js';

type EventHandler = (event: StreamEvent) => void | Promise<void>;

const handlers = new Map<SubscriptionChannel, Set<EventHandler>>();
const recentEvents: StreamEvent[] = [];
const MAX_BUFFER = 500;

export function channelForEvent(type: StreamEventType): SubscriptionChannel {
  if (type.startsWith('weather')) return 'weather';
  return 'environmental';
}

export function publishEvent(input: {
  type: StreamEventType;
  tenantId?: string | null;
  payload: Record<string, unknown>;
  requestId?: string;
}): StreamEvent {
  const channel = channelForEvent(input.type);
  const event: StreamEvent = {
    id: crypto.randomUUID(),
    type: input.type,
    tenantId: input.tenantId ?? null,
    channel,
    payload: input.payload,
    timestamp: new Date().toISOString(),
    ...(input.requestId !== undefined ? { requestId: input.requestId } : {}),
  };

  recentEvents.push(event);
  if (recentEvents.length > MAX_BUFFER) recentEvents.shift();

  const channelHandlers = handlers.get(channel);
  if (channelHandlers) {
    for (const h of channelHandlers) {
      void Promise.resolve(h(event)).catch((err) =>
        logger.error('event_handler_failed', {
          ...(input.requestId !== undefined ? { requestId: input.requestId } : {}),
          error: String(err),
        }),
      );
    }
  }

  logger.debug('event_published', {
    type: input.type,
    channel,
    ...(input.tenantId != null ? { tenantId: input.tenantId } : {}),
  });
  return event;
}

export function subscribe(channel: SubscriptionChannel, handler: EventHandler): () => void {
  if (!handlers.has(channel)) handlers.set(channel, new Set());
  handlers.get(channel)!.add(handler);
  return () => handlers.get(channel)?.delete(handler);
}

export function getRecentEvents(opts: {
  channel?: SubscriptionChannel;
  tenantId?: string;
  since?: string;
  limit?: number;
} = {}): StreamEvent[] {
  const { channel, tenantId, since, limit: limitOpt } = opts;
  let events = [...recentEvents];
  if (channel !== undefined) events = events.filter((e) => e.channel === channel);
  if (tenantId !== undefined) {
    events = events.filter((e) => e.tenantId === tenantId || e.tenantId === null);
  }
  if (since !== undefined) events = events.filter((e) => e.timestamp >= since);
  const limit = limitOpt ?? 100;
  return events.slice(-limit);
}
