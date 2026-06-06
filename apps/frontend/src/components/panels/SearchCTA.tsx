import { Button, ErrorMessage } from '@/components/ui';
import { PanelSection } from '@/components/layout/AppLayout';
import { useRouteSearch } from '@/hooks/useRouteSearch';
import { useRouteStore } from '@/store/routeSlice';

export function SearchCTA() {
  const { search, loading, canSearch, error } = useRouteSearch();
  const { routes, clearRoutes, retryLastSearch } = useRouteStore();

  return (
    <PanelSection>
      <Button
        variant="primary"
        size="md"
        className="w-full"
        onClick={search}
        loading={loading}
        disabled={!canSearch || loading}
        aria-label="Search for routes"
      >
        {loading ? 'Searching…' : 'Search Routes'}
      </Button>

      {!canSearch && (
        <p className="mt-2 text-center text-[10px] text-aegis-textMuted font-mono">
          Set origin and destination to search
        </p>
      )}

      {error && !loading && (
        <div className="mt-2">
          <ErrorMessage
            message={error.message}
            onRetry={error.retryable ? () => void retryLastSearch() : undefined}
          />
        </div>
      )}

      {routes.length > 0 && !loading && (
        <button
          onClick={clearRoutes}
          className="mt-2 w-full text-center text-[10px] text-aegis-textMuted hover:text-aegis-text transition-colors font-mono"
          aria-label="Clear route results"
        >
          Clear results
        </button>
      )}
    </PanelSection>
  );
}
