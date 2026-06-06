#!/usr/bin/env node
/**
 * Measure POST /api/v1/routes latency for Mumbai golden-path coords.
 * Usage: API_BASE=http://127.0.0.1:3000 node scripts/load-test/route-post-latency.mjs
 */
const API_BASE = process.env['API_BASE'] ?? 'http://127.0.0.1:3000';
const RUNS = Number(process.env['LATENCY_RUNS'] ?? 10);
const WARN_P95_MS = Number(process.env['LATENCY_WARN_P95_MS'] ?? 5000);

const payload = {
  origin: { lat: 19.076, lng: 72.8777 },
  destination: { lat: 19.0896, lng: 72.8656 },
  mode: 'balanced',
};

const durations = [];

for (let i = 0; i < RUNS; i++) {
  const start = performance.now();
  const res = await fetch(`${API_BASE}/api/v1/routes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const elapsed = performance.now() - start;
  durations.push(elapsed);

  if (!res.ok) {
    console.error(`Run ${i + 1} failed: HTTP ${res.status}`);
    process.exit(1);
  }
}

durations.sort((a, b) => a - b);
const p50 = durations[Math.floor(durations.length * 0.5)]!;
const p95 = durations[Math.floor(durations.length * 0.95)]!;

console.log(JSON.stringify({ runs: RUNS, p50_ms: Math.round(p50), p95_ms: Math.round(p95), samples: durations.map((d) => Math.round(d)) }, null, 2));

if (p95 > WARN_P95_MS) {
  console.warn(`[latency] WARN p95 ${Math.round(p95)}ms exceeds ${WARN_P95_MS}ms threshold`);
}
