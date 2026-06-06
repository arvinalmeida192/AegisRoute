import pg from 'pg';

export async function canConnectToDatabase(url?: string): Promise<boolean> {
  const connectionString = url ?? process.env['DATABASE_URL'];
  if (!connectionString) return false;

  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 3000,
    max: 1,
  });

  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await pool.end();
  }
}
