// =============================================================
// apps/api/src/providers/geocoding/geocoding-provider.interface.ts
// AegisRoute — Geocoding provider contract
// =============================================================

import type { LatLng } from '../../types/external/routing.js';
import type { NormalizedGeocodingResult } from '../../types/external/geocoding.js';

export interface IGeocodingAdapter {
  readonly providerName: string;

  /**
   * Forward geocode: convert a text query to coordinates.
   *
   * @throws ProviderError on failure.
   */
  forwardGeocode(query: string): Promise<NormalizedGeocodingResult[]>;

  /**
   * Reverse geocode: convert coordinates to a place name.
   *
   * @throws ProviderError on failure.
   */
  reverseGeocode(location: LatLng): Promise<NormalizedGeocodingResult>;
}
