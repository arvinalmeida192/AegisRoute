// =============================================================
// apps/api/src/websocket/WebSocketServer.ts
// AegisRoute — Production WebSocket server (Phase 4)
// =============================================================

import crypto from 'crypto';
import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';

import { verifyFirebaseIdToken } from '../auth/verifyFirebaseToken.js';
import { isFirebaseConfigured } from '../config/firebase.js';
import { logger } from '../observability/logger.js';
import { websocketConnections } from '../observability/metrics.js';
import { getRecentEvents, publishEvent, subscribe } from '../realtime/EventBus.js';
import type { SubscriptionChannel } from '../realtime/EventTypes.js';
import type { StreamEvent } from '../realtime/EventTypes.js';
import { requireWebSocketAuth } from '../config/env.js';

interface ClientState {
  id: string;
  tenantId: string | null;
  channels: Set<SubscriptionChannel>;
  lastAckId: string | null;
  lastHeartbeat: number;
}

interface WsAuthContext {
  sub: string;
  role?: string;
}

const clients = new Map<WebSocket, ClientState>();
const HEARTBEAT_INTERVAL_MS = 30_000;
const HEARTBEAT_TIMEOUT_MS = 90_000;

let wss: WebSocketServer | null = null;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

async function parseFirebaseToken(token: string | undefined): Promise<WsAuthContext | null> {
  if (!token) return null;
  if (!isFirebaseConfigured()) return null;
  try {
    const verified = await verifyFirebaseIdToken(token);
    return { sub: verified.uid, role: verified.role };
  } catch {
    return null;
  }
}

function send(ws: WebSocket, msg: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastToClients(event: StreamEvent): void {
  for (const [ws, state] of clients) {
    if (!state.channels.has(event.channel as SubscriptionChannel)) continue;
    if (state.tenantId && event.tenantId && state.tenantId !== event.tenantId) continue;
    send(ws, { type: 'event', event });
  }
}

export function attachWebSocketServer(server: HttpServer): WebSocketServer {
  wss = new WebSocketServer({ server, path: '/api/v1/ws' });

  subscribe('weather', broadcastToClients);
  subscribe('environmental', broadcastToClients);

  wss.on('connection', (ws, req) => {
    void (async () => {
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      const token = url.searchParams.get('token') ?? undefined;
      const auth = await parseFirebaseToken(token);

      if (requireWebSocketAuth() && !auth) {
        send(ws, { type: 'error', code: 'unauthorized', detail: 'Valid Firebase ID token required' });
        ws.close(4401, 'Unauthorized');
        return;
      }

      const state: ClientState = {
        id: crypto.randomUUID(),
        tenantId: auth?.sub ?? url.searchParams.get('tenantId'),
        channels: new Set(),
        lastAckId: null,
        lastHeartbeat: Date.now(),
      };
      clients.set(ws, state);
      websocketConnections.inc({ tenant: state.tenantId ?? 'global' });

      send(ws, {
        type: 'connected',
        clientId: state.id,
        authenticated: !!auth,
        heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(String(raw)) as {
            type: string;
            channels?: SubscriptionChannel[];
            since?: string;
            eventId?: string;
          };

          if (msg.type === 'ping') {
            state.lastHeartbeat = Date.now();
            send(ws, { type: 'pong', ts: new Date().toISOString() });
            return;
          }

          if (msg.type === 'subscribe' && msg.channels) {
            for (const ch of msg.channels) state.channels.add(ch);
            send(ws, { type: 'subscribed', channels: [...state.channels] });

            const backlog = getRecentEvents({
              ...(state.tenantId !== null ? { tenantId: state.tenantId } : {}),
              ...(msg.since !== undefined ? { since: msg.since } : {}),
              limit: 50,
            });
            if (backlog.length) send(ws, { type: 'resync', events: backlog });
            return;
          }

          if (msg.type === 'ack' && msg.eventId) {
            state.lastAckId = msg.eventId;
            return;
          }

          if (msg.type === 'unsubscribe' && msg.channels) {
            for (const ch of msg.channels) state.channels.delete(ch);
            send(ws, { type: 'unsubscribed', channels: [...state.channels] });
          }
        } catch (err) {
          logger.warn('websocket_message_error', { error: String(err) });
        }
      });

      ws.on('close', () => {
        clients.delete(ws);
        websocketConnections.dec({ tenant: state.tenantId ?? 'global' });
      });
    })();
  });

  if (!heartbeatTimer) {
    heartbeatTimer = setInterval(() => {
      const now = Date.now();
      for (const [ws, state] of clients) {
        if (now - state.lastHeartbeat > HEARTBEAT_TIMEOUT_MS) {
          ws.terminate();
          continue;
        }
        send(ws, { type: 'heartbeat', ts: new Date().toISOString() });
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  logger.info('websocket_server_started', { path: '/api/v1/ws' });
  return wss;
}

export function getWebSocketHealth(): {
  status: string;
  connections: number;
  clients: Array<{ id: string; tenantId: string | null; channels: string[] }>;
} {
  return {
    status: wss ? 'ok' : 'not_started',
    connections: clients.size,
    clients: [...clients.values()].map((c) => ({
      id: c.id,
      tenantId: c.tenantId,
      channels: [...c.channels],
    })),
  };
}

export function emitAndBroadcast(input: Parameters<typeof publishEvent>[0]): StreamEvent {
  return publishEvent(input);
}
