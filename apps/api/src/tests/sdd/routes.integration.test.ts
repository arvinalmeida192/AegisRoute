import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { queueMocks } from '../helpers/mockQueues.js';

vi.mock('../../queues/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../queues/index.js')>();
  return { ...actual, ...queueMocks };
});

import { createApp } from '../../app.js';
import { closeDb } from '../../db/client.js';
import { canConnectToDatabase } from '../helpers/db.js';
import { ensureSddCoreSchema } from '../helpers/migrate.js';

const app = createApp();

let integrationReady = false;

beforeAll(async () => {
  process.env['MOCK_PROVIDERS'] = 'true';
  process.env['SCORING_ALLOW_STUB_FALLBACK'] = 'true';
  const dbOk = await canConnectToDatabase();
  if (!dbOk) {
    integrationReady = false;
    console.warn('[sdd-integration] Skipping — database unreachable');
    return;
  }
  integrationReady = await ensureSddCoreSchema();
  if (!integrationReady) {
    console.warn('[sdd-integration] Skipping — core schema migration failed');
  }
});

afterAll(async () => {
  if (integrationReady) {
    await closeDb();
  }
});

describe('SDD core route workflow (Postgres)', () => {
  it('GET /api/v1/health returns SDD dependency fields', async ({ skip }) => {
    if (!integrationReady) skip();
    const res = await request(app).get('/api/v1/health');
    expect([200, 503]).toContain(res.status);
    expect(res.body).toHaveProperty('status');
    expect(res.body).toHaveProperty('dependencies');
    expect(res.body.dependencies).toHaveProperty('database');
    expect(res.body.dependencies).toHaveProperty('redis');
  });

  it('GET /api/v1/geocode returns place suggestions', async ({ skip }) => {
    if (!integrationReady) skip();
    const res = await request(app).get('/api/v1/geocode?q=Mumbai');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.results)).toBe(true);
  });

  it('POST /api/v1/routes returns ranked routes with segments', async ({ skip }) => {
    if (!integrationReady) skip();
    const res = await request(app)
      .post('/api/v1/routes')
      .send({
        origin: { lat: 19.076, lng: 72.8777 },
        destination: { lat: 19.0896, lng: 72.8656 },
        mode: 'balanced',
      });

    expect(res.status).toBe(201);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].segments.length).toBeGreaterThan(0);
    expect(res.body.meta).toBeDefined();
    expect(res.body.meta.requestId).toBeDefined();
    expect(res.body.meta.routeCount).toBeGreaterThan(0);
  });

  it('GET /api/v1/routes/:id supports ETag', async ({ skip }) => {
    if (!integrationReady) skip();
    const post = await request(app)
      .post('/api/v1/routes')
      .send({
        origin: { lat: 19.076, lng: 72.8777 },
        destination: { lat: 19.0896, lng: 72.8656 },
        mode: 'fastest',
      });

    const routeId = post.body.data[0].id as string;
    const first = await request(app).get(`/api/v1/routes/${routeId}`);
    expect(first.status).toBe(200);
    expect(first.headers.etag).toBeTruthy();

    const second = await request(app)
      .get(`/api/v1/routes/${routeId}`)
      .set('If-None-Match', first.headers.etag as string);
    expect(second.status).toBe(304);
  });
});
