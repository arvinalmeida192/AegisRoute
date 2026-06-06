// =============================================================
// apps/api/src/providers/routing/routing-provider.interface.ts
// AegisRoute — Routing provider contract
//
// All routing adapters implement IRoutingAdapter.
// Business logic depends ONLY on this interface — never on a
// concrete adapter class.
// =============================================================

import type { LatLng, NormalizedRoute } from '../../types/external/routing.js';

export interface FetchRoutesOptions {
  /** Target number of distinct routes to return (best effort). */
  maxRoutes?: number;
  /** If true, request alternative routes from the provider (up to 3) */
  alternatives?: boolean;
  /** Intermediate via point(s) to force a distinct path */
  via?: LatLng[];
  /** Routing profile: driving | cycling | walking */
  profile?: 'driving' | 'cycling' | 'walking';
}

export interface IRoutingAdapter {
  /** Human-readable provider identifier (e.g. 'osrm', 'google') */
  readonly providerName: string;

  /**
   * Fetch one or more routes between origin and destination.
   *
   * @throws ProviderError on network failure, timeout, or upstream error.
   */
  fetchRoutes(
    origin: LatLng,
    destination: LatLng,
    options?: FetchRoutesOptions,
  ): Promise<NormalizedRoute[]>;
}
