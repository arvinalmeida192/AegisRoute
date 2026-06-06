// SDD real-time event types

export const STREAM_EVENTS = {
  ROUTE_UPDATED: 'route.updated',
  ROUTE_INVALIDATED: 'route.invalidated',
  WEATHER_UPDATED: 'weather.updated',
  ENVIRONMENTAL_CHANGED: 'environmental.changed',
} as const;

export type StreamEventType = (typeof STREAM_EVENTS)[keyof typeof STREAM_EVENTS];

export interface StreamEvent<T = Record<string, unknown>> {
  id: string;
  type: StreamEventType;
  tenantId: string | null;
  channel: string;
  payload: T;
  timestamp: string;
  requestId?: string;
}

export type SubscriptionChannel = 'weather' | 'environmental';
