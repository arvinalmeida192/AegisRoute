import { describe, expect, it } from 'vitest';

import { createFixtureGeocodingAdapter } from '../../adapters/geocoding/fixture.adapter.js';

describe('FixtureGeocodingAdapter', () => {
  const adapter = createFixtureGeocodingAdapter();

  it('returns Mumbai matches for partial queries', async () => {
    const results = await adapter.forwardGeocode('Mumbai');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.displayName).toContain('Mumbai');
  });

  it('matches landmark aliases', async () => {
    const results = await adapter.forwardGeocode('Gateway of India');
    expect(results.some((r) => r.displayName.includes('Gateway of India'))).toBe(true);
  });
});
