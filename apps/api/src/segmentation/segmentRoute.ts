// =============================================================
// apps/api/src/segmentation/segmentRoute.ts
// AegisRoute — Route segmentation engine (Phase 2 Part B)
//
// Splits a GeoJSON LineString into ~100 m segments.
//
// Rules:
//   - Geodesic splitting via haversine
//   - Deterministic: same input → same output
//   - Does NOT mutate original geometry
//   - No overlapping segments
//   - Segments shorter than MIN_SEGMENT_M are merged into predecessor
// =============================================================

import crypto from 'crypto';

import {
  assertValidLineString,
  bearing,
  haversineDistance,
  lineStringLengthM,
} from '../geometry/geoUtils.js';

import { AegisError } from '../types/internal/index.js';
import type { GeoLineString, RouteSegmentInternal } from '../types/internal/index.js';

// -------------------------------------------------------------
// Configuration
// -------------------------------------------------------------

/** Target segment length in metres */
export const TARGET_SEGMENT_M = 100;

/** Segments shorter than this are merged into their predecessor */
export const MIN_SEGMENT_M = 10;

// -------------------------------------------------------------
// Segmentation
// -------------------------------------------------------------

/**
 * Segments a GeoJSON LineString into ~100 m chunks.
 *
 * @param geometry    The route geometry to segment
 * @param routeId     Parent route ID (used for deterministic segment IDs)
 * @param totalDurS   Full route duration in seconds (used for proportional time estimates)
 *
 * @returns Ordered array of RouteSegmentInternal (zero-based sequence)
 */
export function segmentRoute(
  geometry: GeoLineString,
  routeId: string,
  totalDurS: number,
): RouteSegmentInternal[] {
  assertValidLineString(geometry, 'segmentation input');

  const totalLengthM = lineStringLengthM(geometry);
  if (totalLengthM === 0) {
    throw new AegisError('empty-route', 'Route geometry has zero length', 422);
  }

  // Collect segment coordinate windows
  const windows = buildSegmentWindows(geometry, TARGET_SEGMENT_M);

  // Merge tail segments that are too short
  const mergedWindows = mergeTailWindow(windows);

  // Build RouteSegmentInternal objects
  const segments: RouteSegmentInternal[] = mergedWindows.map((coords, idx) => {
    const segGeom: GeoLineString = { type: 'LineString', coordinates: coords };
    const segLengthM = lineStringLengthM(segGeom);

    // Deterministic segment ID: hash(routeId + sequence)
    const segId = deterministicId(routeId, idx);

    // Proportional duration estimate
    const segDurS = totalLengthM > 0
      ? (segLengthM / totalLengthM) * totalDurS
      : 0;

    // Bearing: first → last coordinate of segment
    const [lng0, lat0] = coords[0]!;
    const [lngN, latN] = coords[coords.length - 1]!;
    const segBearing = bearing(
      { lat: lat0, lng: lng0 },
      { lat: latN, lng: lngN },
    );

    return {
      id:         segId,
      sequence:   idx,
      geometry:   segGeom,
      lengthM:    segLengthM,
      bearingDeg: segBearing,
      durationS:  segDurS,
    };
  });

  return segments;
}

// -------------------------------------------------------------
// Internal helpers
// -------------------------------------------------------------

/**
 * Walks the polyline and partitions coordinates into windows of ~TARGET_SEGMENT_M.
 * Each window is an array of [lng, lat] pairs forming one segment's geometry.
 */
function buildSegmentWindows(
  geometry: GeoLineString,
  targetM: number,
): [number, number][][] {
  const windows: [number, number][][] = [];
  let current: [number, number][] = [geometry.coordinates[0]!];
  let accumulated = 0;

  for (let i = 1; i < geometry.coordinates.length; i++) {
    const prev = geometry.coordinates[i - 1]!;
    const next = geometry.coordinates[i]!;

    const segDist = haversineDistance(
      { lat: prev[1], lng: prev[0] },
      { lat: next[1], lng: next[0] },
    );

    accumulated += segDist;
    current.push(next);

    if (accumulated >= targetM && i < geometry.coordinates.length - 1) {
      windows.push(current);
      // Share the endpoint as the start of the next segment (continuity)
      current = [next];
      accumulated = 0;
    }
  }

  // Flush the last segment
  if (current.length >= 2) {
    windows.push(current);
  } else if (windows.length > 0 && current.length === 1) {
    // Single dangling point — add it to the last window
    const last = windows[windows.length - 1]!;
    last.push(current[0]!);
  }

  return windows;
}

/**
 * If the tail window is shorter than MIN_SEGMENT_M and there is a
 * predecessor, merge it into the predecessor.
 */
function mergeTailWindow(windows: [number, number][][]): [number, number][][] {
  if (windows.length < 2) return windows;

  const tail = windows[windows.length - 1]!;
  const tailLen = haversineDistance(
    { lat: tail[0]![1], lng: tail[0]![0] },
    { lat: tail[tail.length - 1]![1], lng: tail[tail.length - 1]![0] },
  );

  if (tailLen < MIN_SEGMENT_M) {
    const result = windows.slice(0, -1);
    const prev = result[result.length - 1]!;
    // Append tail coords (skip duplicate first coord)
    result[result.length - 1] = [...prev, ...tail.slice(1)];
    return result;
  }
  return windows;
}

/**
 * Produces a deterministic RFC4122 UUID (version 5 variant) from routeId + sequence.
 */
function deterministicId(routeId: string, seq: number): string {
  const bytes = crypto
    .createHash('sha256')
    .update(`${routeId}:${seq}`)
    .digest()
    .subarray(0, 16);

  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
