// =============================================================
// apps/api/src/scoring/Ranker.ts
// AegisRoute — Route ranking (Phase 2 Part B)
//
// Ranks routes by compositeCost (ascending).
// The lowest-cost route is rank=1 and flagged recommended=true.
// =============================================================

import type { RankedRoute, AggregatedMetrics, RoutingMode, SegmentedRoute, BoundingBox } from '../types/internal/index.js';

// -------------------------------------------------------------
// Ranking contract
// -------------------------------------------------------------

export interface RouteToRank {
  segmentedRoute: SegmentedRoute;
  metrics: AggregatedMetrics;
  mode: RoutingMode;
}

// -------------------------------------------------------------
// Ranker
// -------------------------------------------------------------

/**
 * Produces a deterministically ordered list of RankedRoutes.
 * Tie-breaking: lower distanceM wins; then providerRouteId lexicographic.
 * All candidates are ranked — preference modes affect composite cost, not inclusion.
 */
export function rankRoutes(
  candidates: RouteToRank[],
  now = new Date(),
  ttlSeconds = 300,
): RankedRoute[] {
  const sorted = [...candidates].sort((a, b) => {
    const costDiff = a.metrics.compositeCost - b.metrics.compositeCost;
    if (costDiff !== 0) return costDiff;
    const distDiff = a.segmentedRoute.distanceM - b.segmentedRoute.distanceM;
    if (distDiff !== 0) return distDiff;
    return a.segmentedRoute.id.localeCompare(b.segmentedRoute.id);
  });

  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

  return sorted.map((c, idx): RankedRoute => ({
    id:          c.segmentedRoute.id,
    requestId:   c.segmentedRoute.requestId,
    mode:        c.mode,
    provider:    c.segmentedRoute.provider,
    geometry:    c.segmentedRoute.geometry,
    durationS:   c.segmentedRoute.durationS,
    distanceM:   c.segmentedRoute.distanceM,
    segments:    c.segmentedRoute.segments,
    metrics:     c.metrics,
    rank:        idx + 1,
    recommended: idx === 0,
    computedAt:  now,
    expiresAt,
    boundingBox: c.segmentedRoute.boundingBox,
  }));
}
