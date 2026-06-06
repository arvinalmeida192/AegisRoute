// =============================================================
// apps/api/src/spatial/FloodZoneService.ts
// AegisRoute — PostGIS flood-zone intersection analytics
// =============================================================

import { sql } from 'kysely';

import { db } from '../db/client.js';
import { floodOverlapPct } from '../db/spatial.js';
import { mapWithConcurrency } from '../utils/concurrency.js';

const FLOOD_QUERY_CONCURRENCY = Number(process.env['FLOOD_OVERLAP_CONCURRENCY'] ?? 12);

export interface SegmentFloodOverlap {
  segmentId: string;
  overlapPct: number;
}

export class FloodZoneService {
  /**
   * Compute max flood-zone overlap % for a segment WKT geometry.
   * Returns 0 when no intersection or DB unavailable.
   */
  async getMaxOverlapForSegment(segmentId: string, wktLineString: string): Promise<number> {
    void segmentId;
    try {
      const result = await sql<{ overlap_pct: number }>`
        SELECT COALESCE(MAX(
          ST_Length(ST_Intersection(
            ST_GeomFromText(${wktLineString}, 4326)::geography,
            fz.geom::geography
          )) / NULLIF(ST_Length(ST_GeomFromText(${wktLineString}, 4326)::geography), 0) * 100
        ), 0) AS overlap_pct
        FROM flood_zones fz
        WHERE ST_Intersects(ST_GeomFromText(${wktLineString}, 4326), fz.geom)
      `.execute(db);

      const row = result.rows[0];
      return row ? Number(row.overlap_pct) : 0;
    } catch {
      return 0;
    }
  }

  /** Parallel flood overlap lookup for many segments (avoids serial PostGIS waits). */
  async getOverlapMapForSegments(
    segments: Array<{ segmentId: string; wktLineString: string }>,
  ): Promise<Map<string, number>> {
    const entries = await mapWithConcurrency(
      segments,
      FLOOD_QUERY_CONCURRENCY,
      async ({ segmentId, wktLineString }) => {
        const overlapPct = await this.getMaxOverlapForSegment(segmentId, wktLineString);
        return [segmentId, overlapPct] as const;
      },
    );
    return new Map(entries);
  }

  /** Batch overlap for route segments by route_id */
  async getOverlapsForRoute(routeId: string): Promise<SegmentFloodOverlap[]> {
    try {
      const result = await sql<{ id: string; overlap_pct: number }>`
        SELECT
          rs.id,
          COALESCE(MAX(
            ${floodOverlapPct('rs.geometry', 'fz.geom')}
          ), 0) AS overlap_pct
        FROM route_segments rs
        JOIN flood_zones fz ON ST_Intersects(rs.geometry, fz.geom)
        WHERE rs.route_id = ${routeId}
        GROUP BY rs.id
      `.execute(db);

      return result.rows.map((r) => ({
        segmentId: r.id,
        overlapPct: Number(r.overlap_pct),
      }));
    } catch {
      return [];
    }
  }
}

export function coordsToWKT(coords: [number, number][]): string {
  const pairs = coords.map(([lng, lat]) => `${lng} ${lat}`).join(', ');
  return `LINESTRING(${pairs})`;
}
