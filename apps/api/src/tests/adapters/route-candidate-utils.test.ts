import { describe, expect, it } from 'vitest';

import {
  dedupeNormalizedRoutes,
  generateViaWaypoints,
  routesAreSimilar,
} from '../../adapters/routing/route-candidate-utils.js';
import type { LatLng, NormalizedRoute } from '../../types/external/routing.js';

const ORIGIN: LatLng = { lat: 19.076, lng: 72.8777 };
const DEST: LatLng = { lat: 19.112, lng: 72.904 };

function makeNormalizedRoute(id: string, coords: LatLng[], distanceMeters: number): NormalizedRoute {
  return {
    provider: 'test',
    geometry: coords,
    durationSeconds: 600,
    distanceMeters,
    segments: [],
  };
}

describe('route-candidate-utils', () => {
  it('generateViaWaypoints returns distinct offset points', () => {
    const vias = generateViaWaypoints(ORIGIN, DEST, 3);
    expect(vias.length).toBeGreaterThanOrEqual(3);
    expect(vias[0]).not.toEqual(vias[1]);
  });

  it('routesAreSimilar detects near-identical geometry', () => {
    const coords = [ORIGIN, { lat: 19.09, lng: 72.89 }, DEST];
    const a = makeNormalizedRoute('a', coords, 5000);
    const b = makeNormalizedRoute('b', coords, 5050);
    expect(routesAreSimilar(a, b)).toBe(true);
  });

  it('routesAreSimilar rejects clearly different paths', () => {
    const a = makeNormalizedRoute('a', [ORIGIN, { lat: 19.09, lng: 72.89 }, DEST], 5000);
    const b = makeNormalizedRoute('b', [ORIGIN, { lat: 19.05, lng: 72.95 }, DEST], 8000);
    expect(routesAreSimilar(a, b)).toBe(false);
  });

  it('dedupeNormalizedRoutes keeps only distinct routes', () => {
    const coords = [ORIGIN, { lat: 19.09, lng: 72.89 }, DEST];
    const routes = [
      makeNormalizedRoute('a', coords, 5000),
      makeNormalizedRoute('b', coords, 5020),
      makeNormalizedRoute('c', [ORIGIN, { lat: 19.05, lng: 72.95 }, DEST], 8000),
    ];
    expect(dedupeNormalizedRoutes(routes)).toHaveLength(2);
  });
});
