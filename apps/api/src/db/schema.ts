// =============================================================
// apps/api/src/db/schema.ts
// AegisRoute — Kysely schema (SDD core tables only)
// =============================================================

import type { ColumnType, Generated, Insertable, Selectable, Updateable } from 'kysely';

export type GeometryColumn = ColumnType<string, string, string>;

export interface RouteRequestsTable {
  id: Generated<string>;
  origin: GeometryColumn;
  destination: GeometryColumn;
  routing_mode: 'walking' | 'cycling' | 'driving' | 'transit';
  preference_mode: 'fastest' | 'flood-safe' | 'shaded' | 'balanced' | null;
  transport_profile: 'walking' | 'cycling' | 'driving' | 'transit' | null;
  requested_at: ColumnType<Date, Date | string, never>;
  created_at: Generated<Date>;
}

export interface RoutesTable {
  id: Generated<string>;
  request_id: string;
  provider: string;
  geometry: GeometryColumn;
  duration_seconds: number;
  distance_meters: number;
  rank: ColumnType<number, number | undefined, number>;
  composite_score: number | null;
  is_recommended: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface RouteSegmentsTable {
  id: Generated<string>;
  route_id: string;
  sequence_order: number;
  geometry: GeometryColumn;
  length_meters: number;
  bearing_degrees: number | null;
  elevation_start_m: number | null;
  elevation_end_m: number | null;
  created_at: Generated<Date>;
}

export interface FloodZonesTable {
  id: Generated<string>;
  geom: GeometryColumn;
  severity: 'low' | 'medium' | 'high' | 'extreme';
  source_name: string;
  source_ref: string | null;
  valid_from: Date | null;
  valid_until: Date | null;
  metadata: ColumnType<Record<string, unknown>, string, string>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface FloodScoresTable {
  id: Generated<string>;
  segment_id: string;
  rainfall_mm_hr: number | null;
  flood_overlap_pct: number | null;
  frs_value: number;
  tier: 'safe' | 'caution' | 'danger' | 'critical';
  scored_at: Generated<Date>;
  weather_snapshot: ColumnType<Record<string, unknown>, string, string>;
  created_at: Generated<Date>;
}

export interface ShadeScoresTable {
  id: Generated<string>;
  segment_id: string;
  canopy_pct: number;
  shadow_pct: number;
  ss_value: number;
  scored_at: Generated<Date>;
  created_at: Generated<Date>;
}

export interface RoutingModesTable {
  code: string;
  label: string;
  is_active: ColumnType<boolean, boolean | undefined, boolean>;
  created_at: Generated<Date>;
}

export interface ScoreCacheMetadataTable {
  id: Generated<string>;
  cache_key: string;
  cache_layer: 'route' | 'score' | 'weather' | 'tile';
  segment_id: string | null;
  route_id: string | null;
  ttl_seconds: number;
  hit_count: ColumnType<number, number | undefined, number>;
  last_hit_at: Date | null;
  invalidated_at: Date | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface Database {
  route_requests: RouteRequestsTable;
  routes: RoutesTable;
  route_segments: RouteSegmentsTable;
  flood_zones: FloodZonesTable;
  flood_scores: FloodScoresTable;
  shade_scores: ShadeScoresTable;
  routing_modes: RoutingModesTable;
  score_cache_metadata: ScoreCacheMetadataTable;
}

export type RouteRequest = Selectable<RouteRequestsTable>;
export type NewRouteRequest = Insertable<RouteRequestsTable>;
export type Route = Selectable<RoutesTable>;
export type NewRoute = Insertable<RoutesTable>;
export type RouteUpdate = Updateable<RoutesTable>;
export type RouteSegment = Selectable<RouteSegmentsTable>;
export type NewRouteSegment = Insertable<RouteSegmentsTable>;
export type FloodZone = Selectable<FloodZonesTable>;
export type NewFloodZone = Insertable<FloodZonesTable>;
export type FloodScore = Selectable<FloodScoresTable>;
export type NewFloodScore = Insertable<FloodScoresTable>;
export type ShadeScore = Selectable<ShadeScoresTable>;
export type NewShadeScore = Insertable<ShadeScoresTable>;

/** Kysely database handle type (used by db/client.ts). */
export type DB = Database;
