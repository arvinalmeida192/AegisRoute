-- =============================================================
-- 0002_core_tables.sql
-- AegisRoute — Core schema tables
-- Depends on: 0001_extensions.sql
-- Idempotent via CREATE TABLE IF NOT EXISTS
-- =============================================================

-- -------------------------------------------------------------
-- route_requests
-- Captures the raw user navigation request (origin → dest)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_requests (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  origin           GEOMETRY(Point, 4326) NOT NULL,
  destination      GEOMETRY(Point, 4326) NOT NULL,
  routing_mode     TEXT        NOT NULL
                     CHECK (routing_mode IN ('walking', 'cycling', 'driving', 'transit')),
  requested_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE  route_requests                IS 'Raw navigation requests from users or API consumers.';
COMMENT ON COLUMN route_requests.origin         IS 'Start point in WGS84.';
COMMENT ON COLUMN route_requests.destination    IS 'End point in WGS84.';
COMMENT ON COLUMN route_requests.routing_mode   IS 'Transport mode: walking | cycling | driving | transit.';
COMMENT ON COLUMN route_requests.requested_at   IS 'Wall-clock time the request was submitted.';

-- -------------------------------------------------------------
-- routes
-- One or more computed routes associated with a request
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS routes (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id       UUID        NOT NULL
                     REFERENCES route_requests(id) ON DELETE CASCADE,
  provider         TEXT        NOT NULL,           -- e.g. 'osrm', 'mapbox', 'internal'
  geometry         GEOMETRY(LineString, 4326) NOT NULL,
  duration_seconds INTEGER     NOT NULL CHECK (duration_seconds >= 0),
  distance_meters  NUMERIC(12,2) NOT NULL CHECK (distance_meters >= 0),
  rank             SMALLINT    NOT NULL DEFAULT 1 CHECK (rank >= 1),
  composite_score  NUMERIC(5,3),                   -- normalised 0–1; populated post-scoring
  is_recommended   BOOLEAN     NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE  routes                  IS 'Computed routes for a navigation request.';
COMMENT ON COLUMN routes.provider         IS 'Routing provider/engine that generated this route.';
COMMENT ON COLUMN routes.rank             IS '1 = primary route; higher values = alternatives.';
COMMENT ON COLUMN routes.composite_score  IS 'Normalised composite safety/comfort score (0–1, higher = safer).';

-- -------------------------------------------------------------
-- route_segments
-- A route is decomposed into ordered segments for scoring
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS route_segments (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id         UUID        NOT NULL
                     REFERENCES routes(id) ON DELETE CASCADE,
  sequence_order   SMALLINT    NOT NULL CHECK (sequence_order >= 0),
  geometry         GEOMETRY(LineString, 4326) NOT NULL,
  length_meters    NUMERIC(10,2) NOT NULL CHECK (length_meters >= 0),
  bearing_degrees  NUMERIC(5,2) CHECK (bearing_degrees >= 0 AND bearing_degrees < 360),
  elevation_start_m NUMERIC(8,2),
  elevation_end_m   NUMERIC(8,2),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT uq_route_segment_order UNIQUE (route_id, sequence_order)
);

COMMENT ON TABLE  route_segments               IS 'Ordered sub-segments of a route used for fine-grained scoring.';
COMMENT ON COLUMN route_segments.sequence_order IS 'Zero-based ordering of segments within a route.';
COMMENT ON COLUMN route_segments.bearing_degrees IS 'Segment heading in degrees (0 = North, clockwise).';

-- -------------------------------------------------------------
-- flood_zones
-- Spatial polygons representing flood risk areas (external GIS data)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS flood_zones (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  geom             GEOMETRY(MultiPolygon, 4326) NOT NULL,
  severity         TEXT        NOT NULL
                     CHECK (severity IN ('low', 'medium', 'high', 'extreme')),
  source_name      TEXT        NOT NULL,           -- e.g. 'FEMA', 'IMD', 'local_authority'
  source_ref       TEXT,                           -- external record ID / layer name
  valid_from       TIMESTAMPTZ,
  valid_until      TIMESTAMPTZ,
  metadata         JSONB       NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE  flood_zones           IS 'Flood-risk polygon zones sourced from authoritative GIS datasets.';
COMMENT ON COLUMN flood_zones.severity  IS 'Flood severity classification: low | medium | high | extreme.';
COMMENT ON COLUMN flood_zones.metadata  IS 'Source-specific attributes (depth estimates, return period, etc.).';

-- -------------------------------------------------------------
-- flood_scores
-- Per-segment flood risk scoring (FRS)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS flood_scores (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  segment_id       UUID        NOT NULL
                     REFERENCES route_segments(id) ON DELETE CASCADE,
  rainfall_mm_hr   NUMERIC(7,2),                  -- precipitation intensity at scoring time
  flood_overlap_pct NUMERIC(5,2)
                     CHECK (flood_overlap_pct BETWEEN 0 AND 100),
  frs_value        NUMERIC(5,3) NOT NULL
                     CHECK (frs_value BETWEEN 0 AND 1),
  tier             TEXT        NOT NULL
                     CHECK (tier IN ('safe', 'caution', 'danger', 'critical')),
  scored_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  weather_snapshot JSONB       NOT NULL DEFAULT '{}',  -- raw weather API payload at scoring time
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE  flood_scores                    IS 'Flood Risk Scores (FRS) computed per route segment.';
COMMENT ON COLUMN flood_scores.frs_value          IS 'Normalised flood risk score: 0 = no risk, 1 = maximum risk.';
COMMENT ON COLUMN flood_scores.tier               IS 'Discrete risk tier derived from frs_value thresholds.';
COMMENT ON COLUMN flood_scores.weather_snapshot   IS 'Snapshot of weather payload used in FRS computation.';

-- -------------------------------------------------------------
-- shade_scores
-- Per-segment shade/heat comfort scoring (SS)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS shade_scores (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  segment_id       UUID        NOT NULL
                     REFERENCES route_segments(id) ON DELETE CASCADE,
  canopy_pct       NUMERIC(5,2) NOT NULL
                     CHECK (canopy_pct BETWEEN 0 AND 100),
  shadow_pct       NUMERIC(5,2) NOT NULL
                     CHECK (shadow_pct BETWEEN 0 AND 100),
  ss_value         NUMERIC(5,3) NOT NULL
                     CHECK (ss_value BETWEEN 0 AND 1),
  scored_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE  shade_scores           IS 'Shade Scores (SS) for thermal comfort per route segment.';
COMMENT ON COLUMN shade_scores.ss_value  IS 'Normalised shade score: 0 = no shade, 1 = full shade.';

-- -------------------------------------------------------------
-- alerts
-- Safety alerts triggered per segment by FRS thresholds
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  segment_id       UUID        NOT NULL
                     REFERENCES route_segments(id) ON DELETE CASCADE,
  frs_trigger      NUMERIC(5,3) NOT NULL,          -- frs_value that caused this alert
  tier             TEXT        NOT NULL
                     CHECK (tier IN ('caution', 'danger', 'critical')),
  message          TEXT        NOT NULL,
  triggered_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at  TIMESTAMPTZ,
  acknowledged_by  TEXT,                           -- authority ID or username
  resolved_at      TIMESTAMPTZ,
  status           TEXT        NOT NULL DEFAULT 'active'
                     CHECK (status IN ('active', 'acknowledged', 'resolved', 'expired')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE  alerts                   IS 'Safety alerts generated when FRS exceeds configured thresholds.';
COMMENT ON COLUMN alerts.frs_trigger       IS 'FRS value that caused this alert to be created.';
COMMENT ON COLUMN alerts.acknowledged_by   IS 'Identifier of the authority that acknowledged the alert.';

-- -------------------------------------------------------------
-- alert_subscribers
-- Authority/webhook registry for outbound alert notifications
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alert_subscribers (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name             TEXT        NOT NULL,
  contact_email    TEXT,
  webhook_url      TEXT,
  webhook_secret   TEXT,                           -- HMAC secret; never returned in API responses
  alert_tiers      TEXT[]      NOT NULL DEFAULT '{caution,danger,critical}',
  is_active        BOOLEAN     NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_subscriber_has_contact
    CHECK (contact_email IS NOT NULL OR webhook_url IS NOT NULL)
);

COMMENT ON TABLE  alert_subscribers                IS 'Registry of authorities/endpoints that receive alert notifications.';
COMMENT ON COLUMN alert_subscribers.webhook_secret IS 'HMAC secret for verifying outbound webhook payloads — never expose via API.';
COMMENT ON COLUMN alert_subscribers.alert_tiers    IS 'Subscriber receives alerts only for the listed severity tiers.';

-- -------------------------------------------------------------
-- routing_modes  (reference / lookup table)
-- Seeded in 0004_seed_modes.sql; defined here for FK use
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS routing_modes (
  code             TEXT        PRIMARY KEY,        -- matches route_requests.routing_mode
  label            TEXT        NOT NULL,
  is_active        BOOLEAN     NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE routing_modes IS 'Reference table for supported routing modes.';

-- -------------------------------------------------------------
-- updated_at auto-maintenance trigger function
-- -------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach trigger to all tables with updated_at
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['routes','flood_zones','alerts','alert_subscribers'] LOOP
    EXECUTE format(
      'DROP TRIGGER IF EXISTS trg_set_updated_at ON %I;
       CREATE TRIGGER trg_set_updated_at
       BEFORE UPDATE ON %I
       FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END
$$;
