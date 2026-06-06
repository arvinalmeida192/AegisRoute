import { create } from 'zustand';
import { RouteResult, AppError } from '@/types';
import { apiClient } from '@/services/api/client';
import type { RouteRequest } from '@/types';

interface RouteState {
  routes: RouteResult[];
  selectedRouteId: string | null;
  selectedSegmentId: string | null;
  loading: boolean;
  error: AppError | null;
  lastRequest: RouteRequest | null;
}

interface RouteActions {
  fetchRoutes: (request: RouteRequest) => Promise<void>;
  retryLastSearch: () => Promise<void>;
  selectRoute: (id: string) => void;
  selectSegment: (id: string | null) => void;
  clearRoutes: () => void;
  clearError: () => void;
}

export type RouteStore = RouteState & RouteActions;

export const useRouteStore = create<RouteStore>((set) => ({
  // ─── State ────────────────────────────────────────────────────────────
  routes: [],
  selectedRouteId: null,
  selectedSegmentId: null,
  loading: false,
  error: null,
  lastRequest: null,

  // ─── Actions ──────────────────────────────────────────────────────────
  fetchRoutes: async (request) => {
    set({ loading: true, error: null, lastRequest: request });
    try {
      const routes = await apiClient.postRoutes(request);
      const selectedRouteId = routes.find((r) => r.recommended)?.id ?? routes[0]?.id ?? null;
      set({ routes, loading: false, selectedRouteId });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch routes';
      set({
        loading: false,
        error: { message, retryable: true },
        routes: [],
      });
    }
  },

  retryLastSearch: async () => {
    const { lastRequest, fetchRoutes } = useRouteStore.getState();
    if (!lastRequest) return;
    await fetchRoutes(lastRequest);
  },

  selectRoute: (id) => set({ selectedRouteId: id }),

  selectSegment: (id) => set({ selectedSegmentId: id }),

  clearRoutes: () => set({ routes: [], selectedRouteId: null, selectedSegmentId: null, error: null }),

  clearError: () => set({ error: null }),
}));
