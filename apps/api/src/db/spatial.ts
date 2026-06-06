// =============================================================
// apps/api/src/db/spatial.ts
// AegisRoute — PostGIS spatial query helpers
// Dev B responsibility: spatial query building blocks ONLY.
// Business logic using these is implemented by other devs.
// =============================================================

import { sql } from 'kysely';
import type { Expression, RawBuilder } from 'kysely';

// -------------------------------------------------------------
// Geometry casting helpers
// Raw geometry columns must be cast for use in comparisons.
// -------------------------------------------------------------

/**
 * Cast a geometry column to GeoJSON text via PostGIS.
 * Use in SELECT for JSON API responses.
 */
export function asGeoJSON(column: string): RawBuilder<string> {
  return sql`ST_AsGeoJSON(${sql.ref(column)})::text`;
}

/**
 * Cast a WKT text literal to a geometry value.
 * Use when inserting/comparing geometry from text.
 */
export function fromWKT(wkt: string, srid = 4326): RawBuilder<string> {
  return sql`ST_GeomFromText(${wkt}, ${sql.lit(srid)})`;
}

/**
 * Build a Point geometry from lon/lat.
 */
export function makePoint(lon: number, lat: number, srid = 4326): RawBuilder<string> {
  return sql`ST_SetSRID(ST_MakePoint(${sql.lit(lon)}, ${sql.lit(lat)}), ${sql.lit(srid)})`;
}

// -------------------------------------------------------------
// Spatial predicate helpers
// These produce SQL fragments used in WHERE clauses.
// -------------------------------------------------------------

/**
 * ST_Intersects predicate — returns true where geom a intersects geom b.
 * Usage: WHERE ST_Intersects(segment.geometry, flood_zone.geom)
 */
export function intersects(geomA: Expression<unknown>, geomB: Expression<unknown>): RawBuilder<boolean> {
  return sql`ST_Intersects(${geomA}, ${geomB})`;
}

/**
 * ST_DWithin predicate — true where geom is within distance_meters of point.
 * PostGIS geography cast ensures metre-based distance.
 */
export function dWithin(
  geom: Expression<unknown>,
  lon: number,
  lat: number,
  distanceMeters: number,
): RawBuilder<boolean> {
  return sql`ST_DWithin(
    ${geom}::geography,
    ST_SetSRID(ST_MakePoint(${sql.lit(lon)}, ${sql.lit(lat)}), 4326)::geography,
    ${sql.lit(distanceMeters)}
  )`;
}

/**
 * Flood overlap percentage of a segment geometry against a flood zone.
 * Returns numeric 0–100.
 *
 * Example usage (in scoring sidecar or scoring query):
 *   SELECT (ST_Length(ST_Intersection(seg.geometry, fz.geom)::geography)
 *           / NULLIF(ST_Length(seg.geometry::geography), 0)) * 100
 *   FROM route_segments seg, flood_zones fz
 *   WHERE seg.id = $1
 *     AND ST_Intersects(seg.geometry, fz.geom)
 */
export function floodOverlapPct(
  segmentGeomRef: string,
  floodZoneGeomRef: string,
): RawBuilder<number> {
  return sql`
    ROUND(
      (
        ST_Length(
          ST_Intersection(${sql.ref(segmentGeomRef)}, ${sql.ref(floodZoneGeomRef)})::geography
        )
        / NULLIF(ST_Length(${sql.ref(segmentGeomRef)}::geography), 0)
      ) * 100,
      2
    )
  `;
}

/**
 * Geometry validity check — useful for data ingestion validation.
 * Returns SQL boolean expression.
 */
export function isValidGeometry(geomRef: string): RawBuilder<boolean> {
  return sql`ST_IsValid(${sql.ref(geomRef)})`;
}

/**
 * Repair invalid geometry (ST_MakeValid) — use when ingesting external GIS data.
 */
export function makeValid(geomRef: string): RawBuilder<string> {
  return sql`ST_MakeValid(${sql.ref(geomRef)})`;
}

/**
 * Bounding box expansion — useful for nearby zone queries before exact intersection.
 * Expands geom bounding box by buffer_meters (approx, in degrees at equator).
 */
export function bboxBuffer(geomRef: string, bufferMeters: number): RawBuilder<string> {
  // Convert rough metres to degrees (1 degree ≈ 111 km at equator)
  const bufferDeg = bufferMeters / 111_000;
  return sql`ST_Expand(${sql.ref(geomRef)}, ${sql.lit(bufferDeg)})`;
}
