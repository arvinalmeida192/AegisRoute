-- =============================================================
-- 0006_sdd_cache_metadata.sql
-- SDD §11 — Redis cache hit tracking (optional metadata layer)
-- Depends on: 0002_core_tables.sql
-- =============================================================

CREATE TABLE IF NOT EXISTS score_cache_metadata (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key        TEXT        NOT NULL UNIQUE,
  cache_layer      TEXT        NOT NULL
                     CHECK (cache_layer IN ('route', 'score', 'weather', 'tile')),
  segment_id       UUID        REFERENCES route_segments(id) ON DELETE SET NULL,
  route_id         UUID        REFERENCES routes(id) ON DELETE SET NULL,
  ttl_seconds      INTEGER     NOT NULL,
  hit_count        INTEGER     NOT NULL DEFAULT 0,
  last_hit_at      TIMESTAMPTZ,
  invalidated_at   TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_score_cache_layer ON score_cache_metadata(cache_layer, created_at DESC);

DO $$
BEGIN
  EXECUTE format(
    'DROP TRIGGER IF EXISTS trg_set_updated_at ON %I;
     CREATE TRIGGER trg_set_updated_at
     BEFORE UPDATE ON %I
     FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
    'score_cache_metadata', 'score_cache_metadata'
  );
END
$$;
