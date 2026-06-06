/**
 * Staging smoke — real scoring sidecar, no stub fallback.
 * Runs only when RUN_STAGING_SMOKE=true (CI sdd-staging-smoke job).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

import { ensureSddCoreSchema } from '../helpers/migrate.js';

const runStaging = process.env['RUN_STAGING_SMOKE'] === 'true';

describe.runIf(runStaging)('SDD staging smoke — real scoring sidecar', () => {
  let app: Express;

  beforeAll(async () => {
    process.env['MOCK_PROVIDERS'] = 'true';
    process.env['SCORING_ALLOW_STUB_FALLBACK'] = 'false';
    process.env['SCORING_SERVICE_URL'] ??= 'http://127.0.0.1:8000';
    await ensureSddCoreSchema();
    const mod = await import('../../app.js');
    app = mod.createApp();
  });

  it('POST /routes uses sidecar scoring (not stub FRS=0.1)', async () => {
    const res = await request(app)
      .post('/api/v1/routes')
      .send({
        origin: { lat: 19.076, lng: 72.8777 },
        destination: { lat: 19.0896, lng: 72.8656 },
        mode: 'balanced',
      });

    expect(res.status).toBe(201);
    expect(res.body.meta?.pipeline?.scoringUsedStubFallback).toBe(false);

    const frsValues = res.body.data.flatMap(
      (route: { segments: Array<{ frs: number }> }) => route.segments.map((s) => s.frs),
    );
    expect(frsValues.length).toBeGreaterThan(0);
    expect(frsValues.some((v: number) => v !== 0.1)).toBe(true);
  });
});
