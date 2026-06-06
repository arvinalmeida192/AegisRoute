// =============================================================
// SunCalc + building footprint shadow estimation (SDD §7.2)
// =============================================================

import SunCalc from 'suncalc';

import type { BuildingFootprint, GreenArea } from '../adapters/osm/overpass.adapter.js';
import { distanceM } from '../adapters/osm/overpass.adapter.js';
import type { LatLng, RouteSegmentInternal } from '../types/internal/index.js';

const CANOPY_RADIUS_M = 15;
const SAMPLE_SPACING_M = 10;

function samplePointsAlongSegment(segment: RouteSegmentInternal): LatLng[] {
  const coords = segment.geometry.coordinates;
  if (coords.length < 2) return [];

  const points: LatLng[] = [];
  let accumulated = 0;
  let nextSample = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const a = { lat: coords[i]![1], lng: coords[i]![0] };
    const b = { lat: coords[i + 1]![1], lng: coords[i + 1]![0] };
    const segLen = distanceM(a, b);
    if (segLen <= 0) continue;

    while (nextSample <= accumulated + segLen) {
      const t = (nextSample - accumulated) / segLen;
      points.push({
        lat: a.lat + (b.lat - a.lat) * t,
        lng: a.lng + (b.lng - a.lng) * t,
      });
      nextSample += SAMPLE_SPACING_M;
    }
    accumulated += segLen;
  }

  if (points.length === 0) {
    const mid = coords[Math.floor(coords.length / 2)]!;
    points.push({ lat: mid[1], lng: mid[0] });
  }

  return points;
}

function pointInBbox(pt: LatLng, bbox: [number, number, number, number]): boolean {
  const [south, west, north, east] = bbox;
  return pt.lat >= south && pt.lat <= north && pt.lng >= west && pt.lng <= east;
}

function shadowBbox(building: BuildingFootprint, shadowLenM: number, shadowDirRad: number): [number, number, number, number] {
  const [south, west, north, east] = building.bbox;
  const latDelta = (Math.cos(shadowDirRad) * shadowLenM) / 111_320;
  const lngDelta =
    (Math.sin(shadowDirRad) * shadowLenM) / (111_320 * Math.cos(((south + north) / 2) * (Math.PI / 180)));

  return [
    Math.min(south, south + latDelta),
    Math.min(west, west + lngDelta),
    Math.max(north, north + latDelta),
    Math.max(east, east + lngDelta),
  ];
}

function pointInRing(pt: LatLng, ring: [number, number][]): boolean {
  if (ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    const intersect =
      yi > pt.lat !== yj > pt.lat &&
      pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Estimate canopy coverage % using tree buffer + green polygon coverage (SDD §7.2). */
export function estimateCanopyPct(
  segment: RouteSegmentInternal,
  trees: LatLng[],
  greenAreas: GreenArea[] = [],
): number {
  if (segment.lengthM <= 0 || (trees.length === 0 && greenAreas.length === 0)) return 0;

  const samples = samplePointsAlongSegment(segment);
  if (samples.length === 0) return 0;

  let coveredSamples = 0;
  let treeHits = 0;

  for (const pt of samples) {
    const inGreen = greenAreas.some((g) => pointInRing(pt, g.polygon));
    const nearby = trees.filter((t) => distanceM(pt, t) <= CANOPY_RADIUS_M);
    if (inGreen || nearby.length > 0) {
      coveredSamples++;
      treeHits += nearby.length;
    }
  }

  const coverageRatio = coveredSamples / samples.length;
  const densityFactor = Math.min(1, treeHits / Math.max(1, samples.length * 2));
  const greenBoost = greenAreas.length > 0 ? 1.05 : 1;
  return Math.min(100, coverageRatio * 100 * (0.7 + 0.3 * densityFactor) * greenBoost);
}

/** Sun position at segment midpoint for shadow projection. */
export function getSunAngles(
  segment: RouteSegmentInternal,
  datetime: Date,
): { altitudeDeg: number; azimuthDeg: number } {
  const samples = samplePointsAlongSegment(segment);
  const ref = samples[Math.floor(samples.length / 2)] ?? {
    lat: segment.geometry.coordinates[0]![1],
    lng: segment.geometry.coordinates[0]![0],
  };
  const sun = SunCalc.getPosition(datetime, ref.lat, ref.lng);
  return {
    altitudeDeg: (sun.altitude * 180) / Math.PI,
    azimuthDeg: ((sun.azimuth * 180) / Math.PI + 360) % 360,
  };
}

/** Estimate building shadow % using footprint + SunCalc projected shadow boxes. */
export function estimateBuildingShadowPct(
  segment: RouteSegmentInternal,
  buildings: BuildingFootprint[],
  datetime: Date,
): number {
  if (buildings.length === 0 || segment.lengthM <= 0) return 0;

  const samples = samplePointsAlongSegment(segment);
  if (samples.length === 0) return 0;

  const { altitudeDeg, azimuthDeg } = getSunAngles(segment, datetime);
  if (altitudeDeg <= 5) return 0;

  const shadowDirRad = ((azimuthDeg + 180) * Math.PI) / 180;

  let shaded = 0;

  for (const pt of samples) {
    for (const b of buildings) {
      if (pointInBbox(pt, b.bbox)) {
        shaded++;
        break;
      }

      const shadowLenM = Math.min(120, b.heightM / Math.tan((altitudeDeg * Math.PI) / 180));
      const sbox = shadowBbox(b, shadowLenM, shadowDirRad);
      if (pointInBbox(pt, sbox)) {
        shaded++;
        break;
      }
    }
  }

  return Math.min(100, (shaded / samples.length) * 100);
}

export { CANOPY_RADIUS_M, SAMPLE_SPACING_M };
