import { create } from 'zustand';
import { LatLng, MapLayers, MapLayerId } from '@/types';

interface MapState {
  center: LatLng;
  zoom: number;
  layers: MapLayers;
}

interface MapActions {
  setCenter: (center: LatLng) => void;
  setZoom: (zoom: number) => void;
  toggleLayer: (layer: MapLayerId) => void;
}

export type MapStore = MapState & MapActions;

const DEFAULT_CENTER: LatLng = { lat: 19.076, lng: 72.8777 };

export const useMapStore = create<MapStore>((set) => ({
  center: DEFAULT_CENTER,
  zoom: 13,
  layers: {
    flood: true,
    shade: true,
    segments: true,
    markers: true,
  },

  setCenter: (center) => set({ center }),
  setZoom: (zoom) => set({ zoom }),
  toggleLayer: (layer) =>
    set((s) => ({ layers: { ...s.layers, [layer]: !s.layers[layer] } })),
}));
