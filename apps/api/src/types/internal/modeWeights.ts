// =============================================================
// apps/api/src/types/internal/modeWeights.ts
// AegisRoute — Mode weight registry (SDD Table 4.2)
//
// SDD composite cost:
//   cost(r) = Σ_i [ len_i * (α·FRS_i + β·(1-SS_i) + γ·t_i) ] / Σlen_i
//
// α = flood weight  β = shade discomfort weight  γ = time weight
// All weights per mode must sum to 1.0.
// =============================================================

import type { ModeWeights, RoutingMode } from './index.js';

export const MODE_WEIGHTS: Record<RoutingMode, ModeWeights> = {
  fastest: {
    alpha: 0.10,
    beta:  0.10,
    gamma: 0.80,
  },
  'flood-safe': {
    alpha: 0.70,
    beta:  0.10,
    gamma: 0.20,
  },
  shaded: {
    alpha: 0.10,
    beta:  0.70,
    gamma: 0.20,
  },
  balanced: {
    alpha: 0.35,
    beta:  0.35,
    gamma: 0.30,
  },
} as const;

/**
 * Returns weights for a given routing mode.
 * Throws if the mode is unrecognised (should be caught at validation layer).
 */
export function getWeightsForMode(mode: RoutingMode): ModeWeights {
  const weights = MODE_WEIGHTS[mode];
  if (!weights) {
    throw new Error(`Unknown routing mode: ${mode}`);
  }
  return weights;
}
