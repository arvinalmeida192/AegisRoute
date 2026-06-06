// =============================================================
// apps/api/src/tests/services/ranking.test.ts
// AegisRoute — Phase 2B ranking + aggregation + mode-weight tests
// =============================================================

import { describe, it, expect } from 'vitest';
import { computeCompositeCost, aggregateMetrics, normaliseSegmentTimes } from '../../scoring/Aggregator.js';
import { rankRoutes } from '../../scoring/Ranker.js';
import { getWeightsForMode, MODE_WEIGHTS } from '../../types/internal/modeWeights.js';
import { classifyFrsTier } from '../../scoring/FRSClient.js';
import type {
  RouteSegmentInternal,
  SegmentedRoute,
  AggregatedMetrics,
  ModeWeights,
} from '../../types/internal/index.js';

// ---- Fixtures -----------------------------------------------

function makeSegment(
  id: string,
  seq: number,
  lengthM: number,
  durationS: number,
  frsValue: number,
  ssValue: number,
): RouteSegmentInternal {
  const now = new Date();
  return {
    id,
    sequence: seq,
    geometry: { type: 'LineString', coordinates: [[72.877, 19.076], [72.878, 19.077]] },
    lengthM,
    bearingDeg: 45,
    durationS,
    score: {
      segmentId: id,
      frs: { value: frsValue, tier: classifyFrsTier(frsValue), computedAt: now },
      ss:  { value: ssValue, canopyPct: ssValue * 100, shadowPct: ssValue * 100, computedAt: now },
      timeNorm: 0,
    },
  };
}

function makeRoute(id: string, requestId: string, segments: RouteSegmentInternal[]): SegmentedRoute {
  return {
    id,
    requestId,
    provider: 'stub',
    geometry: { type: 'LineString', coordinates: [[72.877, 19.076], [72.9, 19.1]] },
    durationS: segments.reduce((s, seg) => s + seg.durationS, 0),
    distanceM: segments.reduce((s, seg) => s + seg.lengthM, 0),
    segments,
    boundingBox: { sw: { lat: 19.076, lng: 72.877 }, ne: { lat: 19.1, lng: 72.9 } },
  };
}

const BALANCED_WEIGHTS = getWeightsForMode('balanced');

// ---- MODE_WEIGHTS -------------------------------------------

describe('MODE_WEIGHTS', () => {
  it('all modes have weights summing to 1', () => {
    for (const [mode, w] of Object.entries(MODE_WEIGHTS)) {
      const sum = w.alpha + w.beta + w.gamma;
      expect(sum).toBeCloseTo(1.0, 10);
    }
  });

  it('fastest has gamma=0.80', () => {
    expect(MODE_WEIGHTS.fastest.gamma).toBe(0.80);
  });

  it('flood-safe has alpha=0.70', () => {
    expect(MODE_WEIGHTS['flood-safe'].alpha).toBe(0.70);
  });

  it('shaded has beta=0.70', () => {
    expect(MODE_WEIGHTS.shaded.beta).toBe(0.70);
  });

  it('balanced has alpha=beta=0.35', () => {
    expect(MODE_WEIGHTS.balanced.alpha).toBe(0.35);
    expect(MODE_WEIGHTS.balanced.beta).toBe(0.35);
  });
});

// ---- classifyFrsTier ----------------------------------------

describe('classifyFrsTier', () => {
  it('0.1 → low', ()       => expect(classifyFrsTier(0.10)).toBe('low'));
  it('0.30 → low (boundary)', () => expect(classifyFrsTier(0.30)).toBe('low'));
  it('0.31 → moderate', () => expect(classifyFrsTier(0.31)).toBe('moderate'));
  it('0.60 → moderate (boundary)', () => expect(classifyFrsTier(0.60)).toBe('moderate'));
  it('0.61 → high', ()    => expect(classifyFrsTier(0.61)).toBe('high'));
  it('0.80 → high (boundary)', () => expect(classifyFrsTier(0.80)).toBe('high'));
  it('0.9 → critical', () => expect(classifyFrsTier(0.90)).toBe('critical'));
});

// ---- normaliseSegmentTimes ----------------------------------

describe('normaliseSegmentTimes', () => {
  it('longest segment gets 1.0', () => {
    const segs = [
      makeSegment('a', 0, 100, 60, 0.1, 0.5),
      makeSegment('b', 1, 100, 120, 0.1, 0.5),
    ];
    const norms = normaliseSegmentTimes(segs);
    expect(Math.max(...norms)).toBe(1.0);
  });

  it('all zeros when all durations are 0', () => {
    const segs = [
      makeSegment('a', 0, 100, 0, 0.1, 0.5),
      makeSegment('b', 1, 100, 0, 0.1, 0.5),
    ];
    expect(normaliseSegmentTimes(segs)).toEqual([0, 0]);
  });
});

// ---- computeCompositeCost -----------------------------------

describe('computeCompositeCost', () => {
  it('returns 0 for empty segments', () => {
    expect(computeCompositeCost([], BALANCED_WEIGHTS)).toBe(0);
  });

  it('low FRS + full shade + fast → low cost for balanced', () => {
    const segs = [
      makeSegment('a', 0, 100, 30, 0.05, 0.9),
    ];
    const cost = computeCompositeCost(segs, BALANCED_WEIGHTS);
    expect(cost).toBeGreaterThan(0);
    expect(cost).toBeLessThan(0.5);
  });

  it('high FRS increases cost for flood-safe mode', () => {
    const safeWeights  = getWeightsForMode('flood-safe');
    const lowFrsSeg    = [makeSegment('a', 0, 100, 60, 0.05, 0.5)];
    const highFrsSeg   = [makeSegment('b', 0, 100, 60, 0.95, 0.5)];
    expect(computeCompositeCost(highFrsSeg, safeWeights))
      .toBeGreaterThan(computeCompositeCost(lowFrsSeg, safeWeights));
  });

  it('gracefully handles segments without score', () => {
    const seg: RouteSegmentInternal = {
      id: 'x', sequence: 0,
      geometry: { type: 'LineString', coordinates: [[0, 0], [0.001, 0]] },
      lengthM: 100, bearingDeg: 0, durationS: 30,
      // no score
    };
    expect(() => computeCompositeCost([seg], BALANCED_WEIGHTS)).not.toThrow();
  });
});

// ---- aggregateMetrics ---------------------------------------

describe('aggregateMetrics', () => {
  it('returns zero metrics for unscored segments', () => {
    const seg: RouteSegmentInternal = {
      id: 'x', sequence: 0,
      geometry: { type: 'LineString', coordinates: [[0, 0], [0.001, 0]] },
      lengthM: 100, bearingDeg: 0, durationS: 30,
    };
    const m = aggregateMetrics([seg], BALANCED_WEIGHTS);
    expect(m.avgFrs).toBe(0);
    expect(m.compositeCost).toBe(0);
  });

  it('criticalSegmentCount counts critical FRS segments', () => {
    const segs = [
      makeSegment('a', 0, 100, 60, 0.95, 0.5), // critical
      makeSegment('b', 1, 100, 60, 0.10, 0.5), // low
    ];
    const m = aggregateMetrics(segs, BALANCED_WEIGHTS);
    expect(m.criticalSegmentCount).toBe(1);
  });

  it('maxFrsTier matches maxFrs', () => {
    const segs = [
      makeSegment('a', 0, 100, 60, 0.80, 0.5),
      makeSegment('b', 1, 100, 60, 0.10, 0.5),
    ];
    const m = aggregateMetrics(segs, BALANCED_WEIGHTS);
    expect(m.maxFrsTier).toBe(classifyFrsTier(m.maxFrs));
  });
});

// ---- rankRoutes ---------------------------------------------

describe('rankRoutes', () => {
  it('rank=1 is recommended', () => {
    const segments = [makeSegment('a', 0, 100, 60, 0.1, 0.5)];
    const r1 = makeRoute('r1', 'req1', segments);
    const r2 = makeRoute('r2', 'req1', segments);
    const m: AggregatedMetrics = { avgFrs: 0.1, maxFrs: 0.1, maxFrsTier: 'low', avgSs: 0.5, criticalSegmentCount: 0, compositeCost: 0.2 };
    const m2: AggregatedMetrics = { ...m, compositeCost: 0.4 };

    const ranked = rankRoutes([
      { segmentedRoute: r1, metrics: m,  mode: 'balanced' },
      { segmentedRoute: r2, metrics: m2, mode: 'balanced' },
    ]);
    expect(ranked[0]!.recommended).toBe(true);
    expect(ranked[0]!.rank).toBe(1);
    expect(ranked[1]!.recommended).toBe(false);
    expect(ranked[1]!.rank).toBe(2);
  });

  it('lower compositeCost ranks higher', () => {
    const segments = [makeSegment('a', 0, 100, 60, 0.1, 0.5)];
    const r1 = makeRoute('r1', 'req1', segments);
    const r2 = makeRoute('r2', 'req1', segments);
    const mLow:  AggregatedMetrics = { avgFrs: 0.1, maxFrs: 0.1, maxFrsTier: 'low', avgSs: 0.5, criticalSegmentCount: 0, compositeCost: 0.1 };
    const mHigh: AggregatedMetrics = { ...mLow, compositeCost: 0.9 };

    const ranked = rankRoutes([
      { segmentedRoute: r2, metrics: mHigh, mode: 'fastest' },
      { segmentedRoute: r1, metrics: mLow,  mode: 'fastest' },
    ]);
    expect(ranked[0]!.id).toBe('r1');
  });

  it('sets expiresAt based on ttlSeconds', () => {
    const segments = [makeSegment('a', 0, 100, 60, 0.1, 0.5)];
    const r = makeRoute('r1', 'req1', segments);
    const m: AggregatedMetrics = { avgFrs: 0.1, maxFrs: 0.1, maxFrsTier: 'low', avgSs: 0.5, criticalSegmentCount: 0, compositeCost: 0.2 };
    const now = new Date();
    const ranked = rankRoutes([{ segmentedRoute: r, metrics: m, mode: 'balanced' }], now, 60);
    const diffMs = ranked[0]!.expiresAt.getTime() - now.getTime();
    expect(diffMs).toBeCloseTo(60_000, -2);
  });

  it('returns empty for no candidates', () => {
    expect(rankRoutes([])).toEqual([]);
  });

  it('flood-safe still ranks critical-FRS routes when no safer alternative exists', () => {
    const lowSeg = makeSegment('a', 0, 100, 60, 0.1, 0.5);
    const critSeg = makeSegment('b', 0, 100, 60, 0.95, 0.5);
    const safeRoute = makeRoute('safe', 'req1', [lowSeg]);
    const riskyRoute = makeRoute('risk', 'req1', [critSeg]);
    const mSafe: AggregatedMetrics = { avgFrs: 0.1, maxFrs: 0.1, maxFrsTier: 'low', avgSs: 0.5, criticalSegmentCount: 0, compositeCost: 0.2 };
    const mRisk: AggregatedMetrics = { avgFrs: 0.95, maxFrs: 0.95, maxFrsTier: 'critical', avgSs: 0.5, criticalSegmentCount: 1, compositeCost: 0.9 };

    const ranked = rankRoutes([
      { segmentedRoute: riskyRoute, metrics: mRisk, mode: 'flood-safe' },
      { segmentedRoute: safeRoute, metrics: mSafe, mode: 'flood-safe' },
    ]);
    expect(ranked).toHaveLength(2);
    expect(ranked[0]!.id).toBe('safe');
    expect(ranked[0]!.recommended).toBe(true);
  });
});
