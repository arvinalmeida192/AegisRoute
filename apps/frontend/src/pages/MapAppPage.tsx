import { useEffect } from 'react';

import { AppLayout } from '@/components/layout/AppLayout';
import { SidebarPanel } from '@/components/panels/SidebarPanel';
import { LeafletMap } from '@/components/map/LeafletMap';
import { RoutePanel } from '@/components/panels/RoutePanel';
import { useRouteStore } from '@/store/routeSlice';

function parseHashSegment(): string | null {
  const hash = window.location.hash;
  const qIndex = hash.indexOf('?');
  if (qIndex === -1) return null;
  return new URLSearchParams(hash.slice(qIndex + 1)).get('segment');
}

function SegmentDeepLink() {
  const selectSegment = useRouteStore((s) => s.selectSegment);

  useEffect(() => {
    const apply = () => selectSegment(parseHashSegment());
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [selectSegment]);

  return null;
}

export function MapAppPage() {
  return (
    <>
      <SegmentDeepLink />
      <AppLayout
        sidebar={<SidebarPanel />}
        map={<LeafletMap />}
        panel={<RoutePanel />}
      />
    </>
  );
}
