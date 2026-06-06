// PostGIS flood zone ingestion — SDD §6 flood_zones reference data

import { sql } from 'kysely';
import { z } from 'zod';

import { db } from '../db/client.js';

export const floodZoneImportSchema = z.object({
  name: z.string().min(1).max(200),
  severity: z.enum(['low', 'medium', 'high', 'extreme']),
  sourceName: z.string().min(1).max(100).default('municipal_import'),
  sourceRef: z.string().max(100).optional(),
  geometry: z.object({
    type: z.literal('MultiPolygon'),
    coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()])))),
  }),
});

export type FloodZoneImportInput = z.infer<typeof floodZoneImportSchema>;

export async function importFloodZone(input: FloodZoneImportInput): Promise<{ id: string }> {
  const geojson = JSON.stringify(input.geometry);
  const result = await sql<{ id: string }>`
    INSERT INTO flood_zones (source_name, source_ref, severity, geom, metadata)
    VALUES (
      ${input.sourceName},
      ${input.sourceRef ?? input.name},
      ${input.severity},
      ST_SetSRID(ST_GeomFromGeoJSON(${geojson}), 4326),
      ${JSON.stringify({ name: input.name, importedAt: new Date().toISOString() })}::jsonb
    )
    RETURNING id::text AS id
  `.execute(db);

  const row = result.rows[0];
  if (!row) throw new Error('Failed to insert flood zone');
  return row;
}

export async function listFloodZones(limit = 50): Promise<Array<{ id: string; severity: string; source_name: string }>> {
  return db
    .selectFrom('flood_zones')
    .select(['id', 'severity', 'source_name'])
    .orderBy('created_at', 'desc')
    .limit(limit)
    .execute();
}
