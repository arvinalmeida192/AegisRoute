#!/usr/bin/env node
/**
 * WebSocket load-test scaffolding — simulates concurrent municipal clients.
 * Usage: node scripts/load-test/websocket-load.mjs [clients] [durationSec]
 */
import WebSocket from 'ws';

const CLIENTS = Number(process.argv[2] ?? 50);
const DURATION_SEC = Number(process.argv[3] ?? 30);
const WS_URL = process.env.WS_URL ?? 'ws://localhost:3001/api/v1/ws';

const stats = { connected: 0, events: 0, errors: 0, pings: 0 };
const sockets = [];

function connectClient(id) {
  const ws = new WebSocket(WS_URL);
  ws.on('open', () => {
    stats.connected += 1;
    ws.send(JSON.stringify({
      type: 'subscribe',
      channels: ['alerts', 'weather', 'environmental', 'incidents'],
    }));
  });
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'event' || msg.type === 'resync') stats.events += 1;
      if (msg.type === 'heartbeat') {
        stats.pings += 1;
        ws.send(JSON.stringify({ type: 'ping' }));
      }
    } catch {
      stats.errors += 1;
    }
  });
  ws.on('error', () => { stats.errors += 1; });
  sockets.push(ws);
}

console.log(`Starting ${CLIENTS} websocket clients for ${DURATION_SEC}s → ${WS_URL}`);
for (let i = 0; i < CLIENTS; i++) connectClient(i);

setTimeout(() => {
  for (const ws of sockets) ws.close();
  console.log(JSON.stringify({ clients: CLIENTS, durationSec: DURATION_SEC, ...stats }, null, 2));
  process.exit(stats.errors > CLIENTS ? 1 : 0);
}, DURATION_SEC * 1000);
