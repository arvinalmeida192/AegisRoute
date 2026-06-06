// =============================================================
// Predictive FRS/SS tuning constants (temporal_v1)
// =============================================================

export interface PredictionConfig {
  saturationCapacityMm: number;
  saturationLookbackH: number;
  floodSaturationBoost: number;
  nowcastTauS: number;
  forecastHorizonH: number;
  structureBufferM: number;
  /** Wider buffer for "structures along sides of path" shade (default 40 m) */
  structureCorridorBufferM: number;
  frsEscalationThreshold: number;
  forecastCacheTtlS: number;
}

export function loadPredictionConfig(): PredictionConfig {
  return {
    saturationCapacityMm: Number(process.env['SATURATION_CAPACITY_MM'] ?? 30),
    saturationLookbackH: Number(process.env['SATURATION_LOOKBACK_H'] ?? 6),
    floodSaturationBoost: Number(process.env['FLOOD_SATURATION_BOOST'] ?? 0.5),
    nowcastTauS: Number(process.env['NOWCAST_TAU_S'] ?? 900),
    forecastHorizonH: Number(process.env['FORECAST_HORIZON_H'] ?? 48),
    structureBufferM: Number(process.env['STRUCTURE_BUFFER_M'] ?? 25),
    structureCorridorBufferM: Number(process.env['STRUCTURE_CORRIDOR_BUFFER_M'] ?? 40),
    frsEscalationThreshold: Number(process.env['FRS_ESCALATION_THRESHOLD'] ?? 15),
    forecastCacheTtlS: Number(process.env['FORECAST_CACHE_TTL_S'] ?? 900),
  };
}
