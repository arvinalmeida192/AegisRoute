// =============================================================
// apps/api/src/tests/services/pipeline.test.ts
// =============================================================

import { describe, it, expect } from 'vitest';
import { RoutePipeline } from '../../pipeline/RoutePipeline.js';
import { RouteOrchestrator } from '../../orchestration/index.js';
import { AegisError } from '../../types/internal/index.js';
import { MockEnvironmentalEnrichment } from '../helpers/mockEnrichment.js';
import { FormulaFRSClient, FormulaSSClient } from '../helpers/formulaClients.js';

const ORIGIN      = { lat: 19.0760, lng: 72.8777 };
const DESTINATION = { lat: 19.1120, lng: 72.9040 };

const pipelineOpts = {
  enrichmentService: new MockEnvironmentalEnrichment(),
  scoringService: {
    frsClient: new FormulaFRSClient(),
    ssClient: new FormulaSSClient(),
  },
};

describe('RoutePipeline', () => {
  it('returns a PipelineResult for valid input', async () => {
    const pipeline = new RoutePipeline(pipelineOpts);
    const result = await pipeline.execute({
      origin:      ORIGIN,
      destination: DESTINATION,
      mode:        'balanced',
    });
    expect(result.requestId).toBeTruthy();
    expect(result.routes.length).toBeGreaterThan(0);
    expect(result.computedAt).toBeInstanceOf(Date);
    expect(result.metadata).toBeDefined();
  });

  it('ranked routes have rank=1 recommended', async () => {
    const pipeline = new RoutePipeline(pipelineOpts);
    const result = await pipeline.execute({
      origin: ORIGIN, destination: DESTINATION, mode: 'flood-safe',
    });
    const rec = result.routes.find((r) => r.recommended);
    expect(rec).toBeDefined();
    expect(rec!.rank).toBe(1);
  });

  it('throws AegisError for invalid coordinates', async () => {
    const pipeline = new RoutePipeline(pipelineOpts);
    await expect(
      pipeline.execute({ origin: { lat: 999, lng: 0 }, destination: DESTINATION, mode: 'fastest' })
    ).rejects.toThrow(AegisError);
  });

  it('throws AegisError for invalid mode', async () => {
    const pipeline = new RoutePipeline(pipelineOpts);
    await expect(
      pipeline.execute({ origin: ORIGIN, destination: DESTINATION, mode: 'invalid-mode' })
    ).rejects.toThrow(AegisError);
  });

  it('supports all routing modes', async () => {
    const pipeline = new RoutePipeline(pipelineOpts);
    const modes = ['fastest', 'flood-safe', 'shaded', 'balanced'] as const;
    for (const mode of modes) {
      const result = await pipeline.execute({ origin: ORIGIN, destination: DESTINATION, mode });
      expect(result.routes[0]!.mode).toBe(mode);
    }
  });

  it('returns requested number of routes when maxRoutes is set', async () => {
    const pipeline = new RoutePipeline(pipelineOpts);
    const result = await pipeline.execute({
      origin: ORIGIN,
      destination: DESTINATION,
      mode: 'balanced',
      options: { maxRoutes: 3 },
    });
    expect(result.routes).toHaveLength(3);
    expect(result.routes[0]!.recommended).toBe(true);
    expect(result.routes[0]!.rank).toBe(1);
  });

  it('route has segments with geometry and non-zero scores', async () => {
    const pipeline = new RoutePipeline(pipelineOpts);
    const result = await pipeline.execute({ origin: ORIGIN, destination: DESTINATION, mode: 'fastest' });
    const route = result.routes[0]!;
    expect(route.segments.length).toBeGreaterThan(0);
    expect(route.segments[0]!.geometry.type).toBe('LineString');
    expect(route.segments[0]!.score?.frs.value).toBeGreaterThan(0);
  });
});

describe('RouteOrchestrator', () => {
  it('returns result from cache on second call', async () => {
    const orch = new RouteOrchestrator({
      useCache: true,
      enrichmentService: new MockEnvironmentalEnrichment(),
      scoringService: pipelineOpts.scoringService,
    });
    const datetime = new Date('2026-06-05T09:00:00Z');

    const r1 = await orch.process({ origin: ORIGIN, destination: DESTINATION, mode: 'balanced', datetime });
    const r2 = await orch.process({ origin: ORIGIN, destination: DESTINATION, mode: 'balanced', datetime });

    expect(r1.requestId).toBe(r2.requestId);
  });

  it('works with cache disabled', async () => {
    const orch = new RouteOrchestrator({
      useCache: false,
      enrichmentService: new MockEnvironmentalEnrichment(),
      scoringService: pipelineOpts.scoringService,
    });
    const result = await orch.process({ origin: ORIGIN, destination: DESTINATION, mode: 'shaded' });
    expect(result.routes.length).toBeGreaterThan(0);
  });
});
