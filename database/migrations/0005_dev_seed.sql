-- =============================================================
-- 0005_dev_seed.sql
-- AegisRoute — Minimal development fixture data
-- Depends on: 0002_core_tables.sql, 0004_seed_modes.sql
-- WARNING: NOT for production — dev environment only
-- Idempotent via INSERT ... ON CONFLICT DO NOTHING
-- =============================================================

-- Use deterministic UUIDs for dev fixtures so re-runs are safe
-- (generated offline; not tied to gen_random_uuid runtime)

-- -------------------------------------------------------------
-- Fixture: alert subscriber (local authority webhook)
-- -------------------------------------------------------------
INSERT INTO alert_subscribers (
  id,
  name,
  contact_email,
  webhook_url,
  alert_tiers,
  is_active
) VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Dev Authority',
  'alerts@dev.local',
  'http://localhost:9999/webhook/alerts',
  '{caution,danger,critical}',
  true
)
ON CONFLICT (id) DO NOTHING;

-- -------------------------------------------------------------
-- Fixture: small flood zone polygon (downtown dev bbox)
-- Centred roughly on a neutral location for dev testing.
-- Coordinates describe a ~500m² dummy polygon (WGS84).
-- -------------------------------------------------------------
INSERT INTO flood_zones (
  id,
  geom,
  severity,
  source_name,
  source_ref,
  metadata
) VALUES (
  '00000000-0000-0000-0000-000000000002',
  ST_GeomFromText(
    'MULTIPOLYGON(((
       -0.1260 51.5010,
       -0.1240 51.5010,
       -0.1240 51.5000,
       -0.1260 51.5000,
       -0.1260 51.5010
    )))',
    4326
  ),
  'medium',
  'dev_fixture',
  'DEV-FZ-001',
  '{"note": "Development fixture — not real flood data"}'
)
ON CONFLICT (id) DO NOTHING;

-- -------------------------------------------------------------
-- Fixture: sample route_request + route + 2 segments
-- Used for integration tests and local scoring sidecar tests
-- -------------------------------------------------------------
INSERT INTO route_requests (
  id,
  origin,
  destination,
  routing_mode,
  requested_at
) VALUES (
  '00000000-0000-0000-0000-000000000010',
  ST_SetSRID(ST_MakePoint(-0.1270, 51.5005), 4326),
  ST_SetSRID(ST_MakePoint(-0.1230, 51.5005), 4326),
  'walking',
  now()
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO routes (
  id,
  request_id,
  provider,
  geometry,
  duration_seconds,
  distance_meters,
  rank
) VALUES (
  '00000000-0000-0000-0000-000000000011',
  '00000000-0000-0000-0000-000000000010',
  'osrm',
  ST_GeomFromText(
    'LINESTRING(-0.1270 51.5005, -0.1250 51.5005, -0.1230 51.5005)',
    4326
  ),
  420,
  312.5,
  1
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO route_segments (
  id,
  route_id,
  sequence_order,
  geometry,
  length_meters,
  bearing_degrees
) VALUES
  (
    '00000000-0000-0000-0000-000000000012',
    '00000000-0000-0000-0000-000000000011',
    0,
    ST_GeomFromText('LINESTRING(-0.1270 51.5005, -0.1250 51.5005)', 4326),
    156.25,
    90.0
  ),
  (
    '00000000-0000-0000-0000-000000000013',
    '00000000-0000-0000-0000-000000000011',
    1,
    ST_GeomFromText('LINESTRING(-0.1250 51.5005, -0.1230 51.5005)', 4326),
    156.25,
    90.0
  )
ON CONFLICT (id) DO NOTHING;
