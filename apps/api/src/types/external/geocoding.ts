// =============================================================
// apps/api/src/types/external/geocoding.ts
// AegisRoute — Normalized geocoding DTOs
// =============================================================

import type { LatLng } from './routing.js';

export interface NormalizedGeocodingResult {
  /** Primary human-readable place name */
  displayName: string;
  /** Coordinates of the resolved location */
  coordinates: LatLng;
  /** Bounding box [south, north, west, east] if available */
  boundingBox?: [number, number, number, number];
  /** Provider that returned this result */
  provider: string;
}

// =============================================================
// Raw provider shapes
// =============================================================

/** Nominatim forward/reverse geocoding result entry */
export interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  boundingbox?: string[]; // [south, north, west, east] as strings
  type?: string;
  class?: string;
}
