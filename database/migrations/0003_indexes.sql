-- =============================================================
-- 0003_indexes.sql
-- AegisRoute — Spatial (GIST) + performance indexes
-- Depends on: 0002_core_tables.sql
-- Idempotent via CREATE INDEX IF NOT EXISTS
-- =============================================================

-- -------------------------------------------------------------
-- route_requests — spatial
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_route_requests_origin
  ON route_requests USING GIST (origin);

CREATE INDEX IF NOT EXISTS idx_route_requests_destination
  ON route_requests USING GIST (destination);

CREATE INDEX IF NOT EXISTS idx_route_requests_requested_at
  ON route_requests (requested_at DESC);

-- -------------------------------------------------------------
-- routes — FK + score lookup
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_routes_request_id
  ON routes (request_id);

CREATE INDEX IF NOT EXISTS idx_routes_geometry
  ON routes USING GIST (geometry);

CREATE INDEX IF NOT EXISTS idx_routes_is_recommended
  ON routes (is_recommended)
  WHERE is_recommended = true;

CREATE INDEX IF NOT EXISTS idx_routes_created_at
  ON routes (created_at DESC);

-- -------------------------------------------------------------
-- route_segments — FK + spatial (primary hotspot for scoring queries)
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_route_segments_route_id
  ON route_segments (route_id);

CREATE INDEX IF NOT EXISTS idx_route_segments_geometry
  ON route_segments USING GIST (geometry);

-- Composite: route_id + sequence for ordered segment retrieval
CREATE INDEX IF NOT EXISTS idx_route_segments_route_seq
  ON route_segments (route_id, sequence_order);

-- -------------------------------------------------------------
-- flood_zones — spatial (hottest query path: ST_Intersects)
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_flood_zones_geom
  ON flood_zones USING GIST (geom);

CREATE INDEX IF NOT EXISTS idx_flood_zones_severity
  ON flood_zones (severity);

-- Partial index: open-ended zones (valid_until IS NULL).
-- Note: now() cannot be used in index predicates — it is not IMMUTABLE.
CREATE INDEX IF NOT EXISTS idx_flood_zones_valid_open
  ON flood_zones (valid_from)
  WHERE valid_until IS NULL;

CREATE INDEX IF NOT EXISTS idx_flood_zones_valid_until
  ON flood_zones (valid_from, valid_until)
  WHERE valid_until IS NOT NULL;

-- -------------------------------------------------------------
-- flood_scores — FK + temporal retrieval
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_flood_scores_segment_id
  ON flood_scores (segment_id);

CREATE INDEX IF NOT EXISTS idx_flood_scores_scored_at
  ON flood_scores (scored_at DESC);

-- Composite: segment + recency (most-recent score retrieval)
CREATE INDEX IF NOT EXISTS idx_flood_scores_segment_scored
  ON flood_scores (segment_id, scored_at DESC);

CREATE INDEX IF NOT EXISTS idx_flood_scores_tier
  ON flood_scores (tier);

-- -------------------------------------------------------------
-- shade_scores — FK + temporal retrieval
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_shade_scores_segment_id
  ON shade_scores (segment_id);

CREATE INDEX IF NOT EXISTS idx_shade_scores_scored_at
  ON shade_scores (scored_at DESC);

CREATE INDEX IF NOT EXISTS idx_shade_scores_segment_scored
  ON shade_scores (segment_id, scored_at DESC);

-- -------------------------------------------------------------
-- alerts — FK + status filtering (primary operational query)
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_alerts_segment_id
  ON alerts (segment_id);

CREATE INDEX IF NOT EXISTS idx_alerts_status
  ON alerts (status)
  WHERE status IN ('active', 'acknowledged');

CREATE INDEX IF NOT EXISTS idx_alerts_triggered_at
  ON alerts (triggered_at DESC);

-- Composite: active alerts by tier (dashboard queries)
CREATE INDEX IF NOT EXISTS idx_alerts_status_tier
  ON alerts (status, tier)
  WHERE status = 'active';

-- -------------------------------------------------------------
-- alert_subscribers — active-only partial index
-- -------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_alert_subscribers_active
  ON alert_subscribers (is_active)
  WHERE is_active = true;
