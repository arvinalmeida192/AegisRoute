-- =============================================================
-- 0012_route_preference_mode.sql
-- Separate SDD preference mode from transport profile
-- =============================================================

ALTER TABLE route_requests
  ADD COLUMN IF NOT EXISTS preference_mode TEXT
    CHECK (preference_mode IS NULL OR preference_mode IN ('fastest', 'flood-safe', 'shaded', 'balanced'));

ALTER TABLE route_requests
  ADD COLUMN IF NOT EXISTS transport_profile TEXT
    CHECK (transport_profile IS NULL OR transport_profile IN ('walking', 'cycling', 'driving', 'transit'));

UPDATE route_requests
SET transport_profile = routing_mode
WHERE transport_profile IS NULL;

UPDATE route_requests
SET preference_mode = 'balanced'
WHERE preference_mode IS NULL;

COMMENT ON COLUMN route_requests.preference_mode IS 'SDD routing preference: fastest | flood-safe | shaded | balanced';
COMMENT ON COLUMN route_requests.transport_profile IS 'OSRM/Maps transport profile: walking | cycling | driving | transit';
