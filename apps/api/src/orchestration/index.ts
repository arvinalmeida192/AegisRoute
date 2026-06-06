// =============================================================
// apps/api/src/orchestration/index.ts
// AegisRoute — Top-level orchestration facade (Phase 2 Part B)
//
// Wraps RoutePipeline with CacheService.
// Cache-hit: return cached PipelineResult.
// Cache-miss: run pipeline, cache result, return.
// =============================================================

import { RoutePipeline, type RoutePipelineConfig } from '../pipeline/RoutePipeline.js';
import { CacheService }                             from '../services/CacheService/index.js';
import type { LatLng, RoutingMode, PipelineResult } from '../types/internal/index.js';

export interface OrchestratorConfig extends RoutePipelineConfig {
  cacheService?: CacheService;
  useCache?:     boolean;
  enrichmentService?: import('../environmental/EnvironmentalEnrichment.js').EnvironmentalEnrichmentService;
}

export class RouteOrchestrator {
  private readonly pipeline: RoutePipeline;
  private readonly cache:    CacheService;
  private readonly useCache: boolean;

  constructor(config: OrchestratorConfig = {}) {
    const pipelineConfig: import('../pipeline/RoutePipeline.js').RoutePipelineConfig = {};
    if (config.routeService) pipelineConfig.routeService = config.routeService;
    if (config.scoringService) pipelineConfig.scoringService = config.scoringService;
    if (config.enrichmentService) pipelineConfig.enrichmentService = config.enrichmentService;
    this.pipeline = new RoutePipeline(pipelineConfig);
    this.cache    = config.cacheService ?? new CacheService();
    this.useCache = config.useCache ?? true;
  }

  async process(params: {
    origin:           LatLng;
    destination:      LatLng;
    mode:             RoutingMode;
    transportProfile?: import('../types/internal/environmental.js').TransportProfile;
    datetime?:        Date;
    options?:         { maxRoutes?: number; avoidHighways?: boolean };
  }): Promise<PipelineResult> {
    const datetime = params.datetime ?? new Date();
    const maxRoutes = params.options?.maxRoutes ?? 3;

    if (this.useCache) {
      const cached = await this.cache.getRoute(
        params.origin,
        params.destination,
        params.mode,
        datetime,
        maxRoutes,
      );
      if (cached) return cached;
    }

    const result = await this.pipeline.execute({
      ...params,
      transportProfile: params.transportProfile ?? 'driving',
      datetime,
      options: {
        maxRoutes,
        avoidHighways: params.options?.avoidHighways ?? false,
      },
    });

    if (this.useCache) {
      await this.cache.setRoute(
        params.origin,
        params.destination,
        params.mode,
        datetime,
        result,
        maxRoutes,
      );
    }

    return result;
  }
}
