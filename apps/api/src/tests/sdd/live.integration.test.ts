/**
 * SDD live integration — real OSRM + scoring sidecar + Mumbai flood GIS (no mocks).
 * Run with RUN_LIVE_INTEGRATION=true in CI/staging only.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

import { createApp } from '../../app.js';
import { ensureSddCoreSchema } from '../helpers/migrate.js';
import { postRoutesResponseSchema } from '../../validation/openapi/sddContracts.js';

const runLive = process.env['RUN_LIVE_INTEGRATION'] === 'true';

describe.runIf(runLive)('SDD live integration (Mumbai, no mocks)', () => {
  const app = createApp();

  beforeAll(async () => {
    process.env['MOCK_PROVIDERS'] = 'false';
    process.env['SCORING_ALLOW_STUB_FALLBACK'] = 'false';
    process.env['OSRM_BASE_URL'] = process.env['OSRM_BASE_URL'] ?? 'http://router.project-osrm.org';
    process.env['ROUTING_PROVIDER'] = 'osrm';
    await ensureSddCoreSchema();
  });

  it('POST /api/v1/routes returns non-degraded Mumbai route with postgis flood data', async () => {
    const start = Date.now();
    const res = await request(app)
      .post('/api/v1/routes')
      .send({
        origin: { lat: 19.076, lng: 72.8777 },
        destination: { lat: 19.0896, lng: 72.8656 },
        mode: 'balanced',
      });

    const elapsed = Date.now() - start;
    expect(res.status).toBe(201);
    expect(postRoutesResponseSchema.safeParse(res.body).success).toBe(true);

    const seg = res.body.data[0].segments[0];
    expect(seg.frs).toBeGreaterThan(0);
    expect(seg.frs_normalized).toBeLessThanOrEqual(1);
    expect(seg.frs).toBeGreaterThan(1);

    const floodSource = res.body.meta?.pipeline?.floodDataSource;
    expect(floodSource).not.toBe('demo_fixture');

    if (elapsed > 5000) {
      console.warn(`[live] route POST took ${elapsed}ms (>5s SDD target)`);
    }
  }, 30_000);
});
