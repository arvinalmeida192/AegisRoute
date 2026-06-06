import { test, expect } from '@playwright/test';

const live = process.env['E2E_LIVE_API'] === 'true';
const apiBase = process.env['E2E_API_BASE'] ?? 'http://127.0.0.1:3000';

test.describe('Live API health', () => {
  test.skip(!live, 'Set E2E_LIVE_API=true to run against a live API');

  test('GET /api/v1/health returns dependency probes', async ({ request }) => {
    const res = await request.get(`${apiBase}/api/v1/health`);
    expect(res.status()).toBeLessThan(500);
    const body = await res.json();
    expect(body).toHaveProperty('dependencies');
    expect(body.dependencies).toHaveProperty('routing');
  });
});
