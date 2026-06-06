import type { IGeocodingAdapter } from '../../providers/geocoding/geocoding-provider.interface.js';
import type { LatLng } from '../../types/external/routing.js';
import type { NormalizedGeocodingResult } from '../../types/external/geocoding.js';
import { geocodingStubFallbackAllowed } from './fixture.adapter.js';

export class ResilientGeocodingAdapter implements IGeocodingAdapter {
  readonly providerName: string;
  private usedFallback = false;

  constructor(
    private readonly primary: IGeocodingAdapter,
    private readonly fallback: IGeocodingAdapter,
  ) {
    this.providerName = primary.providerName;
  }

  didUseFallback(): boolean {
    return this.usedFallback;
  }

  async forwardGeocode(query: string): Promise<NormalizedGeocodingResult[]> {
    if (geocodingStubFallbackAllowed()) {
      const fixtureResults = await this.fallback.forwardGeocode(query);
      if (fixtureResults.length > 0) {
        this.usedFallback = true;
        return fixtureResults;
      }
    }

    let primaryError: unknown;

    try {
      const results = await this.primary.forwardGeocode(query);
      if (results.length > 0) {
        this.usedFallback = false;
        return results;
      }
    } catch (err) {
      primaryError = err;
    }

    if (!geocodingStubFallbackAllowed()) {
      if (primaryError) throw primaryError;
      return [];
    }

    const fallbackResults = await this.fallback.forwardGeocode(query);
    if (fallbackResults.length > 0) {
      this.usedFallback = true;
      return fallbackResults;
    }

    if (primaryError) throw primaryError;
    return [];
  }

  async reverseGeocode(location: LatLng): Promise<NormalizedGeocodingResult> {
    try {
      return await this.primary.reverseGeocode(location);
    } catch (err) {
      if (!geocodingStubFallbackAllowed()) throw err;
      this.usedFallback = true;
      return this.fallback.reverseGeocode(location);
    }
  }
}
