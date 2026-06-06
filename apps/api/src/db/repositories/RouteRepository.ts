// =============================================================
// apps/api/src/db/repositories/RouteRepository.ts
// Route + segment persistence and retrieval
// =============================================================

import { sql } from 'kysely';

import type { RankedRoute, RoutingMode } from '../../types/internal/index.js';
import type { TransportProfile } from '../../types/internal/environmental.js';
import type { RouteResultDTO } from '../../routes/mappers.js';
import { dbTierToApiTier } from '../../utils/tierMapper.js';
import { db } from '../client.js';

export class RouteRepository {
  async ensureRequest(
    requestId: string,
    originWkt: string,
    destinationWkt: string,
    preferenceMode: RoutingMode,
    transportProfile: TransportProfile,
  ): Promise<void> {
    await db
      .insertInto('route_requests')
      .values({
        id: requestId,
        origin: originWkt,
        destination: destinationWkt,
        routing_mode: transportProfile,
        preference_mode: preferenceMode,
        transport_profile: transportProfile,
        requested_at: new Date(),
      })
      .onConflict((oc) => oc.column('id').doNothing())
      .execute();
  }

  async persistRankedRoute(
    route: RankedRoute,
    requestId: string,
    preferenceMode: RoutingMode,
    transportProfile: TransportProfile,
  ): Promise<void> {
    const first = route.geometry.coordinates[0]!;
    const last = route.geometry.coordinates[route.geometry.coordinates.length - 1]!;
    await this.ensureRequest(
      requestId,
      `SRID=4326;POINT(${first[0]} ${first[1]})`,
      `SRID=4326;POINT(${last[0]} ${last[1]})`,
      preferenceMode,
      transportProfile,
    );

    await db
      .insertInto('routes')
      .values({
        id: route.id,
        request_id: requestId,
        provider: route.provider,
        geometry: this.lineStringWkt(route.geometry.coordinates),
        duration_seconds: Math.round(route.durationS),
        distance_meters: Math.round(route.distanceM),
        rank: route.rank,
        composite_score: route.metrics.compositeCost,
        is_recommended: route.recommended,
      })
      .onConflict((oc) =>
        oc.column('id').doUpdateSet({
          rank: route.rank,
          composite_score: route.metrics.compositeCost,
          is_recommended: route.recommended,
          updated_at: new Date(),
        }),
      )
      .execute();

    for (const seg of route.segments) {
      await db
        .insertInto('route_segments')
        .values({
          id: seg.id,
          route_id: route.id,
          sequence_order: seg.sequence,
          geometry: this.lineStringWkt(seg.geometry.coordinates),
          length_meters: Math.round(seg.lengthM),
          bearing_degrees: seg.bearingDeg,
          elevation_start_m: seg.elevationStartM ?? null,
          elevation_end_m: seg.elevationEndM ?? null,
        })
        .onConflict((oc) =>
          oc.column('id').doUpdateSet({
            length_meters: Math.round(seg.lengthM),
            bearing_degrees: seg.bearingDeg,
            elevation_start_m: seg.elevationStartM ?? null,
            elevation_end_m: seg.elevationEndM ?? null,
          }),
        )
        .execute();
    }
  }

  async getRouteById(id: string): Promise<RouteResultDTO | null> {
    const route = await db
      .selectFrom('routes')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();

    if (!route) return null;

    const request = await db
      .selectFrom('route_requests')
      .select(['preference_mode', 'transport_profile'])
      .where('id', '=', route.request_id)
      .executeTakeFirst();

    const segments = await db
      .selectFrom('route_segments')
      .selectAll()
      .where('route_id', '=', id)
      .orderBy('sequence_order', 'asc')
      .execute();

    const segmentDtos = await Promise.all(
      segments.map(async (seg) => {
        const flood = await db
          .selectFrom('flood_scores')
          .selectAll()
          .where('segment_id', '=', seg.id)
          .orderBy('scored_at', 'desc')
          .executeTakeFirst();

        const shade = await db
          .selectFrom('shade_scores')
          .selectAll()
          .where('segment_id', '=', seg.id)
          .orderBy('scored_at', 'desc')
          .executeTakeFirst();

        const geomResult = await sql<{ geojson: string }>`
          SELECT ST_AsGeoJSON(${seg.geometry}) AS geojson
        `.execute(db);
        const geojson = JSON.parse(geomResult.rows[0]?.geojson ?? '{"type":"LineString","coordinates":[]}') as {
          type: 'LineString';
          coordinates: [number, number][];
        };

        const frsNorm = flood ? Number(flood.frs_value) : 0;
        return {
          id: seg.id,
          sequence: seg.sequence_order,
          name: null,
          geometry: geojson,
          length_m: Number(seg.length_meters),
          bearing_deg: Number(seg.bearing_degrees ?? 0),
          elevation:
            seg.elevation_start_m != null && seg.elevation_end_m != null
              ? {
                  start_m: Number(seg.elevation_start_m),
                  end_m: Number(seg.elevation_end_m),
                  delta_m: Number(seg.elevation_end_m) - Number(seg.elevation_start_m),
                }
              : null,
          frs: frsNorm * 100,
          frs_normalized: frsNorm,
          frs_tier: dbTierToApiTier(flood?.tier),
          ss: shade ? Number(shade.ss_value) * 100 : 0,
          ss_normalized: shade ? Number(shade.ss_value) : 0,
        };
      }),
    );

    const avgFrsNorm = segmentDtos.reduce((s, x) => s + x.frs_normalized, 0) / Math.max(segmentDtos.length, 1);
    const maxFrsNorm = Math.max(...segmentDtos.map((s) => s.frs_normalized), 0);
    const avgSsNorm = segmentDtos.reduce((s, x) => s + (x.ss_normalized ?? x.ss / 100), 0) / Math.max(segmentDtos.length, 1);

    return {
      id: route.id,
      rank: route.rank,
      recommended: route.is_recommended,
      mode: (request?.preference_mode ?? 'balanced') as RoutingMode,
      duration_s: route.duration_seconds,
      distance_m: Number(route.distance_meters),
      segments: segmentDtos,
      summary: {
        avgFrs100: avgFrsNorm * 100,
        maxFrs100: maxFrsNorm * 100,
        avgFrs: avgFrsNorm,
        maxFrs: maxFrsNorm,
        maxFrsTier: maxFrsNorm <= 0.3 ? 'low' : maxFrsNorm <= 0.6 ? 'moderate' : maxFrsNorm <= 0.8 ? 'high' : 'critical',
        avgSs: avgSsNorm,
        criticalSegmentCount: segmentDtos.filter((s) => s.frs_tier === 'critical').length,
      },
      computedAt: route.created_at.toISOString(),
      expiresAt: route.updated_at.toISOString(),
    };
  }

  async createRequest(
    originWkt: string,
    destinationWkt: string,
    preferenceMode: RoutingMode,
    transportProfile: TransportProfile,
  ): Promise<string> {
    const row = await db
      .insertInto('route_requests')
      .values({
        origin: originWkt,
        destination: destinationWkt,
        routing_mode: transportProfile,
        preference_mode: preferenceMode,
        transport_profile: transportProfile,
        requested_at: new Date(),
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return row.id;
  }

  private lineStringWkt(coords: [number, number][]): string {
    const pairs = coords.map(([lng, lat]) => `${lng} ${lat}`).join(', ');
    return `SRID=4326;LINESTRING(${pairs})`;
  }
}
