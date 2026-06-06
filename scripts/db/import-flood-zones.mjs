#!/usr/bin/env node
/**
 * Bulk import flood zones from GeoJSON FeatureCollection into PostGIS.
 * Usage: DATABASE_URL=... ./scripts/db/import-flood-zones.sh [--replace]
 */
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve(__dirname, '../../apps/api/package.json'));
const pg = require('pg');

const { Client } = pg;

const MUMBAI_BBOX = { minLat: 18.8, maxLat: 19.3, minLng: 72.7, maxLng: 73.0 };

function parseArgs(argv) {
  const replace = argv.includes('--replace');
  const fileArg = argv.find((a) => !a.startsWith('--') && a.endsWith('.geojson'));
  const repoRoot = resolve(__dirname, '../..');
  const file = fileArg ?? resolve(repoRoot, 'database/fixtures/mumbai-flood-zones.sample.geojson');
  return { file: resolve(file), replace };
}

const VALID_SEVERITIES = new Set(['low', 'medium', 'high', 'extreme']);

function validateFeature(feature, index) {
  const errors = [];
  const props = feature.properties ?? {};
  if (!props.source_name) errors.push(`feature[${index}]: missing source_name`);
  if (props.severity && !VALID_SEVERITIES.has(props.severity)) {
    errors.push(`feature[${index}]: invalid severity ${props.severity}`);
  }
  const geometry = feature.geometry;
  if (!geometry || !['Polygon', 'MultiPolygon'].includes(geometry.type)) {
    errors.push(`feature[${index}]: invalid geometry`);
  }
  return errors;
}

async function invalidateRouteCache(redisUrl) {
  if (!redisUrl) return;
  try {
    const Redis = require('ioredis');
    const client = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
    await client.connect();
    let cursor = '0';
    let deleted = 0;
    do {
      const [next, keys] = await client.scan(cursor, 'MATCH', '*route:*', 'COUNT', 100);
      cursor = next;
      if (keys.length) deleted += await client.del(...keys);
    } while (cursor !== '0');
    await client.quit();
    console.log(`[import] Invalidated ${deleted} route cache keys`);
  } catch (err) {
    console.warn('[import] Route cache invalidation skipped:', err.message);
  }
}

function centroidInMumbai(geometry) {
  const coords = geometry.type === 'MultiPolygon'
    ? geometry.coordinates[0]?.[0] ?? []
    : geometry.coordinates[0] ?? [];
  if (coords.length === 0) return true;
  const lngs = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  const lat = lats.reduce((a, b) => a + b, 0) / lats.length;
  const lng = lngs.reduce((a, b) => a + b, 0) / lngs.length;
  return (
    lat >= MUMBAI_BBOX.minLat &&
    lat <= MUMBAI_BBOX.maxLat &&
    lng >= MUMBAI_BBOX.minLng &&
    lng <= MUMBAI_BBOX.maxLng
  );
}

async function main() {
  const databaseUrl = process.env['DATABASE_URL'];
  if (!databaseUrl) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }

  const { file, replace } = parseArgs(process.argv.slice(2));
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const features = raw.type === 'FeatureCollection' ? raw.features : [raw];

  const validationErrors = features.flatMap((f, i) => validateFeature(f, i));
  if (validationErrors.length > 0) {
    console.error('[import] Validation failed:\n', validationErrors.join('\n'));
    process.exit(1);
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query('BEGIN');

    if (replace) {
      const sourceNames = [...new Set(
        features.map((f) => f.properties?.source_name ?? 'municipal_import'),
      )];
      for (const src of sourceNames) {
        await client.query('DELETE FROM flood_zones WHERE source_name = $1', [src]);
      }
      console.log(`[import] Cleared existing zones for sources: ${sourceNames.join(', ')}`);
    }

    let imported = 0;
    let skipped = 0;

    for (const feature of features) {
      const props = feature.properties ?? {};
      const geometry = feature.geometry;
      if (!geometry || (geometry.type !== 'MultiPolygon' && geometry.type !== 'Polygon')) {
        skipped++;
        continue;
      }

      const multiGeom =
        geometry.type === 'Polygon'
          ? { type: 'MultiPolygon', coordinates: [geometry.coordinates] }
          : geometry;

      if (!centroidInMumbai(multiGeom)) {
        console.warn(`[import] Skipping zone outside Mumbai bbox: ${props.name ?? props.source_ref}`);
        skipped++;
        continue;
      }

      const severity = props.severity ?? 'medium';
      const sourceName = props.source_name ?? 'municipal_import';
      const sourceRef = props.source_ref ?? props.name ?? `import-${imported}`;
      const name = props.name ?? sourceRef;

      await client.query('DELETE FROM flood_zones WHERE source_ref = $1 AND source_name = $2', [
        sourceRef,
        sourceName,
      ]);

      await client.query(
        `INSERT INTO flood_zones (source_name, source_ref, severity, geom, metadata)
         VALUES ($1, $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), $5::jsonb)`,
        [
          sourceName,
          sourceRef,
          severity,
          JSON.stringify(multiGeom),
          JSON.stringify({ name, importedAt: new Date().toISOString(), region: 'mumbai' }),
        ],
      );
      imported++;
    }

    await client.query('COMMIT');

    const report = await client.query(`
      SELECT source_name, severity, COUNT(*)::int AS count
      FROM flood_zones GROUP BY source_name, severity ORDER BY source_name, severity
    `);
    console.log('[import] Post-import report:');
    for (const row of report.rows) {
      console.log(`  ${row.source_name} / ${row.severity}: ${row.count}`);
    }
    console.log(`[import] Done — imported ${imported}, skipped ${skipped} from ${file}`);

    await invalidateRouteCache(process.env['REDIS_URL']);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[import] Failed:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
