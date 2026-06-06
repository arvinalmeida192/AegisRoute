-- =============================================================
-- 0004_seed_modes.sql
-- AegisRoute — Routing modes reference seed
-- Depends on: 0002_core_tables.sql
-- Idempotent via INSERT ... ON CONFLICT DO NOTHING
-- =============================================================

INSERT INTO routing_modes (code, label, is_active) VALUES
  ('walking',  'Walking',  true),
  ('cycling',  'Cycling',  true),
  ('driving',  'Driving',  true),
  ('transit',  'Transit',  true)
ON CONFLICT (code) DO NOTHING;
