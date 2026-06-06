// =============================================================
// apps/api/src/geometry/geoUtils.ts
// AegisRoute — Core WGS84 geometry utilities
//
// All calculations assume EPSG:4326 (WGS84).
// Coordinates are stored in GeoJSON order: [lng, lat].
// =============================================================

import { AegisError } from '../types/internal/index.js';
import type { LatLng, GeoLineString, BoundingBox } from '../types/internal/index.js';

const EARTH_RADIUS_M = 6_371_000; // mean Earth radius in metres

// -------------------------------------------------------------
// Conversion helpers
// -------------------------------------------------------------

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

// -------------------------------------------------------------
// Haversine distance
// -------------------------------------------------------------

/**
 * Geodesic distance between two WGS84 points using the haversine formula.
 * Returns distance in metres.
 */
export function haversineDistance(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;

  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// -------------------------------------------------------------
// Bearing
// -------------------------------------------------------------

/**
 * Forward bearing from point a to point b, in degrees [0, 360).
 */
export function bearing(a: LatLng, b: LatLng): number {
  const dLng  = toRad(b.lng - a.lng);
  const lat1  = toRad(a.lat);
  const lat2  = toRad(b.lat);

  const x = Math.sin(dLng) * Math.cos(lat2);
  const y =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  return (toDeg(Math.atan2(x, y)) + 360) % 360;
}

/**
 * Destination point reached from `from` travelling `distanceM` metres at `bearingDeg`.
 */
export function destinationPoint(from: LatLng, bearingDeg: number, distanceM: number): LatLng {
  const angularDist = distanceM / EARTH_RADIUS_M;
  const θ = toRad(bearingDeg);
  const φ1 = toRad(from.lat);
  const λ1 = toRad(from.lng);

  const φ2 = Math.asin(
    Math.sin(φ1) * Math.cos(angularDist) +
      Math.cos(φ1) * Math.sin(angularDist) * Math.cos(θ),
  );
  const λ2 =
    λ1 +
    Math.atan2(
      Math.sin(θ) * Math.sin(angularDist) * Math.cos(φ1),
      Math.cos(angularDist) - Math.sin(φ1) * Math.sin(φ2),
    );

  return { lat: toDeg(φ2), lng: ((toDeg(λ2) + 540) % 360) - 180 };
}

// -------------------------------------------------------------
// Coordinate validation
// -------------------------------------------------------------

/** Returns true if the coordinate is a valid WGS84 position. */
export function isValidLatLng(p: LatLng): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= -90 && p.lat <= 90 &&
    p.lng >= -180 && p.lng <= 180
  );
}

/**
 * Validates a coordinate pair and throws AegisError on failure.
 */
export function assertValidLatLng(p: LatLng, field?: string): void {
  if (!isValidLatLng(p)) {
    throw new AegisError(
      'invalid-coordinates',
      `Invalid coordinate: lat=${p.lat}, lng=${p.lng}`,
      422,
      field,
    );
  }
}

// -------------------------------------------------------------
// GeoJSON LineString utilities
// -------------------------------------------------------------

/**
 * Validates a GeoJSON LineString. Throws AegisError if invalid.
 * A valid LineString has ≥ 2 coordinate pairs, each finite.
 */
export function assertValidLineString(geom: GeoLineString, context?: string): void {
  if (geom.type !== 'LineString') {
    throw new AegisError('geometry-invalid', `Expected LineString, got: ${geom.type}`, 422);
  }
  if (!Array.isArray(geom.coordinates) || geom.coordinates.length < 2) {
    throw new AegisError(
      'geometry-invalid',
      `LineString must have ≥ 2 coordinates${context ? ` (${context})` : ''}`,
      422,
    );
  }
  for (const [lng, lat] of geom.coordinates) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
      throw new AegisError(
        'geometry-invalid',
        `LineString contains non-finite coordinate: [${lng}, ${lat}]`,
        422,
      );
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new AegisError(
        'geometry-invalid',
        `LineString coordinate out of WGS84 range: [${lng}, ${lat}]`,
        422,
      );
    }
  }
}

// -------------------------------------------------------------
// Route distance
// -------------------------------------------------------------

/**
 * Total geodesic length of a LineString in metres.
 */
export function lineStringLengthM(geom: GeoLineString): number {
  let total = 0;
  for (let i = 1; i < geom.coordinates.length; i++) {
    const [lng0, lat0] = geom.coordinates[i - 1]!;
    const [lng1, lat1] = geom.coordinates[i]!;
    total += haversineDistance({ lat: lat0, lng: lng0 }, { lat: lat1, lng: lng1 });
  }
  return total;
}

// -------------------------------------------------------------
// Bounding box
// -------------------------------------------------------------

/**
 * Computes the bounding box of a GeoJSON LineString.
 */
export function boundingBoxOf(geom: GeoLineString): BoundingBox {
  let minLat =  Infinity;
  let maxLat = -Infinity;
  let minLng =  Infinity;
  let maxLng = -Infinity;

  for (const [lng, lat] of geom.coordinates) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  return {
    sw: { lat: minLat, lng: minLng },
    ne: { lat: maxLat, lng: maxLng },
  };
}

// -------------------------------------------------------------
// Point interpolation along a LineString
// -------------------------------------------------------------

/**
 * Interpolates a point at `distM` metres along a LineString.
 * Returns null if distM exceeds the total length.
 */
export function interpolateAt(
  geom: GeoLineString,
  distM: number,
): [number, number] | null {
  let accumulated = 0;

  for (let i = 1; i < geom.coordinates.length; i++) {
    const [lng0, lat0] = geom.coordinates[i - 1]!;
    const [lng1, lat1] = geom.coordinates[i]!;
    const segLen = haversineDistance({ lat: lat0, lng: lng0 }, { lat: lat1, lng: lng1 });

    if (accumulated + segLen >= distM) {
      const t = segLen > 0 ? (distM - accumulated) / segLen : 0;
      return [
        lng0 + t * (lng1 - lng0),
        lat0 + t * (lat1 - lat0),
      ];
    }
    accumulated += segLen;
  }
  return null;
}

// -------------------------------------------------------------
// GeoJSON normalisation
// -------------------------------------------------------------

/**
 * Normalises a raw coordinate array into a GeoLineString,
 * accepting both [lng, lat] and {lat, lng} forms.
 */
export function normaliseToLineString(
  raw: [number, number][] | Array<{ lat: number; lng: number }>,
): GeoLineString {
  const coordinates: [number, number][] = raw.map((p) => {
    if (Array.isArray(p)) return [p[0], p[1]];
    return [p.lng, p.lat];
  });

  return { type: 'LineString', coordinates };
}
