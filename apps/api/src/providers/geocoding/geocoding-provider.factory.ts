// =============================================================
// apps/api/src/providers/geocoding/geocoding-provider.factory.ts
// AegisRoute — Geocoding provider factory
// =============================================================

import { createFixtureGeocodingAdapter, geocodingStubFallbackAllowed } from '../../adapters/geocoding/fixture.adapter.js';
import { createNominatimAdapter } from '../../adapters/geocoding/nominatim.adapter.js';
import { ResilientGeocodingAdapter } from '../../adapters/geocoding/resilient-geocoding.adapter.js';
import type { IGeocodingAdapter } from './geocoding-provider.interface.js';

export type GeocodingProviderName = 'nominatim' | 'fixture';

export function createGeocodingAdapter(
  provider?: GeocodingProviderName,
): IGeocodingAdapter {
  const selected = provider
    ?? (process.env['GEOCODING_PROVIDER'] as GeocodingProviderName)
    ?? 'nominatim';

  if (process.env['MOCK_PROVIDERS'] === 'true' || selected === 'fixture') {
    return createFixtureGeocodingAdapter();
  }

  const nominatim = createNominatimAdapter();
  if (!geocodingStubFallbackAllowed()) {
    return nominatim;
  }

  return new ResilientGeocodingAdapter(nominatim, createFixtureGeocodingAdapter());
}
