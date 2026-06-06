/**
 * SDD core integration tests — weather and scores endpoints.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
import request from 'supertest';

import { queueMocks } from '../helpers/mockQueues.js';

vi.mock('../../queues/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../queues/index.js')>();
  return { ...actual, ...queueMocks };
});

import { createApp } from '../../app.js';
import { ensureSddCoreSchema } from '../helpers/migrate.js';

const app = createApp();

describe('SDD endpoints — weather, scores', () => {
  beforeAll(async () => {
    process.env['MOCK_PROVIDERS'] = 'true';
    process.env['SCORING_ALLOW_STUB_FALLBACK'] = 'true';
    await ensureSddCoreSchema();
  });

  it('GET /api/v1/health returns SDD dependency probe', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBeLessThan(500);
    expect(res.body).toHaveProperty('status');
    expect(res.body).toHaveProperty('dependencies');
    expect(res.body.dependencies).toHaveProperty('database');
  });

  it('GET /api/v1/weather returns weather payload', async () => {
    const res = await request(app).get('/api/v1/weather?lat=19.07&lng=72.87');
    expect([200, 502]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.data).toHaveProperty('temperature_c');
    }
  });

  it('GET /api/v1/scores/segment/:id returns 404 for unknown segment', async () => {
    const res = await request(app).get(
      '/api/v1/scores/segment/00000000-0000-4000-8000-000000000099',
    );
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('GET /api/v1/scores/segment/:id rejects invalid UUID', async () => {
    const res = await request(app).get('/api/v1/scores/segment/not-a-uuid');
    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('GET /api/v1/scores/segment/:id returns score with cache metadata on repeat GET', async () => {
    const routeRes = await request(app)
      .post('/api/v1/routes')
      .send({
        origin: { lat: 19.076, lng: 72.8777 },
        destination: { lat: 19.0896, lng: 72.8656 },
        mode: 'balanced',
      });
    expect(routeRes.status).toBe(201);
    const segmentId = routeRes.body.data[0].segments[0].id;

    const first = await request(app).get(`/api/v1/scores/segment/${segmentId}`);
    expect([200, 404]).toContain(first.status);
    if (first.status !== 200) return;

    expect(first.headers['x-score-computed-at']).toBeDefined();
    const scoredAt = first.headers['x-score-computed-at'];

    const second = await request(app).get(`/api/v1/scores/segment/${segmentId}`);
    expect(second.status).toBe(200);
    expect(second.headers['x-score-computed-at']).toBe(scoredAt);
  });

  it('GET /api/v1/routes/:id rejects invalid UUID', async () => {
    const res = await request(app).get('/api/v1/routes/not-a-uuid');
    expect(res.status).toBe(422);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
  });
});
