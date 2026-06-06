import { db } from '../client.js';
import type { FrsTier } from '../../types/internal/index.js';
import { frsTierToDbTier } from '../../utils/tierMapper.js';

export interface FloodScoreInput {
  segmentId: string;
  rainfallMmHr: number;
  floodOverlapPct: number;
  frsValue: number;
  tier: FrsTier;
  weatherSnapshot?: Record<string, unknown>;
}

export interface ShadeScoreInput {
  segmentId: string;
  canopyPct: number;
  shadowPct: number;
  ssValue: number;
}

export class ScoreRepository {
  async insertFloodScore(input: FloodScoreInput): Promise<void> {
    await db.insertInto('flood_scores').values({
      segment_id: input.segmentId,
      rainfall_mm_hr: input.rainfallMmHr,
      flood_overlap_pct: input.floodOverlapPct,
      frs_value: input.frsValue,
      tier: frsTierToDbTier(input.tier),
      weather_snapshot: JSON.stringify(input.weatherSnapshot ?? {}),
    }).execute();
  }

  async insertShadeScore(input: ShadeScoreInput): Promise<void> {
    await db.insertInto('shade_scores').values({
      segment_id: input.segmentId,
      canopy_pct: input.canopyPct,
      shadow_pct: input.shadowPct,
      ss_value: input.ssValue,
    }).execute();
  }

  async getLatestFloodScore(segmentId: string) {
    return db
      .selectFrom('flood_scores')
      .selectAll()
      .where('segment_id', '=', segmentId)
      .orderBy('scored_at', 'desc')
      .executeTakeFirst();
  }

  async getLatestShadeScore(segmentId: string) {
    return db
      .selectFrom('shade_scores')
      .selectAll()
      .where('segment_id', '=', segmentId)
      .orderBy('scored_at', 'desc')
      .executeTakeFirst();
  }
}
