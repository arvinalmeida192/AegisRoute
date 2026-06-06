import { describe, it, expect } from 'vitest';
import {
  frsTierHex,
  formatDuration,
  formatDistance,
  geoJsonToLeaflet,
  ssToOpacity,
} from '@/utils/riskUtils';

describe('riskUtils', () => {
  it('frsTierHex returns correct hex values', () => {
    expect(frsTierHex('low')).toBe('#22c55e');
    expect(frsTierHex('critical')).toBe('#ef4444');
  });

  it('formatDuration handles hours and minutes', () => {
    expect(formatDuration(600)).toBe('10m');
    expect(formatDuration(3661)).toBe('1h 1m');
    expect(formatDuration(7200)).toBe('2h');
  });

  it('formatDistance handles km and m', () => {
    expect(formatDistance(500)).toBe('500 m');
    expect(formatDistance(1500)).toBe('1.5 km');
  });

  it('geoJsonToLeaflet swaps lng/lat', () => {
    const result = geoJsonToLeaflet([[72.88, 19.07]]);
    expect(result[0]).toEqual([19.07, 72.88]);
  });

  it('ssToOpacity returns value in [0,1]', () => {
    const v = ssToOpacity(0.7);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThanOrEqual(1);
  });
});
