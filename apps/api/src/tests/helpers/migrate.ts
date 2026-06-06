import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(__dirname, '../../../../../database/migrations');

/** Ensures SDD core schema including preference_mode (0012). */
export async function ensureSddCoreSchema(): Promise<boolean> {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) return false;

  const pool = new pg.Pool({ connectionString, max: 1 });

  try {
    const col = await pool.query<{ exists: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'route_requests'
          AND column_name = 'preference_mode'
      ) AS exists
    `);
    if (col.rows[0]?.exists !== true) {
      const sql = readFileSync(join(MIGRATIONS_DIR, '0012_route_preference_mode.sql'), 'utf8');
      await pool.query(sql);
    }

    if (!(await tableExists(pool, 'score_cache_metadata'))) {
      const cacheSql = readFileSync(join(MIGRATIONS_DIR, '0006_sdd_cache_metadata.sql'), 'utf8');
      await pool.query(cacheSql);
    }

    return true;
  } catch (err) {
    console.warn('[sdd-integration] Core migration failed:', String(err));
    return false;
  } finally {
    await pool.end();
  }
}

async function tableExists(pool: pg.Pool, table: string): Promise<boolean> {
  const result = await pool.query<{ exists: boolean }>(`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = $1
    ) AS exists
  `, [table]);
  return result.rows[0]?.exists === true;
}
