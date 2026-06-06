/**
 * SDD OpenAPI structural contract tests — core endpoints.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { queueMocks } from '../helpers/mockQueues.js';

vi.mock('../../queues/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../queues/index.js')>();
  return { ...actual, ...queueMocks };
});

import { createApp } from '../../app.js';
import { ensureSddCoreSchema } from '../helpers/migrate.js';
import {
  getRouteByIdResponseSchema,
  healthStatusSchema,
  postRoutesResponseSchema,
  problemJsonSchema,
  segmentScoreResponseSchema,
  weatherResponseSchema,
} from '../../validation/openapi/sddContracts.js';

const app = createApp();

describe('SDD OpenAPI contract — core endpoints', () => {
  let routeId: string;
  let segmentId: string;

  beforeAll(async () => {
    process.env['MOCK_PROVIDERS'] ??= 'true';
    process.env['SCORING_ALLOW_STUB_FALLBACK'] ??= 'true';
    await ensureSddCoreSchema();
  });

  it('GET /api/v1/health matches HealthStatus', async () => {
    const res = await request(app).get('/api/v1/health');
    expect([200, 503]).toContain(res.status);
    expect(healthStatusSchema.safeParse(res.body).success).toBe(true);
  });

  it('POST /api/v1/routes returns { data, meta } with 201', async () => {
    const res = await request(app)
      .post('/api/v1/routes')
      .send({
        origin: { lat: 19.076, lng: 72.8777 },
        destination: { lat: 19.0896, lng: 72.8656 },
        mode: 'balanced',
      });

    expect(res.status).toBe(201);
    expect(res.headers['x-route-count']).toBeDefined();
    const parsed = postRoutesResponseSchema.safeParse(res.body);
    expect(parsed.success).toBe(true);
    expect(res.body.data[0].segments[0].frs).toBeGreaterThan(1);
    expect(res.body.data[0].segments[0].frs_normalized).toBeLessThanOrEqual(1);
    routeId = res.body.data[0].id;
    segmentId = res.body.data[0].segments[0].id;
  });

  it('GET /api/v1/routes/:id returns { data } with ETag', async () => {
    const res = await request(app).get(`/api/v1/routes/${routeId}`);
    expect(res.status).toBe(200);
    expect(res.headers['etag']).toBeDefined();
    expect(getRouteByIdResponseSchema.safeParse(res.body).success).toBe(true);
  });

  it('GET /api/v1/weather returns wrapped WeatherDTO', async () => {
    const res = await request(app).get('/api/v1/weather?lat=19.07&lng=72.87');
    expect([200, 502]).toContain(res.status);
    if (res.status === 200) {
      expect(weatherResponseSchema.safeParse(res.body).success).toBe(true);
    }
  });

  it('GET /api/v1/scores/segment/:id returns score envelope or problem+json 404', async () => {
    const res = await request(app).get(
      `/api/v1/scores/segment/${segmentId}`,
    );
    expect([200, 404]).toContain(res.status);
    if (res.status === 200) {
      expect(segmentScoreResponseSchema.safeParse(res.body).success).toBe(true);
    } else {
      expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
      expect(problemJsonSchema.safeParse(res.body).success).toBe(true);
    }
  });

  it('GET /api/v1/routes/:id rejects invalid UUID with problem+json', async () => {
    const res = await request(app).get('/api/v1/routes/not-a-uuid');
    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  });
});
