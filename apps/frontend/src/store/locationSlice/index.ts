import { create } from 'zustand';
import { LatLng, LocationInput } from '@/types';

interface LocationState {
  origin: LocationInput | null;
  destination: LocationInput | null;
  gpsEnabled: boolean;
  gpsLoading: boolean;
  gpsError: string | null;
}

interface LocationActions {
  setOrigin: (origin: LocationInput | null) => void;
  setDest: (dest: LocationInput | null) => void;
  detectLocation: () => Promise<void>;
  clearLocations: () => void;
}

export type LocationStore = LocationState & LocationActions;

export const useLocationStore = create<LocationStore>((set) => ({
  // ─── State ────────────────────────────────────────────────────────────
  origin: null,
  destination: null,
  gpsEnabled: false,
  gpsLoading: false,
  gpsError: null,

  // ─── Actions ──────────────────────────────────────────────────────────
  setOrigin: (origin) => set({ origin }),
  setDest: (destination) => set({ destination }),

  clearLocations: () => set({ origin: null, destination: null }),

  detectLocation: async () => {
    if (!navigator.geolocation) {
      set({ gpsError: 'Geolocation is not supported by your browser.' });
      return;
    }
    set({ gpsLoading: true, gpsError: null });
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords: LatLng = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          set({
            origin: { label: 'My Location', coords },
            gpsEnabled: true,
            gpsLoading: false,
          });
          resolve();
        },
        (err) => {
          set({
            gpsError: err.message,
            gpsLoading: false,
            gpsEnabled: false,
          });
          resolve();
        },
        { timeout: 10_000 }
      );
    });
  },
}));
