import { useCallback } from 'react';
import { useRouteStore } from '@/store/routeSlice';
import { useLocationStore } from '@/store/locationSlice';
import { usePrefStore } from '@/store/prefSlice';
import { RouteRequest } from '@/types';

/** Build route request from current store state and trigger fetch */
export function useRouteSearch() {
  const { fetchRoutes, loading, error } = useRouteStore();
  const { origin, destination } = useLocationStore();
  const { mode, maxRoutes, avoidHighways } = usePrefStore();

  const canSearch = Boolean(origin?.coords && destination?.coords);

  const search = useCallback(async () => {
    if (!origin?.coords || !destination?.coords) return;
    const req: RouteRequest = {
      origin: origin.coords,
      destination: destination.coords,
      mode,
      options: {
        maxRoutes,
        avoidHighways,
      },
    };
    await fetchRoutes(req);
  }, [origin, destination, mode, maxRoutes, avoidHighways, fetchRoutes]);

  return { search, loading, error, canSearch };
}
