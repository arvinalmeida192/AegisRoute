import { useMemo } from 'react';
import { Polyline } from 'react-leaflet';
import { useRouteStore } from '@/store/routeSlice';
import { useMapStore } from '@/store/mapSlice';
import { geoJsonToLeaflet, ssDisplay100, ssToOpacity } from '@/utils/riskUtils';

/**
 * ShadeLayer — renders a green shade-score halo on segments with high SS values.
 * Toggled independently via the `shade` map layer flag.
 */
export function ShadeLayer() {
  const { routes } = useRouteStore();
  const { layers } = useMapStore();

  const shadeLines = useMemo(() => {
    if (!layers.shade || !routes.length) return [];
    return routes.flatMap((route) =>
      route.segments
        .filter((seg) => seg.geometry && ssDisplay100(seg) > 40)
        .map((seg) => ({
          key: `shade-${route.id}-${seg.id}`,
          positions: geoJsonToLeaflet(seg.geometry!.coordinates),
          opacity: ssToOpacity(ssDisplay100(seg) / 100),
        }))
    );
  }, [routes, layers.shade]);

  if (!shadeLines.length) return null;

  return (
    <>
      {shadeLines.map(({ key, positions, opacity }) => (
        <Polyline
          key={key}
          positions={positions}
          pathOptions={{
            color: '#22c55e',
            weight: 12,
            opacity,
            lineCap: 'round',
          }}
          interactive={false}
        />
      ))}
    </>
  );
}
