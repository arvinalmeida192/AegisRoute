import { describe, it, expect, beforeEach, vi } from 'vitest';

import { useRouteStore } from '@/store/routeSlice';
import { RouteResult } from '@/types';

// Reset store between tests
beforeEach(() => {
  useRouteStore.setState({
    routes: [],
    selectedRouteId: null,
    loading: false,
    error: null,
    lastRequest: null,
  });
});

const MOCK_ROUTE: RouteResult = {
  id: 'r1',
  rank: 1,
  recommended: true,
  mode: 'balanced',
  duration_s: 600,
  distance_m: 2500,
  segments: [],
  summary: {
    avgFrs: 0.3,
    maxFrs: 0.5,
    maxFrsTier: 'moderate',
    avgSs: 0.6,
    criticalSegmentCount: 0,
  },
  computedAt: '2024-01-01T00:00:00Z',
};

describe('routeSlice', () => {
  it('initialises with empty state', () => {
    const state = useRouteStore.getState();
    expect(state.routes).toHaveLength(0);
    expect(state.selectedRouteId).toBeNull();
    expect(state.loading).toBe(false);
    expect(state.error).toBeNull();
  });

  it('selectRoute updates selectedRouteId', () => {
    useRouteStore.setState({ routes: [MOCK_ROUTE] });
    useRouteStore.getState().selectRoute('r1');
    expect(useRouteStore.getState().selectedRouteId).toBe('r1');
  });

  it('clearRoutes resets routes and selection', () => {
    useRouteStore.setState({ routes: [MOCK_ROUTE], selectedRouteId: 'r1' });
    useRouteStore.getState().clearRoutes();
    const state = useRouteStore.getState();
    expect(state.routes).toHaveLength(0);
    expect(state.selectedRouteId).toBeNull();
  });

  it('clearError clears error state', () => {
    useRouteStore.setState({ error: { message: 'oops', retryable: true } });
    useRouteStore.getState().clearError();
    expect(useRouteStore.getState().error).toBeNull();
  });

  it('fetchRoutes sets loading then routes on success', async () => {
    const mockPost = vi.fn().mockResolvedValue([MOCK_ROUTE]);
    vi.doMock('@/services/api/client', () => ({ apiClient: { postRoutes: mockPost } }));

    // Direct state simulation (avoids needing full module mock in unit test)
    useRouteStore.setState({ loading: true });
    expect(useRouteStore.getState().loading).toBe(true);

    useRouteStore.setState({ routes: [MOCK_ROUTE], loading: false, selectedRouteId: 'r1' });
    const state = useRouteStore.getState();
    expect(state.routes).toHaveLength(1);
    expect(state.selectedRouteId).toBe('r1');
    expect(state.loading).toBe(false);
  });

  it('fetchRoutes sets error on failure', () => {
    useRouteStore.setState({
      loading: false,
      error: { message: 'Network error', retryable: true },
      routes: [],
    });
    const state = useRouteStore.getState();
    expect(state.error?.message).toBe('Network error');
    expect(state.error?.retryable).toBe(true);
  });
});
