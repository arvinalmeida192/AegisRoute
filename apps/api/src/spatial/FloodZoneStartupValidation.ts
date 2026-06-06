// Production flood GIS readiness check — SDD §6

import { sql } from 'kysely';

import { isProduction, isTest } from '../config/env.js';
import { db } from '../db/client.js';
import { logger } from '../observability/logger.js';

export interface FloodDataStatus {
  total: number;
  demoOnly: boolean;
  sampleOnly: boolean;
  hasProductionData: boolean;
}

export async function getFloodDataStatus(): Promise<FloodDataStatus> {
  const result = await sql<{
    total: number;
    demo_only: boolean;
    sample_only: boolean;
    production_count: number;
  }>`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE source_name = 'dev_fixture') = COUNT(*) AS demo_only,
      COUNT(*) FILTER (WHERE source_name IN ('municipal_mumbai', 'municipal_import')) = COUNT(*)
        AND COUNT(*) FILTER (WHERE source_name = 'dev_fixture') = 0 AS sample_only,
      COUNT(*) FILTER (
        WHERE source_name NOT IN ('dev_fixture', 'municipal_mumbai', 'municipal_import')
      )::int AS production_count
    FROM flood_zones
  `.execute(db);

  const row = result.rows[0];
  return {
    total: row?.total ?? 0,
    demoOnly: row?.demo_only ?? false,
    sampleOnly: row?.sample_only ?? false,
    hasProductionData: (row?.production_count ?? 0) > 0,
  };
}

export async function validateFloodDataAtStartup(): Promise<void> {
  if (isTest()) return;
  if (!isProduction()) return;
  if (process.env['FLOOD_ALLOW_DEMO_FIXTURE'] === 'true') {
    logger.warn('flood_data', { warning: 'FLOOD_ALLOW_DEMO_FIXTURE=true — skipping production flood GIS check' });
    return;
  }

  const status = await getFloodDataStatus();

  if (status.total === 0) {
    throw new Error(
      'Production startup blocked: flood_zones table is empty. Run scripts/db/import-flood-zones.sh',
    );
  }

  if (status.demoOnly) {
    throw new Error(
      'Production startup blocked: flood_zones contains only dev_fixture data. Import real or Mumbai sample GIS.',
    );
  }

  if (status.sampleOnly && !status.hasProductionData) {
    logger.warn('flood_data', {
      warning: 'Only sample municipal_mumbai flood zones loaded — replace with authoritative GIS before go-live',
      total: status.total,
    });
  }
}
