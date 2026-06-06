// =============================================================
// StructureAnalysis — buildings flanking the travel path (SDD §7.2)
// =============================================================

import type { BuildingFootprint } from '../adapters/osm/overpass.adapter.js';
import { distanceM } from '../adapters/osm/overpass.adapter.js';
import type { LatLng, RouteSegmentInternal } from '../types/internal/index.js';
import { loadPredictionConfig } from '../config/prediction.js';

export interface StructureMetrics {
  structureDensity: number;
  buildingCount: number;
  footprintAreaM2: number;
}

/** Path length with flanking structures — primary urban shade signal */
export interface StructureCorridorShade {
  /** Metres of path with a building within the side buffer */
  adjacentLengthM: number;
  /** 0–100 % of segment length flanked by structures */
  adjacentPct: number;
  /** Shade potential 0–100 from corridor coverage + building height */
  shadePct: number;
  buildingCount: number;
  meanAdjacentHeightM: number;
}

const CORRIDOR_SAMPLE_M = 10;

function segmentSamplePoints(seg: RouteSegmentInternal, spacingM: number): LatLng[] {
  const coords = seg.geometry.coordinates;
  if (coords.length < 2) {
    if (coords.length === 1) return [{ lat: coords[0]![1], lng: coords[0]![0] }];
    return [];
  }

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
      nextSample += spacingM;
    }
    accumulated += segLen;
  }

  if (points.length === 0) {
    const mid = coords[Math.floor(coords.length / 2)]!;
    points.push({ lat: mid[1], lng: mid[0] });
  }

  return points;
}

/** Distance from a point to the nearest edge of a building bbox (metres). */
export function distancePointToBboxM(pt: LatLng, bbox: [number, number, number, number]): number {
  const [south, west, north, east] = bbox;
  if (pt.lat >= south && pt.lat <= north && pt.lng >= west && pt.lng <= east) {
    return 0;
  }
  const lat = Math.max(south, Math.min(north, pt.lat));
  const lng = Math.max(west, Math.min(east, pt.lng));
  return distanceM(pt, { lat, lng });
}

function nearestBuildingToPoint(
  pt: LatLng,
  buildings: BuildingFootprint[],
): { dist: number; building: BuildingFootprint | null } {
  let best = Infinity;
  let closest: BuildingFootprint | null = null;

  for (const b of buildings) {
    const d = distancePointToBboxM(pt, b.bbox);
    if (d < best) {
      best = d;
      closest = b;
    }
  }

  return { dist: best, building: closest };
}

function bboxAreaM2(bbox: [number, number, number, number]): number {
  const [south, west, north, east] = bbox;
  const midLat = (south + north) / 2;
  const heightM = distanceM({ lat: south, lng: west }, { lat: north, lng: west });
  const widthM = distanceM({ lat: midLat, lng: west }, { lat: midLat, lng: east });
  return heightM * widthM;
}

/**
 * Fraction of travel path with structures on the sides (within corridor buffer).
 * Samples every ~10 m; a sample counts when any building footprint is within bufferM.
 */
export function computeStructureCorridorShade(
  segment: RouteSegmentInternal,
  buildings: BuildingFootprint[],
  sunAltitudeDeg = 45,
): StructureCorridorShade {
  const config = loadPredictionConfig();
  const bufferM = config.structureCorridorBufferM;

  if (buildings.length === 0 || segment.lengthM <= 0) {
    return {
      adjacentLengthM: 0,
      adjacentPct: 0,
      shadePct: 0,
      buildingCount: 0,
      meanAdjacentHeightM: 0,
    };
  }

  const samples = segmentSamplePoints(segment, CORRIDOR_SAMPLE_M);
  let adjacentSamples = 0;
  const adjacentHeights: number[] = [];
  const adjacentIds = new Set<number>();

  for (const pt of samples) {
    const { dist, building } = nearestBuildingToPoint(pt, buildings);
    if (building && dist <= bufferM) {
      adjacentSamples++;
      adjacentIds.add(building.id);
      adjacentHeights.push(building.heightM);
    }
  }

  const sampleSpacingM = segment.lengthM / Math.max(1, samples.length);
  const adjacentLengthM = Math.min(segment.lengthM, adjacentSamples * sampleSpacingM);
  const adjacentPct = samples.length > 0 ? (adjacentSamples / samples.length) * 100 : 0;
  const meanAdjacentHeightM =
    adjacentHeights.length > 0
      ? adjacentHeights.reduce((a, b) => a + b, 0) / adjacentHeights.length
      : 0;

  const shadePct = corridorShadeFromAdjacent(adjacentPct, meanAdjacentHeightM, sunAltitudeDeg);

  return {
    adjacentLengthM,
    adjacentPct,
    shadePct,
    buildingCount: adjacentIds.size,
    meanAdjacentHeightM,
  };
}

/** Convert flanking-structure coverage into a 0–100 shade potential score. */
export function corridorShadeFromAdjacent(
  adjacentPct: number,
  meanHeightM: number,
  sunAltitudeDeg: number,
): number {
  if (adjacentPct <= 0) return 0;
  if (sunAltitudeDeg <= 5) return 100;

  const heightFactor = Math.min(1, meanHeightM / 20);
  return Math.min(100, adjacentPct * (0.55 + 0.45 * heightFactor));
}

/** Structure density index D_struct ∈ [0, 1] */
export function computeStructureMetrics(
  segment: RouteSegmentInternal,
  buildings: BuildingFootprint[],
): StructureMetrics {
  const config = loadPredictionConfig();
  const bufferM = config.structureBufferM;

  if (buildings.length === 0 || segment.lengthM <= 0) {
    return { structureDensity: 0, buildingCount: 0, footprintAreaM2: 0 };
  }

  const samples = segmentSamplePoints(segment, 20);
  const nearbyIds = new Set<number>();
  let footprintAreaM2 = 0;

  for (const pt of samples) {
    const { dist, building } = nearestBuildingToPoint(pt, buildings);
    if (building && dist <= bufferM) {
      nearbyIds.add(building.id);
    }
  }

  for (const id of nearbyIds) {
    const b = buildings.find((x) => x.id === id);
    if (b) footprintAreaM2 += bboxAreaM2(b.bbox);
  }

  const buildingCount = nearbyIds.size;
  const areaNorm = footprintAreaM2 / Math.max(segment.lengthM * bufferM, 1);
  const countNorm = Math.min(1, buildingCount / 10);

  const structureDensity = Math.min(1, Math.max(0, 0.6 * areaNorm + 0.4 * countNorm));

  return { structureDensity, buildingCount, footprintAreaM2 };
}
