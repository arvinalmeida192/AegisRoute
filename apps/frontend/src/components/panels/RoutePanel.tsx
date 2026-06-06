import { SectionHeader } from '@/components/layout/AppLayout';
import { RouteList } from '@/components/routes/RouteList';
import { RouteDetailDrawer } from '@/components/routes/RouteDetailDrawer';
import { useRouteStore } from '@/store/routeSlice';

export function RoutePanel() {
  const { routes } = useRouteStore();

  return (
    <div className="flex flex-col h-full">
      <SectionHeader
        title="Routes"
        subtitle={routes.length ? `${routes.length} candidate${routes.length > 1 ? 's' : ''}` : undefined}
      />
      <div className="flex-1 overflow-y-auto">
        <RouteList />
      </div>
      <RouteDetailDrawer />
    </div>
  );
}
