import { describe, it, expect, vi, beforeEach } from 'vitest';

import { apiClient, setAuthTokenProvider } from '@/services/api/client';

describe('apiClient', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setAuthTokenProvider(null);
  });

  it('postRoutes sends POST to /api/v1/routes', async () => {
    const mockRoutes = [{ id: 'r1' }];
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        data: mockRoutes,
        meta: { requestId: 'req-1', computedAt: new Date().toISOString(), routeCount: 1, degraded: false },
      }),
    } as Response);

    const result = await apiClient.postRoutes({
      origin: { lat: 19.07, lng: 72.88 },
      destination: { lat: 19.10, lng: 72.90 },
      mode: 'balanced',
    });

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/routes',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(result).toEqual(mockRoutes);
  });

  it('geocode works without auth token provider', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        results: [{ label: 'Mumbai', lat: 19.07, lng: 72.88 }],
      }),
    } as Response);

    const results = await apiClient.geocode('Mumbai');
    expect(results).toHaveLength(1);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/v1/geocode?q=Mumbai',
      expect.objectContaining({
        headers: expect.not.objectContaining({ Authorization: expect.any(String) }),
      }),
    );
  });

  it('continues when token provider throws (unconfigured Firebase)', async () => {
    setAuthTokenProvider(async () => {
      throw new Error('Firebase client is not configured');
    });

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [{ id: 'r1' }] }),
    } as Response);

    await apiClient.postRoutes({
      origin: { lat: 19.07, lng: 72.88 },
      destination: { lat: 19.10, lng: 72.90 },
      mode: 'balanced',
    });

    expect(global.fetch).toHaveBeenCalled();
    const init = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![1] as {
      headers?: Record<string, string>;
    };
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it('attaches Bearer token when provider returns a token', async () => {
    setAuthTokenProvider(async () => 'test-token');

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: [] }),
    } as Response);

    await apiClient.postRoutes({
      origin: { lat: 19.07, lng: 72.88 },
      destination: { lat: 19.10, lng: 72.90 },
      mode: 'balanced',
    });

    const init = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0]![1] as {
      headers?: Record<string, string>;
    };
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer test-token');
  });

  it('throws ApiError on non-ok response', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ detail: 'Service unavailable' }),
    } as Response);

    await expect(
      apiClient.postRoutes({
        origin: { lat: 0, lng: 0 },
        destination: { lat: 1, lng: 1 },
        mode: 'fastest',
      }),
    ).rejects.toThrow('Service unavailable');
  });
});
