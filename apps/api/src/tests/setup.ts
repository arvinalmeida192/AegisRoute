// Test environment defaults — override via shell env when needed.
process.env['DATABASE_URL'] ??= 'postgresql://aegis_dev:devpassword@localhost:5433/aegisroute_dev';
process.env['REDIS_URL'] ??= 'redis://localhost:6380';
process.env['NODE_ENV'] ??= 'test';
process.env['REDIS_ENABLED'] ??= 'false';
process.env['MOCK_PROVIDERS'] ??= 'true';
process.env['SCORING_ALLOW_STUB_FALLBACK'] ??= 'true';
process.env['ENABLE_EXTENDED_PERSISTENCE'] ??= 'false';
process.env['ENABLE_PHASE5_PLUS'] ??= 'false';
