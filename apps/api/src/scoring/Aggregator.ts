// =============================================================
// apps/api/src/scoring/Aggregator.ts
// AegisRoute — Score aggregation pipeline (Phase 2 Part B)
//
// Implements the SDD composite cost formula:
//   cost(r) = Σ_i [ len_i * (α·FRS_i + β·(1-SS_i) + γ·t_i) ] / Σlen_i
//
// Phase 2B: orchestration structure only.
// Placeholder FRS/SS values are safe stand-ins; real engines plug in Phase 3.
// =============================================================

import { classifyFrsTier } from './FRSClient.js';
import type { ModeWeights, AggregatedMetrics, RouteSegmentInternal, FrsTier } from '../types/internal/index.js';

// -------------------------------------------------------------
// Time normalisation
// -------------------------------------------------------------

/**
 * Normalises segment durations across a route into [0, 1] values.
 * The longest segment receives timeNorm = 1; zero-length route = all zeros.
 */
export function normaliseSegmentTimes(segments: RouteSegmentInternal[]): number[] {
  const maxDur = Math.max(...segments.map((s) => s.durationS), 0);
  if (maxDur === 0) return segments.map(() => 0);
  return segments.map((s) => s.durationS / maxDur);
}

// -------------------------------------------------------------
// Composite cost
// -------------------------------------------------------------

/**
 * Computes the weighted composite cost for a single route.
 *
 * Expects each segment to have a `.score` attached.
 * Segments without scores contribute zero to the weighted sum
 * (graceful degradation during partial scoring failures).
 */
export function computeCompositeCost(
  segments: RouteSegmentInternal[],
  weights:  ModeWeights,
): number {
  const timeNorms = normaliseSegmentTimes(segments);
  let weightedSum = 0;
  let totalLen    = 0;

  for (let i = 0; i < segments.length; i++) {
    const seg      = segments[i]!;
    const timeNorm = timeNorms[i]!;
    const lenM     = seg.lengthM;

    if (!seg.score) continue;

    const frs         = seg.score.frs.value;    // [0, 1]
    const ssDiscomfort = 1 - seg.score.ss.value; // invert: 0=shaded 1=exposed

    const cost =
      weights.alpha * frs +
      weights.beta  * ssDiscomfort +
      weights.gamma * timeNorm;

    weightedSum += lenM * cost;
    totalLen    += lenM;
  }

  return totalLen > 0 ? weightedSum / totalLen : 0;
}

// -------------------------------------------------------------
// Route-level metrics aggregation
// -------------------------------------------------------------

/**
 * Aggregates per-segment scores into route-level metrics.
 * Returns AggregatedMetrics for a fully scored segmented route.
 */
export function aggregateMetrics(
  segments: RouteSegmentInternal[],
  weights:  ModeWeights,
): AggregatedMetrics {
  const scoredSegments = segments.filter((s) => s.score !== undefined);

  if (scoredSegments.length === 0) {
    return {
      avgFrs:               0,
      maxFrs:               0,
      maxFrsTier:           'low',
      avgSs:                0,
      criticalSegmentCount: 0,
      compositeCost:        0,
    };
  }

  const frsValues = scoredSegments.map((s) => s.score!.frs.value);
  const ssValues  = scoredSegments.map((s) => s.score!.ss.value);

  const avgFrs = frsValues.reduce((a, b) => a + b, 0) / frsValues.length;
  const maxFrs = Math.max(...frsValues);
  const avgSs  = ssValues.reduce((a, b) => a + b, 0) / ssValues.length;

  const maxFrsTier: FrsTier = classifyFrsTier(maxFrs);
  const criticalSegmentCount = scoredSegments.filter(
    (s) => s.score!.frs.tier === 'critical',
  ).length;

  const compositeCost = computeCompositeCost(segments, weights);

  return {
    avgFrs,
    maxFrs,
    maxFrsTier,
    avgSs,
    criticalSegmentCount,
    compositeCost,
  };
}
