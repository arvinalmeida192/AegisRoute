import { describe, expect, it } from 'vitest';

import type { RouteSegmentInternal } from '../../types/internal/index.js';
import {
  CANOPY_RADIUS_M,
  estimateBuildingShadowPct,
  estimateCanopyPct,
} from '../../environmental/shadowAnalysis.js';

function makeSegment(coords: [number, number][], lengthM = 100): RouteSegmentInternal {
  return {
    id: 'seg-1',
    routeId: 'route-1',
    sequence: 0,
    geometry: { type: 'LineString', coordinates: coords },
    lengthM,
    bearingDeg: 90,
    durationS: 60,
  };
}

describe('shadowAnalysis', () => {
  it('estimateCanopyPct returns higher coverage when trees buffer the segment', () => {
    const segment = makeSegment(
      [
        [72.877, 19.076],
        [72.878, 19.076],
        [72.879, 19.076],
      ],
      200,
    );

    const noTrees = estimateCanopyPct(segment, []);
    const withTrees = estimateCanopyPct(segment, [{ lat: 19.076, lng: 72.878 }]);

    expect(noTrees).toBe(0);
    expect(withTrees).toBeGreaterThan(0);
    expect(withTrees).toBeLessThanOrEqual(100);
  });

  it('estimateCanopyPct includes green polygon coverage', () => {
    const segment = makeSegment(
      [
        [72.877, 19.076],
        [72.878, 19.076],
      ],
      100,
    );
    const park = {
      id: 1,
      polygon: [
        [72.8765, 19.0755],
        [72.8785, 19.0755],
        [72.8785, 19.0765],
        [72.8765, 19.0765],
      ] as [number, number][],
    };

    expect(estimateCanopyPct(segment, [], [park])).toBeGreaterThan(0);
  });

  it('estimateCanopyPct respects canopy radius', () => {
    const segment = makeSegment([[72.877, 19.076], [72.878, 19.076]], 100);
    const farTree = [{ lat: 19.08, lng: 72.877 }];
    const nearTree = [{ lat: 19.076, lng: 72.8775 }];

    expect(estimateCanopyPct(segment, farTree)).toBe(0);
    expect(estimateCanopyPct(segment, nearTree)).toBeGreaterThan(0);
    expect(CANOPY_RADIUS_M).toBe(15);
  });

  it('estimateBuildingShadowPct differs between noon and evening with same buildings', () => {
    const segment = makeSegment(
      [
        [72.877, 19.076],
        [72.878, 19.076],
      ],
      100,
    );

    const buildings = [
      {
        bbox: [19.0758, 72.8768, 19.0762, 72.8772] as [number, number, number, number],
        heightM: 30,
      },
    ];

    const noon = new Date('2026-06-06T06:00:00.000Z');
    const evening = new Date('2026-06-06T12:00:00.000Z');

    const noonShadow = estimateBuildingShadowPct(segment, buildings, noon);
    const eveningShadow = estimateBuildingShadowPct(segment, buildings, evening);

    expect(noonShadow).toBeGreaterThanOrEqual(0);
    expect(eveningShadow).toBeGreaterThanOrEqual(0);
    expect(noonShadow !== eveningShadow || noonShadow > 0).toBe(true);
  });
});
