import type { FrsTier } from '../types/internal/index.js';

export type DbFloodTier = 'safe' | 'caution' | 'danger' | 'critical';

const FRS_TO_DB: Record<FrsTier, DbFloodTier> = {
  low: 'safe',
  moderate: 'caution',
  high: 'danger',
  critical: 'critical',
};

export function frsTierToDbTier(tier: FrsTier): DbFloodTier {
  return FRS_TO_DB[tier];
}

const DB_TO_API: Record<string, FrsTier> = {
  safe: 'low',
  caution: 'moderate',
  danger: 'high',
  critical: 'critical',
  low: 'low',
  moderate: 'moderate',
  high: 'high',
};

/** Map DB flood_scores.tier to SDD API frs_tier. */
export function dbTierToApiTier(tier?: string | null): FrsTier {
  return DB_TO_API[tier ?? ''] ?? 'low';
}

/** Alias for dbTierToApiTier — API and internal FrsTier use the same scale. */
export function dbTierToFrsTier(tier?: string | null): FrsTier {
  return dbTierToApiTier(tier);
}
