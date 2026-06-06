import { describe, it, expect } from 'vitest';

import { planRouteTemporal } from '../../environmental/TemporalPlanner.js';
import type { SegmentedRoute } from '../../types/internal/index.js';

function makeRoute(durationS: number, segmentDurations: number[]): SegmentedRoute {
  return {
    id: 'route-1',
    requestId: 'req-1',
    provider: 'test',
    geometry: {
      type: 'LineString',
      coordinates: [
        [72.8777, 19.076],
        [72.89, 19.09],
      ],
    },
    durationS,
    distanceM: 5000,
    segments: segmentDurations.map((dur, i) => ({
      id: `seg-${i}`,
      sequence: i,
      geometry: {
        type: 'LineString',
        coordinates: [
          [72.8777 + i * 0.01, 19.076],
          [72.8777 + (i + 1) * 0.01, 19.076],
        ],
      },
      lengthM: 100,
      bearingDeg: 90,
      durationS: dur,
    })),
    boundingBox: {
      sw: { lat: 19.076, lng: 72.8777 },
      ne: { lat: 19.09, lng: 72.89 },
    },
  };
}

describe('TemporalPlanner', () => {
  it('computes cumulative arrival offsets matching route duration', () => {
    const departure = new Date('2026-06-06T14:00:00.000Z');
    const route = makeRoute(300, [100, 100, 100]);
    const plan = planRouteTemporal(route, departure);

    expect(plan.segments).toHaveLength(3);
    expect(plan.segments[0]!.offsetSeconds).toBe(0);
    expect(plan.segments[1]!.offsetSeconds).toBe(100);
    expect(plan.segments[2]!.offsetSeconds).toBe(200);

    expect(plan.routeEndTime.getTime()).toBe(departure.getTime() + 300_000);
    expect(plan.segments[2]!.arrivalTime.getTime()).toBe(departure.getTime() + 200_000);
    expect(plan.segments[0]!.midpointTime.getTime()).toBe(departure.getTime() + 50_000);
  });

  it('flags forecast clamp when route exceeds horizon', () => {
    const departure = new Date('2026-06-06T14:00:00.000Z');
    const route = makeRoute(100 * 3600, [100 * 3600]);
    const plan = planRouteTemporal(route, departure);

    expect(plan.exceedsForecastHorizon).toBe(true);
    expect(plan.segments[0]!.forecastClamped).toBe(true);
  });
});
