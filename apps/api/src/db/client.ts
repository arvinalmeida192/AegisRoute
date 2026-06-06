// =============================================================
// apps/api/src/db/client.ts
// AegisRoute — Kysely PostgreSQL client
// Dev B responsibility: DB connection only.
// Business queries are implemented by Dev A / route handlers.
// =============================================================

import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

import { dbConfig } from '../config/database.js';

import { DB } from './schema.js';

// Singleton pool — shared across the process
const pool = new Pool({
  connectionString: dbConfig.databaseUrl,
  max:              dbConfig.poolMax,
  idleTimeoutMillis: dbConfig.idleTimeoutMs,
  connectionTimeoutMillis: dbConfig.connectionTimeoutMs,
});

pool.on('error', (err) => {
  console.error('[db] Unexpected pool error:', err);
});

export const db = new Kysely<DB>({
  dialect: new PostgresDialect({ pool }),
  log(event) {
    if (process.env['NODE_ENV'] === 'development' && event.level === 'query') {
      console.warn('[db:query]', event.query.sql);
    }
  },
});

/**
 * Gracefully drain the pool — call during process shutdown.
 */
export async function closeDb(): Promise<void> {
  await db.destroy();
}
