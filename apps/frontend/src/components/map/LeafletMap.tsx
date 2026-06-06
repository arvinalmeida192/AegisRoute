import { useMemo, useEffect } from 'react';
import {
  MapContainer,
  TileLayer,
  Polyline,
  Marker,
  Popup,
  ZoomControl,
  useMap,
} from 'react-leaflet';
import { FloodRiskLayer } from '@/components/overlays/FloodRiskLayer';
import { ShadeLayer } from '@/components/overlays/ShadeLayer';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { useRouteStore } from '@/store/routeSlice';
import { useMapStore } from '@/store/mapSlice';
import { useLocationStore } from '@/store/locationSlice';
import { frsTierHex, geoJsonToLeaflet, frsDisplay100, ssDisplay100 } from '@/utils/riskUtils';
import { RouteResult, LatLng } from '@/types';

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function makePinIcon(label: string, color: string) {
  return L.divIcon({
    className: '',
    html: `
      <div style="
        width:32px;height:38px;position:relative;
        display:flex;align-items:center;justify-content:center;
      ">
        <svg viewBox="0 0 32 38" width="32" height="38" xmlns="http://www.w3.org/2000/svg">
          <path d="M16 0C7.163 0 0 7.163 0 16c0 10 16 22 16 22s16-12 16-22C32 7.163 24.837 0 16 0z"
            fill="${color}" stroke="white" stroke-width="1.5"/>
          <text x="16" y="21" text-anchor="middle" fill="white"
            font-size="11" font-weight="700" font-family="system-ui">${label}</text>
        </svg>
      </div>`,
    iconSize: [32, 38],
    iconAnchor: [16, 38],
    popupAnchor: [0, -40],
  });
}

const ORIGIN_ICON = makePinIcon('A', '#2188ff');
const DEST_ICON = makePinIcon('B', '#7c3aed');

function MapAutoFit({ routes }: { routes: RouteResult[] }) {
  const map = useMap();

  useEffect(() => {
    if (!routes.length) return;
    const allCoords: [number, number][] = [];
    for (const route of routes) {
      for (const seg of route.segments) {
        if (seg.geometry) {
          allCoords.push(...geoJsonToLeaflet(seg.geometry.coordinates));
        }
      }
    }
    if (!allCoords.length) return;
    try {
      map.fitBounds(L.latLngBounds(allCoords), { padding: [40, 40], maxZoom: 16 });
    } catch {
      // bounds may be invalid for degenerate routes
    }
  }, [routes, map]);

  return null;
}

function MapSync() {
  const map = useMap();
  const { setCenter, setZoom } = useMapStore();

  useEffect(() => {
    const onMoveEnd = () => {
      const c = map.getCenter();
      setCenter({ lat: c.lat, lng: c.lng });
      setZoom(map.getZoom());
    };
    map.on('moveend', onMoveEnd);
    return () => { map.off('moveend', onMoveEnd); };
  }, [map, setCenter, setZoom]);

  return null;
}

function RoutePolylines({ routes, selectedRouteId, selectedSegmentId, layers }: {
  routes: RouteResult[];
  selectedRouteId: string | null;
  selectedSegmentId: string | null;
  layers: { segments: boolean };
}) {
  const { selectRoute } = useRouteStore();

  if (!layers.segments) return null;

  return (
    <>
      {routes.map((route) => {
        const isSelected = route.id === selectedRouteId;
        return route.segments.map((seg) => {
          if (!seg.geometry) return null;
          const positions = geoJsonToLeaflet(seg.geometry.coordinates);
          const color = frsTierHex(seg.frs_tier);
          const isHighlighted = seg.id === selectedSegmentId;
          return (
            <Polyline
              key={`${route.id}-${seg.id}`}
              positions={positions}
              pathOptions={{
                color: isHighlighted ? '#38bdf8' : color,
                weight: isHighlighted ? 8 : isSelected ? 6 : 3,
                opacity: isHighlighted || isSelected ? 0.95 : 0.45,
                dashArray: isSelected || isHighlighted ? undefined : '6 4',
              }}
              eventHandlers={{
                click: () => selectRoute(route.id),
              }}
            >
              <Popup className="aegis-map-popup">
                <div className="text-xs font-mono space-y-1 text-black">
                  <div className="font-semibold">{seg.name ?? `Segment ${seg.sequence}`}</div>
                  <div>FRS: <span style={{ color }}>{frsDisplay100(seg).toFixed(0)}/100</span></div>
                  <div>SS: {ssDisplay100(seg).toFixed(0)}/100</div>
                  {seg.structure_adjacent_pct != null && seg.structure_adjacent_pct > 0 && (
                    <div>Flanked by structures: {seg.structure_adjacent_pct.toFixed(0)}%</div>
                  )}
                  <div>Length: {seg.length_m}m</div>
                </div>
              </Popup>
            </Polyline>
          );
        });
      })}
    </>
  );
}

function LocationMarkers({
  origin,
  destination,
  visible,
}: {
  origin: LatLng | null;
  destination: LatLng | null;
  visible: boolean;
}) {
  if (!visible) return null;
  return (
    <>
      {origin && (
        <Marker position={[origin.lat, origin.lng]} icon={ORIGIN_ICON}>
          <Popup className="aegis-map-popup"><span className="text-black">Origin</span></Popup>
        </Marker>
      )}
      {destination && (
        <Marker position={[destination.lat, destination.lng]} icon={DEST_ICON}>
          <Popup className="aegis-map-popup"><span className="text-black">Destination</span></Popup>
        </Marker>
      )}
    </>
  );
}

export function LeafletMap() {
  const { routes, selectedRouteId, selectedSegmentId } = useRouteStore();
  const { center, zoom, layers } = useMapStore();
  const { origin, destination } = useLocationStore();

  const originCoords = useMemo(() => origin?.coords ?? null, [origin]);
  const destCoords = useMemo(() => destination?.coords ?? null, [destination]);

  return (
    <div className="absolute inset-0">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={zoom}
        className="h-full w-full"
        zoomControl={false}
      >
        <ZoomControl position="bottomright" />
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://carto.com/">CARTO</a>'
          maxZoom={19}
        />

        <MapAutoFit routes={routes} />
        <MapSync />

        <FloodRiskLayer />
        <ShadeLayer />

        <RoutePolylines
          routes={routes}
          selectedRouteId={selectedRouteId}
          selectedSegmentId={selectedSegmentId}
          layers={layers}
        />

        <LocationMarkers
          origin={originCoords}
          destination={destCoords}
          visible={layers.markers}
        />
      </MapContainer>
    </div>
  );
}
