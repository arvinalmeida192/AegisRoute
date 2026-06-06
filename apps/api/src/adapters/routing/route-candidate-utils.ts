// =============================================================
// Route candidate expansion helpers — dedupe + via-waypoint generation
// =============================================================

import { bearing, destinationPoint, haversineDistance } from '../../geometry/index.js';
import type { LatLng, NormalizedRoute } from '../../types/external/routing.js';

const VIA_OFFSETS_M = [500, 700, 900, 1200, 1500, 1800, 2200, 2800, 3500, 4500, 5500];

/** Generate perpendicular via points to force distinct alternative paths. */
export function generateViaWaypoints(origin: LatLng, destination: LatLng, count: number): LatLng[] {
  if (count <= 0) return [];

  const mid: LatLng = {
    lat: (origin.lat + destination.lat) / 2,
    lng: (origin.lng + destination.lng) / 2,
  };
  const routeBearing = bearing(origin, destination);
  const leftBearing = (routeBearing + 270) % 360;
  const rightBearing = (routeBearing + 90) % 360;

  const vias: LatLng[] = [];
  const maxAttempts = Math.max(count + 4, 8);
  for (let i = 0; vias.length < maxAttempts && i < VIA_OFFSETS_M.length * 2; i++) {
    const offsetM = VIA_OFFSETS_M[i % VIA_OFFSETS_M.length]!;
    const sideBearing = i % 2 === 0 ? leftBearing : rightBearing;
    vias.push(destinationPoint(mid, sideBearing, offsetM));
  }
  return vias;
}

function sampleGeometry(geometry: LatLng[], samples: number): LatLng[] {
  if (geometry.length === 0) return [];
  if (geometry.length <= samples) return geometry;

  const result: LatLng[] = [];
  for (let i = 0; i < samples; i++) {
    const idx = Math.round((i / (samples - 1)) * (geometry.length - 1));
    result.push(geometry[idx]!);
  }
  return result;
}

export function routesAreSimilar(a: NormalizedRoute, b: NormalizedRoute): boolean {
  const maxDist = Math.max(a.distanceMeters, b.distanceMeters, 1);
  const distRatio = Math.abs(a.distanceMeters - b.distanceMeters) / maxDist;
  if (distRatio > 0.06) return false;

  const samplesA = sampleGeometry(a.geometry, 10);
  const samplesB = sampleGeometry(b.geometry, 10);
  const n = Math.min(samplesA.length, samplesB.length);
  if (n === 0) return true;

  let totalDist = 0;
  for (let i = 0; i < n; i++) {
    totalDist += haversineDistance(samplesA[i]!, samplesB[i]!);
  }
  return totalDist / n < 35;
}

export function dedupeNormalizedRoutes(routes: NormalizedRoute[]): NormalizedRoute[] {
  const unique: NormalizedRoute[] = [];
  for (const route of routes) {
    if (unique.some((existing) => routesAreSimilar(existing, route))) continue;
    unique.push(route);
  }
  return unique;
}

export async function expandToMaxRoutes(
  fetchBatch: (via?: LatLng) => Promise<NormalizedRoute[]>,
  origin: LatLng,
  destination: LatLng,
  maxRoutes: number,
): Promise<NormalizedRoute[]> {
  if (maxRoutes <= 0) return [];

  const primary = await fetchBatch();
  let unique = dedupeNormalizedRoutes(primary);

  if (unique.length >= maxRoutes) {
    return unique.slice(0, maxRoutes);
  }

  const needed = maxRoutes - unique.length;
  const vias = generateViaWaypoints(origin, destination, needed);
  const viaResults = await Promise.allSettled(vias.map((via) => fetchBatch(via)));

  for (const result of viaResults) {
    if (result.status !== 'fulfilled') continue;
    unique = dedupeNormalizedRoutes([...unique, ...result.value]);
    if (unique.length >= maxRoutes) break;
  }

  return unique.slice(0, maxRoutes);
}
