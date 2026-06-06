import { describe, expect, it } from 'vitest';

import type { BuildingFootprint } from '../../adapters/osm/overpass.adapter.js';
import {
  computeStructureCorridorShade,
  corridorShadeFromAdjacent,
  distancePointToBboxM,
} from '../../environmental/StructureAnalysis.js';
import type { RouteSegmentInternal } from '../../types/internal/index.js';

function makeSegment(coords: [number, number][], lengthM: number): RouteSegmentInternal {
  return {
    id: 'seg-corridor',
    routeId: 'route-1',
    sequence: 0,
    geometry: { type: 'LineString', coordinates: coords },
    lengthM,
    bearingDeg: 90,
    durationS: 120,
  };
}

describe('structure corridor shade', () => {
  it('distancePointToBboxM returns 0 inside footprint', () => {
    const d = distancePointToBboxM(
      { lat: 19.076, lng: 72.877 },
      [19.075, 72.876, 19.077, 72.878],
    );
    expect(d).toBe(0);
  });

  it('measures adjacent path length when buildings flank the route', () => {
    const segment = makeSegment(
      [
        [72.877, 19.076],
        [72.878, 19.076],
        [72.879, 19.076],
      ],
      200,
    );

    const buildings: BuildingFootprint[] = [
      {
        id: 1,
        bbox: [19.0758, 72.8772, 19.0762, 72.8776],
        heightM: 24,
      },
      {
        id: 2,
        bbox: [19.0758, 72.8782, 19.0762, 72.8786],
        heightM: 18,
      },
    ];

    const corridor = computeStructureCorridorShade(segment, buildings, 50);

    expect(corridor.adjacentPct).toBeGreaterThan(50);
    expect(corridor.adjacentLengthM).toBeGreaterThan(80);
    expect(corridor.shadePct).toBeGreaterThan(30);
  });

  it('returns zero shade when no buildings near path', () => {
    const segment = makeSegment([[72.877, 19.076], [72.878, 19.076]], 100);
    const buildings: BuildingFootprint[] = [
      { id: 1, bbox: [19.08, 72.88, 19.081, 72.881], heightM: 20 },
    ];

    const corridor = computeStructureCorridorShade(segment, buildings, 50);
    expect(corridor.adjacentPct).toBe(0);
    expect(corridor.shadePct).toBe(0);
  });

  it('corridorShadeFromAdjacent scales with height', () => {
    const low = corridorShadeFromAdjacent(80, 8, 55);
    const high = corridorShadeFromAdjacent(80, 30, 55);
    expect(high).toBeGreaterThan(low);
  });
});
