// =============================================================
// apps/api/src/routes/mappers.ts
// Internal → API response mapping
// =============================================================

import type { RankedRoute, RouteSegmentInternal } from '../types/internal/index.js';
import type { PipelineMetadata } from '../types/internal/environmental.js';

export interface RouteSegmentDTO {
  id: string;
  sequence: number;
  name?: string | null;
  geometry: { type: 'LineString'; coordinates: [number, number][] };
  length_m: number;
  bearing_deg: number;
  elevation?: { start_m: number; end_m: number; delta_m: number } | null;
  /** SDD FRS on 0–100 scale */
  frs: number;
  /** Normalized FRS 0–1 (transition alias) */
  frs_normalized: number;
  frs_tier: string;
  /** SDD SS on 0–100 scale */
  ss: number;
  /** Normalized SS 0–1 */
  ss_normalized: number;
  flood_overlap_pct?: number;
  canopy_pct?: number;
  shadow_pct?: number;
  structure_adjacent_pct?: number;
  structure_adjacent_length_m?: number;
  tags?: string[];
}

export interface RouteSummaryDTO {
  /** SDD FRS on 0–100 scale */
  avgFrs100: number;
  maxFrs100: number;
  /** @deprecated use avgFrs100 — normalized 0–1 retained for transition */
  avgFrs: number;
  /** @deprecated use maxFrs100 — normalized 0–1 retained for transition */
  maxFrs: number;
  maxFrsTier: string;
  avgSs: number;
  criticalSegmentCount: number;
}

export interface PredictiveRiskDTO {
  segmentId: string;
  currentFrs: number;
  predictedFrs1h: number;
  escalationLikely: boolean;
}

export interface RouteResultDTO {
  id: string;
  rank: number;
  recommended: boolean;
  mode: string;
  duration_s: number;
  distance_m: number;
  segments: RouteSegmentDTO[];
  summary: RouteSummaryDTO;
  boundingBox?: { sw: { lat: number; lng: number }; ne: { lat: number; lng: number } };
  computedAt: string;
  expiresAt?: string;
  confidencePct?: number;
  rerouteRecommendations?: string[];
  predictiveRisk?: PredictiveRiskDTO[];
  degraded?: boolean;
}

export interface RoutesResponseMeta {
  requestId: string;
  computedAt: string;
  routeCount: number;
  degraded?: boolean;
  pipeline?: {
    providers: PipelineMetadata['providers'];
    floodDataSource: PipelineMetadata['floodDataSource'];
    scoringUsedStubFallback: boolean;
    predictionMode?: PipelineMetadata['predictionMode'];
    forecastProvider?: string;
    forecastHorizonHours?: number;
    segmentsWithClampedForecast?: number;
  };
}

export interface RoutesResponseBody {
  data: RouteResultDTO[];
  meta: RoutesResponseMeta;
}

/** @deprecated use RoutesResponseMeta */
export interface RoutesResponseMetadata {
  degraded: boolean;
  providers: PipelineMetadata['providers'];
  floodDataSource: PipelineMetadata['floodDataSource'];
  scoringUsedStubFallback: boolean;
}

export function toRouteResultDTO(route: RankedRoute): RouteResultDTO {
  const predictiveRisk: PredictiveRiskDTO[] = route.segments
    .filter((seg) => seg.score)
    .map((seg) => ({
      segmentId: seg.id,
      currentFrs: (seg.score!.frs.frsNow ?? seg.score!.frs.value) * 100,
      predictedFrs1h: seg.score!.frs.value * 100,
      escalationLikely: seg.score!.frs.escalationLikely ?? false,
    }));

  const ssValues100 = route.segments
    .filter((s) => s.score)
    .map((s) => s.score!.ss.value100 ?? s.score!.ss.value * 100);

  const avgSs100 = ssValues100.length
    ? ssValues100.reduce((a, b) => a + b, 0) / ssValues100.length / 100
    : route.metrics.avgSs;

  return {
    id: route.id,
    rank: route.rank,
    recommended: route.recommended,
    mode: route.mode,
    duration_s: route.durationS,
    distance_m: route.distanceM,
    segments: route.segments.map(toSegmentDTO),
    summary: {
      avgFrs100: route.metrics.avgFrs * 100,
      maxFrs100: route.metrics.maxFrs * 100,
      avgFrs: route.metrics.avgFrs,
      maxFrs: route.metrics.maxFrs,
      maxFrsTier: route.metrics.maxFrsTier,
      avgSs: avgSs100,
      criticalSegmentCount: route.metrics.criticalSegmentCount,
    },
    boundingBox: route.boundingBox,
    computedAt: toIsoString(route.computedAt),
    expiresAt: toIsoString(route.expiresAt),
    ...(predictiveRisk.length > 0 ? { predictiveRisk } : {}),
  };
}

export function buildRoutesResponse(
  routes: RouteResultDTO[],
  params: {
    requestId: string;
    computedAt: Date | string;
    degraded: boolean;
    providers: PipelineMetadata['providers'];
    floodDataSource: PipelineMetadata['floodDataSource'];
    scoringUsedStubFallback: boolean;
    predictionMode?: PipelineMetadata['predictionMode'];
    forecastProvider?: string;
    forecastHorizonHours?: number;
    segmentsWithClampedForecast?: number;
  },
): RoutesResponseBody {
  const computedAt = toIsoString(params.computedAt);
  const pipeline: RoutesResponseMeta['pipeline'] = {
    providers: params.providers,
    floodDataSource: params.floodDataSource,
    scoringUsedStubFallback: params.scoringUsedStubFallback,
  };
  if (params.predictionMode !== undefined) pipeline.predictionMode = params.predictionMode;
  if (params.forecastProvider !== undefined) pipeline.forecastProvider = params.forecastProvider;
  if (params.forecastHorizonHours !== undefined) pipeline.forecastHorizonHours = params.forecastHorizonHours;
  if (params.segmentsWithClampedForecast !== undefined) {
    pipeline.segmentsWithClampedForecast = params.segmentsWithClampedForecast;
  }

  return {
    data: routes.map((r) => ({ ...r, degraded: params.degraded })),
    meta: {
      requestId: params.requestId,
      computedAt,
      routeCount: routes.length,
      degraded: params.degraded,
      pipeline,
    },
  };
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toSegmentDTO(seg: RouteSegmentInternal): RouteSegmentDTO {
  const frsNormalized = seg.score?.frs.value ?? 0;
  const ssNorm = seg.score?.ss.value ?? 0;
  const ss100 = seg.score?.ss.value100 ?? ssNorm * 100;
  const dto: RouteSegmentDTO = {
    id: seg.id,
    sequence: seg.sequence,
    name: seg.name ?? null,
    geometry: seg.geometry,
    length_m: seg.lengthM,
    bearing_deg: seg.bearingDeg,
    elevation: seg.elevationStartM != null && seg.elevationEndM != null
      ? {
          start_m: seg.elevationStartM,
          end_m: seg.elevationEndM,
          delta_m: seg.elevationEndM - seg.elevationStartM,
        }
      : null,
    frs: frsNormalized * 100,
    frs_normalized: frsNormalized,
    frs_tier: seg.score?.frs.tier ?? 'low',
    ss: ss100,
    ss_normalized: ssNorm,
  };
  if (seg.score?.frs.floodOverlapPct !== undefined) {
    dto.flood_overlap_pct = seg.score.frs.floodOverlapPct;
  }
  if (seg.score?.ss.canopyPct !== undefined) {
    dto.canopy_pct = seg.score.ss.canopyPct;
  }
  if (seg.score?.ss.shadowPct !== undefined) {
    dto.shadow_pct = seg.score.ss.shadowPct;
  }
  if (seg.score?.ss.structureAdjacentPct !== undefined) {
    dto.structure_adjacent_pct = seg.score.ss.structureAdjacentPct;
  }
  if (seg.score?.ss.structureAdjacentLengthM !== undefined) {
    dto.structure_adjacent_length_m = seg.score.ss.structureAdjacentLengthM;
  }
  if (seg.tags !== undefined) {
    dto.tags = seg.tags;
  }
  return dto;
}
