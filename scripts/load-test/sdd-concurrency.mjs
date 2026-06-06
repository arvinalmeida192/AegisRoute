#!/usr/bin/env node
/**
 * SDD concurrency load — parallel Mumbai route POSTs.
 * Usage: API_BASE=http://127.0.0.1:3000 CONCURRENCY=50 node scripts/load-test/sdd-concurrency.mjs
 */
const API_BASE = process.env['API_BASE'] ?? 'http://127.0.0.1:3000';
const CONCURRENCY = Number(process.env['CONCURRENCY'] ?? 50);
const FAIL_P95_MS = Number(process.env['LATENCY_FAIL_P95_MS'] ?? 5000);
const WARN_ONLY = process.env['LOAD_WARN_ONLY'] === 'true';

const payload = {
  origin: { lat: 19.076, lng: 72.8777 },
  destination: { lat: 19.0896, lng: 72.8656 },
  mode: 'balanced',
};

async function postRoute() {
  const start = performance.now();
  const res = await fetch(`${API_BASE}/api/v1/routes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const elapsed = performance.now() - start;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return elapsed;
}

const durations = await Promise.all(
  Array.from({ length: CONCURRENCY }, () => postRoute()),
);

durations.sort((a, b) => a - b);
const p50 = durations[Math.floor(durations.length * 0.5)]!;
const p95 = durations[Math.floor(durations.length * 0.95)]!;
const p99 = durations[Math.floor(durations.length * 0.99)]!;

console.log(JSON.stringify({
  concurrency: CONCURRENCY,
  p50_ms: Math.round(p50),
  p95_ms: Math.round(p95),
  p99_ms: Math.round(p99),
}, null, 2));

if (p95 > FAIL_P95_MS) {
  const msg = `p95 ${Math.round(p95)}ms exceeds ${FAIL_P95_MS}ms threshold`;
  if (WARN_ONLY) {
    console.warn(`[load] WARN ${msg}`);
  } else {
    console.error(`[load] FAIL ${msg}`);
    process.exit(1);
  }
}
