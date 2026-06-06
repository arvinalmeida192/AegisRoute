// =============================================================
// apps/api/src/pipeline/RoutePipeline.ts
// Full pipeline: routes → environmental enrichment → score → rank
// =============================================================

import crypto from 'crypto';
import { RouteService, type RouteServiceConfig }   from '../services/RouteService/index.js';
import { ScoringService, type ScoringServiceConfig } from '../services/ScoringService/index.js';
import { EnvironmentalEnrichmentService } from '../environmental/EnvironmentalEnrichment.js';
import { assertValidLatLng, AegisError }            from '../types/internal/index.js';
import type {
  InternalRouteRequest,
  PipelineResult,
  RoutingMode,
  LatLng,
} from '../types/internal/index.js';
import type { TransportProfile } from '../types/internal/environmental.js';

const VALID_MODES = new Set<RoutingMode>(['fastest', 'flood-safe', 'shaded', 'balanced']);
const VALID_TRANSPORT = new Set<TransportProfile>(['walking', 'cycling', 'driving', 'transit']);

export interface RoutePipelineConfig {
  routeService?:      RouteServiceConfig;
  scoringService?:    ScoringServiceConfig;
  enrichmentService?: EnvironmentalEnrichmentService;
}

export class RoutePipeline {
  private readonly routeService:   RouteService;
  private readonly scoringService: ScoringService;
  private readonly enrichment:     EnvironmentalEnrichmentService;

  constructor(config: RoutePipelineConfig = {}) {
    this.routeService   = new RouteService(config.routeService);
    this.scoringService = new ScoringService(config.scoringService);
    this.enrichment     = config.enrichmentService ?? new EnvironmentalEnrichmentService();
  }

  async execute(params: {
    origin:           LatLng;
    destination:      LatLng;
    mode:             string;
    transportProfile?: string;
    datetime?:        Date;
    options?:         { maxRoutes?: number; avoidHighways?: boolean };
  }): Promise<PipelineResult> {
    const request = this.buildRequest(params);

    const segmentedRoutes = await this.routeService.prepareRoutes(request);

    const usedStubRouting = segmentedRoutes.some((r) => r.provider === 'stub');

    const enrichment = await this.enrichment.enrichRoutes(
      segmentedRoutes,
      request.datetime,
      request.origin,
    );

    const { routes: rankedRoutes, scoringUsedStubFallback } = await this.scoringService.scoreAndRank(
      segmentedRoutes,
      request.mode,
      enrichment.inputs,
      request.datetime,
    );

    const providers = [...enrichment.metadata.providers];
    if (usedStubRouting) {
      providers.push({
        name: 'routing',
        status: 'degraded',
        error: 'OSRM/routing provider unavailable — stub geometry used',
      });
    }

    const degraded =
      enrichment.metadata.degraded ||
      usedStubRouting ||
      scoringUsedStubFallback ||
      enrichment.metadata.floodDataSource === 'demo_fixture';

    const metadata: PipelineResult['metadata'] = {
      degraded,
      providers,
      floodDataSource: enrichment.metadata.floodDataSource,
      scoringUsedStubFallback,
    };
    if (enrichment.metadata.predictionMode !== undefined) {
      metadata.predictionMode = enrichment.metadata.predictionMode;
    }
    if (enrichment.metadata.forecastProvider !== undefined) {
      metadata.forecastProvider = enrichment.metadata.forecastProvider;
    }
    if (enrichment.metadata.forecastHorizonHours !== undefined) {
      metadata.forecastHorizonHours = enrichment.metadata.forecastHorizonHours;
    }
    if (enrichment.metadata.segmentsWithClampedForecast !== undefined) {
      metadata.segmentsWithClampedForecast = enrichment.metadata.segmentsWithClampedForecast;
    }

    return {
      requestId:        request.requestId,
      routes:           rankedRoutes,
      computedAt:       new Date(),
      preferenceMode:   request.mode,
      transportProfile: request.transportProfile,
      metadata,
    };
  }

  private buildRequest(params: {
    origin:           LatLng;
    destination:      LatLng;
    mode:             string;
    transportProfile?: string;
    datetime?:        Date;
    options?:         { maxRoutes?: number; avoidHighways?: boolean };
  }): InternalRouteRequest {
    assertValidLatLng(params.origin,      'origin');
    assertValidLatLng(params.destination, 'destination');

    if (!VALID_MODES.has(params.mode as RoutingMode)) {
      throw new AegisError(
        'invalid-mode',
        `Unsupported routing mode: "${params.mode}". Valid: ${[...VALID_MODES].join(', ')}`,
        422,
        'mode',
      );
    }

    const transportProfile = (params.transportProfile ?? 'driving') as TransportProfile;
    if (!VALID_TRANSPORT.has(transportProfile)) {
      throw new AegisError(
        'invalid-mode',
        `Unsupported transport profile: "${params.transportProfile}"`,
        422,
        'transportProfile',
      );
    }

    return {
      requestId:        crypto.randomUUID(),
      origin:           params.origin,
      destination:      params.destination,
      mode:             params.mode as RoutingMode,
      transportProfile,
      datetime:         params.datetime ?? new Date(),
      options: {
        maxRoutes:     params.options?.maxRoutes ?? 3,
        avoidHighways: params.options?.avoidHighways ?? false,
      },
    };
  }
}
