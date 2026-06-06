import { useRouteStore } from '@/store/routeSlice';
import { RouteCard } from './RouteCard';
import { EmptyState, ErrorMessage, Skeleton } from '@/components/ui';
import { IconMap } from '@/components/icons';

export function RouteList() {
  const { routes, selectedRouteId, loading, error, selectRoute, retryLastSearch } =
    useRouteStore();

  if (loading) {
    return (
      <div className="space-y-3 px-4 pt-2" aria-busy="true" aria-label="Loading routes">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-xl border border-aegis-border bg-aegis-card p-4 space-y-3">
            <Skeleton className="h-4 w-3/4" />
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
              <Skeleton className="h-8" />
            </div>
            <Skeleton className="h-2 w-full" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="px-4 pt-4">
        <ErrorMessage
          message={error.message}
          onRetry={error.retryable ? () => void retryLastSearch() : undefined}
        />
      </div>
    );
  }

  if (!routes.length) {
    return (
      <EmptyState
        icon={<IconMap className="w-10 h-10 text-aegis-muted" />}
        title="No routes yet"
        description="Enter origin and destination, then tap Search Routes to see candidates."
      />
    );
  }

  return (
    <div className="space-y-3 px-4 pt-2">
      {routes.map((route) => (
        <RouteCard
          key={route.id}
          route={route}
          selected={route.id === selectedRouteId}
          onSelect={selectRoute}
        />
      ))}
    </div>
  );
}
