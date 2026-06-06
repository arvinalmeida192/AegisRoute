import { afterEach, describe, expect, it, vi } from 'vitest';

describe('createOrchestrator bootstrap', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.resetModules();
  });

  it('creates a real route provider when OSRM_BASE_URL is unset', async () => {
    delete process.env['OSRM_BASE_URL'];
    delete process.env['MOCK_PROVIDERS'];
    process.env['ROUTING_PROVIDER'] = 'osrm';

    const { createOrchestrator } = await import('../../services/bootstrap.js');
    const orchestrator = createOrchestrator();
    expect(orchestrator).toBeDefined();
  });

  it('returns orchestrator without provider when google-directions has no API key', async () => {
    delete process.env['GOOGLE_MAPS_API_KEY'];
    process.env['ROUTING_PROVIDER'] = 'google-directions';
    process.env['MOCK_PROVIDERS'] = 'false';

    const { createOrchestrator } = await import('../../services/bootstrap.js');
    const orchestrator = createOrchestrator();
    expect(orchestrator).toBeDefined();
  });
});
