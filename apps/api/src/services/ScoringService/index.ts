// =============================================================
// apps/api/src/services/ScoringService/index.ts
// Orchestrates FRS + SS with REAL environmental inputs pre-ranking
// =============================================================

import { StubFRSClient, type IFRSClient, type FRSRequest } from '../../scoring/FRSClient.js';
import { StubSSClient,  type ISSClient,  type SSRequest  } from '../../scoring/SSClient.js';
import { aggregateMetrics }                                  from '../../scoring/Aggregator.js';
import { rankRoutes, type RouteToRank }                      from '../../scoring/Ranker.js';
import { getWeightsForMode }                                 from '../../types/internal/modeWeights.js';
import type {
  SegmentedRoute,
  RankedRoute,
  RoutingMode,
  RouteSegmentInternal,
  SegmentScore,
  LatLng,
} from '../../types/internal/index.js';
import type { SegmentEnvironmentalInput } from '../../types/internal/environmental.js';
import type { CacheService } from '../CacheService/index.js';

export interface ScoringServiceConfig {
  frsClient?: IFRSClient;
  ssClient?:  ISSClient;
  ttlSeconds?: number;
  cacheService?: CacheService;
}

export interface ScoreAndRankResult {
  routes: RankedRoute[];
  scoringUsedStubFallback: boolean;
}

export class ScoringService {
  private readonly frs: IFRSClient;
  private readonly ss:  ISSClient;
  private readonly ttl: number;
  private readonly cache?: CacheService;

  constructor(config: ScoringServiceConfig = {}) {
    this.frs = config.frsClient ?? new StubFRSClient();
    this.ss  = config.ssClient  ?? new StubSSClient();
    this.ttl = config.ttlSeconds ?? 300;
    if (config.cacheService !== undefined) {
      this.cache = config.cacheService;
    }
  }

  async scoreAndRank(
    routes:       SegmentedRoute[],
    mode:         RoutingMode,
    envInputs:    Map<string, SegmentEnvironmentalInput>,
    datetime:     Date = new Date(),
  ): Promise<ScoreAndRankResult> {
    const weights = getWeightsForMode(mode);
    const candidates: RouteToRank[] = [];
    let scoringUsedStubFallback = false;

    for (const route of routes) {
      const { segments, stubUsed } = await this.scoreSegments(route.segments, envInputs, datetime);
      if (stubUsed) scoringUsedStubFallback = true;

      const routeWithScores: SegmentedRoute = { ...route, segments };
      const metrics = aggregateMetrics(segments, weights);
      candidates.push({ segmentedRoute: routeWithScores, metrics, mode });
    }

    const ranked = rankRoutes(candidates, new Date(), this.ttl);

    return {
      routes: ranked,
      scoringUsedStubFallback,
    };
  }

  private async scoreSegments(
    segments: RouteSegmentInternal[],
    envInputs: Map<string, SegmentEnvironmentalInput>,
    datetime: Date,
  ): Promise<{ segments: RouteSegmentInternal[]; stubUsed: boolean }> {
    let stubUsed = false;

    const frsRequests: FRSRequest[] = segments.map((seg) => {
      const env = envInputs.get(seg.id);
      const segmentTime = env?.midpointTime ? new Date(env.midpointTime) : datetime;
      const req: FRSRequest = {
        segmentId:   seg.id,
        coordinates: seg.geometry.coordinates as [number, number][],
        centroid:    centroidOf(seg.geometry.coordinates as [number, number][]),
        datetime:    segmentTime,
        floodOverlapPct: env?.floodOverlapPct ?? 0,
        elevationDeltaM: env?.elevationDeltaM ?? 0,
        lengthM: env?.lengthM ?? seg.lengthM,
        antecedentSaturation: env?.antecedentSaturation ?? 0,
        precipitationProbabilityPct: env?.precipitationProbabilityPct ?? 0,
      };
      if (env) {
        req.rainfallContext = {
          forecastMmHr: env.rainfallMmHr,
          nowMmHr: env.rainfallNowMmHr,
          accumulatedMm: 0,
        };
      }
      return req;
    });

    const ssRequests: SSRequest[] = segments.map((seg) => {
      const env = envInputs.get(seg.id);
      const segmentTime = env?.midpointTime ? new Date(env.midpointTime) : datetime;
      return {
        segmentId:   seg.id,
        coordinates: seg.geometry.coordinates as [number, number][],
        centroid:    centroidOf(seg.geometry.coordinates as [number, number][]),
        datetime:    segmentTime,
        canopyPct: env?.canopyPct ?? 0,
        buildingShadowPct: env?.buildingShadowPct ?? 0,
        structureDensity: env?.structureDensity ?? 0,
        structureAdjacentPct: env?.structureAdjacentPct ?? 0,
        buildingCount: env?.buildingCount ?? 0,
        sunAltitudeDeg: env?.sunAltitudeDeg ?? 45,
      };
    });

    const [frsResponses, ssResponses] = await Promise.all([
      this.frs.scoreBatch(frsRequests),
      this.ss.scoreBatch(ssRequests),
    ]);

    const frsMap = new Map(frsResponses.map((r) => [r.segmentId, r]));
    const ssMap  = new Map(ssResponses.map((r) => [r.segmentId, r]));

    const scored = segments.map((seg): RouteSegmentInternal => {
      const frsRes = frsMap.get(seg.id);
      const ssRes  = ssMap.get(seg.id);

      if (frsRes?.degraded || ssRes?.degraded) stubUsed = true;
      if (!frsRes || !ssRes) return seg;

      const env = envInputs.get(seg.id);
      const frs: import('../../types/internal/index.js').FrsScore = {
        value: frsRes.score.value,
        tier: frsRes.score.tier,
        computedAt: frsRes.score.computedAt,
      };
      if (frsRes.score.frsNow !== undefined) frs.frsNow = frsRes.score.frsNow;
      if (frsRes.score.escalationLikely !== undefined) frs.escalationLikely = frsRes.score.escalationLikely;
      if (env?.rainfallMmHr !== undefined) frs.rainfallMmHr = env.rainfallMmHr;
      if (env?.floodOverlapPct !== undefined) frs.floodOverlapPct = env.floodOverlapPct;

      const ssScore = { ...ssRes.score };
      if (ssScore.value100 === undefined) {
        ssScore.value100 = ssScore.value * 100;
      }
      if (env?.structureAdjacentPct !== undefined) {
        ssScore.structureAdjacentPct = env.structureAdjacentPct;
      }
      if (env?.structureAdjacentLengthM !== undefined) {
        ssScore.structureAdjacentLengthM = env.structureAdjacentLengthM;
      }

      const score: SegmentScore = {
        segmentId: seg.id,
        frs,
        ss: ssScore,
        timeNorm: 0,
      };

      return { ...seg, score };
    });

    if (this.cache) {
      await Promise.all(
        scored
          .filter((seg) => seg.score)
          .map((seg) =>
            this.cache!.setScore(seg.id, datetime, {
              frs: {
                value: seg.score!.frs.value,
                tier: seg.score!.frs.tier,
                rainfallMmHr: seg.score!.frs.rainfallMmHr ?? null,
                floodOverlapPct: seg.score!.frs.floodOverlapPct ?? null,
              },
              ss: {
                value: seg.score!.ss.value,
                canopyPct: seg.score!.ss.canopyPct,
                shadowPct: seg.score!.ss.shadowPct,
              },
              scoredAt: seg.score!.frs.computedAt.toISOString(),
            }),
          ),
      );
    }

    return { segments: scored, stubUsed };
  }
}

function centroidOf(coords: [number, number][]): LatLng {
  const sumLng = coords.reduce((s, c) => s + c[0], 0);
  const sumLat = coords.reduce((s, c) => s + c[1], 0);
  return { lng: sumLng / coords.length, lat: sumLat / coords.length };
}
