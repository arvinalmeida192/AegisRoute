import {
  RouteRequest,
  RouteResult,
} from '@/types';
import type { RecentSearch, SavedPlace, UserProfile } from '@/types/user';

const API_ROOT = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const BASE_URL = API_ROOT ? `${API_ROOT}/api/v1` : '/api/v1';
const ROUTE_REQUEST_TIMEOUT_MS = 120_000;

type GeocodeResult = Array<{ label: string; lat: number; lng: number }>;
const geocodeResultCache = new Map<string, GeocodeResult>();
const geocodeInflight = new Map<string, Promise<GeocodeResult>>();

let authTokenProvider: ((forceRefresh?: boolean) => Promise<string | null>) | null = null;

export function setAuthTokenProvider(
  provider: ((forceRefresh?: boolean) => Promise<string | null>) | null,
): void {
  authTokenProvider = provider;
}

function geocodeCacheKey(query: string): string {
  return query.trim().toLowerCase();
}

class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function authHeaders(forceRefresh = false): Promise<Record<string, string>> {
  if (!authTokenProvider) return {};
  try {
    const token = await authTokenProvider(forceRefresh);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs?: number,
  retryOn401 = true,
): Promise<T> {
  const url = `${BASE_URL}${path}`;
  const controller = timeoutMs ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  const buildInit = async (forceRefresh = false): Promise<RequestInit> => ({
    headers: {
      'Content-Type': 'application/json',
      ...(await authHeaders(forceRefresh)),
      ...options.headers,
    },
    signal: controller?.signal,
    ...options,
  });

  try {
    let res = await fetch(url, await buildInit());

    if (res.status === 401 && retryOn401 && authTokenProvider) {
      res = await fetch(url, await buildInit(true));
    }

    if (!res.ok) {
      let code: string | undefined;
      let message = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        message = body.detail ?? body.message ?? message;
        code = body.code;
      } catch {
        // non-JSON error body
      }
      throw new ApiError(message, res.status, code);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError('Route search timed out — try again or reduce max routes', 408);
    }
    if (err instanceof TypeError && /fetch/i.test(err.message)) {
      throw new ApiError(
        'Cannot reach the API — start the backend (pnpm --filter @aegisroute/api dev) or expose Docker API on port 3000',
        503,
        'network-error',
      );
    }
    throw err;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export const apiClient = {
  getMe: (): Promise<UserProfile> =>
    request<{ data: UserProfile }>('/auth/me').then((r) => r.data),

  listSavedPlaces: (q?: string): Promise<SavedPlace[]> =>
    request<{ data: SavedPlace[] }>(`/user/saved-places${q ? `?q=${encodeURIComponent(q)}` : ''}`)
      .then((r) => r.data),

  createSavedPlace: (payload: {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }): Promise<SavedPlace> =>
    request<{ data: SavedPlace }>('/user/saved-places', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.data),

  updateSavedPlace: (
    id: string,
    payload: Partial<{ label: string; address: string; latitude: number; longitude: number }>,
  ): Promise<SavedPlace> =>
    request<{ data: SavedPlace }>(`/user/saved-places/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }).then((r) => r.data),

  deleteSavedPlace: (id: string): Promise<void> =>
    request<void>(`/user/saved-places/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  listRecentSearches: (): Promise<RecentSearch[]> =>
    request<{ data: RecentSearch[] }>('/user/recent-searches').then((r) => r.data),

  recordRecentSearch: (payload: {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  }): Promise<RecentSearch> =>
    request<{ data: RecentSearch }>('/user/recent-searches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.data),

  postRoutes: async (payload: RouteRequest): Promise<RouteResult[]> => {
    const body = await request<{ data: RouteResult[]; meta?: { degraded?: boolean } }>(
      '/routes',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      ROUTE_REQUEST_TIMEOUT_MS,
    );
    return body.data;
  },

  geocode: (query: string): Promise<GeocodeResult> => {
    const key = geocodeCacheKey(query);
    if (!key) return Promise.resolve([]);

    const cached = geocodeResultCache.get(key);
    if (cached) return Promise.resolve(cached);

    const inflight = geocodeInflight.get(key);
    if (inflight) return inflight;

    const requestPromise = request<{ results: GeocodeResult }>(
      `/geocode?q=${encodeURIComponent(query.trim())}`,
    )
      .then((r) => {
        geocodeResultCache.set(key, r.results);
        return r.results;
      })
      .finally(() => {
        geocodeInflight.delete(key);
      });

    geocodeInflight.set(key, requestPromise);
    return requestPromise;
  },
};

export { ApiError };
