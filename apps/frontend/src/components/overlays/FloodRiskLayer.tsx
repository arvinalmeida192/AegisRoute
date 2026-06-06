import { useMemo } from 'react';
import { Polyline } from 'react-leaflet';
import { useRouteStore } from '@/store/routeSlice';
import { useMapStore } from '@/store/mapSlice';
import { frsTierHex, geoJsonToLeaflet } from '@/utils/riskUtils';

/**
 * FloodRiskLayer — renders FRS-coloured thickened halo polylines beneath the
 * main route lines to provide a "flood heat" visual context on the map canvas.
 *
 * Only rendered when the `flood` map layer is toggled on.
 * Intentionally decoupled from RoutePolylines so the two can be toggled independently.
 */
export function FloodRiskLayer() {
  const { routes, selectedRouteId } = useRouteStore();
  const { layers } = useMapStore();

  const overlayLines = useMemo(() => {
    if (!layers.flood || !routes.length) return [];
    return routes.flatMap((route) =>
      route.segments
        .filter((seg) => seg.geometry && (seg.frs_tier === 'high' || seg.frs_tier === 'critical'))
        .map((seg) => ({
          key: `flood-${route.id}-${seg.id}`,
          positions: geoJsonToLeaflet(seg.geometry!.coordinates),
          color: frsTierHex(seg.frs_tier),
          isSelected: route.id === selectedRouteId,
        }))
    );
  }, [routes, layers.flood, selectedRouteId]);

  if (!overlayLines.length) return null;

  return (
    <>
      {overlayLines.map(({ key, positions, color, isSelected }) => (
        <Polyline
          key={key}
          positions={positions}
          pathOptions={{
            color,
            weight: isSelected ? 14 : 10,
            opacity: 0.12,
            lineCap: 'round',
            lineJoin: 'round',
          }}
          interactive={false}
        />
      ))}
    </>
  );
}
