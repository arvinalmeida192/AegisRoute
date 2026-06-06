import { describe, it, expect } from 'vitest';
import crypto from 'crypto';

import { ScoringService } from '../../services/ScoringService/index.js';
import { MockEnvironmentalEnrichment } from '../helpers/mockEnrichment.js';
import { FormulaFRSClient, FormulaSSClient } from '../helpers/formulaClients.js';
import type { SegmentedRoute, GeoLineString } from '../../types/internal/index.js';
import { segmentRoute } from '../../segmentation/segmentRoute.js';

const ORIGIN = { lat: 19.076, lng: 72.8777 };

function makeRoute(id: string, coords: [number, number][]): SegmentedRoute {
  const geometry: GeoLineString = { type: 'LineString', coordinates: coords };
  const segments = segmentRoute(geometry, id, 600);
  return {
    id,
    requestId: crypto.randomUUID(),
    provider: 'test',
    geometry,
    durationS: 600,
    distanceM: 5000,
    segments,
    boundingBox: {
      sw: { lat: Math.min(...coords.map((c) => c[1])), lng: Math.min(...coords.map((c) => c[0])) },
      ne: { lat: Math.max(...coords.map((c) => c[1])), lng: Math.max(...coords.map((c) => c[0])) },
    },
  };
}

describe('Environmental ranking fidelity', () => {
  it('flood-safe mode ranks lower-FRS route first when env inputs differ', async () => {
    const lowRiskRoute = makeRoute('low', [
      [72.8777, 19.076],
      [72.89, 19.09],
      [72.904, 19.112],
    ]);
    const highRiskRoute = makeRoute('high', [
      [72.8777, 19.076],
      [72.885, 19.08],
      [72.904, 19.112],
    ]);

    class SplitEnrichment extends MockEnvironmentalEnrichment {
      override async enrichRoutes(routes: SegmentedRoute[], datetime: Date, origin: typeof ORIGIN) {
        const base = await super.enrichRoutes(routes, datetime, origin);
        for (const route of routes) {
          for (const seg of route.segments) {
            base.inputs.set(seg.id, {
              ...base.inputs.get(seg.id)!,
              floodOverlapPct: route.id === 'high' ? 75 : 5,
              rainfallMmHr: route.id === 'high' ? 30 : 2,
            });
          }
        }
        return base;
      }
    }

    const enrichment = new SplitEnrichment();
    const lowEnv = await enrichment.enrichRoutes([lowRiskRoute], new Date(), ORIGIN);
    const highEnv = await enrichment.enrichRoutes([highRiskRoute], new Date(), ORIGIN);
    const merged = new Map([...lowEnv.inputs, ...highEnv.inputs]);

    const scoring = new ScoringService({
      frsClient: new FormulaFRSClient(),
      ssClient: new FormulaSSClient(),
    });

    const { routes } = await scoring.scoreAndRank([lowRiskRoute, highRiskRoute], 'flood-safe', merged);

    expect(routes[0]!.id).toBe('low');
    expect(routes[0]!.metrics.compositeCost).toBeLessThan(routes[1]!.metrics.compositeCost);
  });

  it('shaded mode scores urban corridors above zero without tree canopy', async () => {
    const route = makeRoute('urban', [
      [72.8777, 19.076],
      [72.8787, 19.077],
    ]);

    const enrichment = new MockEnvironmentalEnrichment({
      canopyPct: 0,
      buildingShadowPct: 0,
      structureDensity: 0.75,
      sunAltitudeDeg: 50,
    });
    const env = await enrichment.enrichRoutes([route], new Date(), ORIGIN);

    const scoring = new ScoringService({
      frsClient: new FormulaFRSClient(),
      ssClient: new FormulaSSClient(),
    });

    const { routes } = await scoring.scoreAndRank([route], 'shaded', env.inputs);
    expect(routes[0]!.segments[0]!.score!.ss.value).toBeGreaterThan(0.3);
  });

  it('shaded mode produces meaningful SS scores from env inputs', async () => {
    const route = makeRoute('r1', [
      [72.8777, 19.076],
      [72.904, 19.112],
    ]);

    const enrichment = new MockEnvironmentalEnrichment({ canopyPct: 80, buildingShadowPct: 70 });
    const env = await enrichment.enrichRoutes([route], new Date(), ORIGIN);

    const scoring = new ScoringService({
      frsClient: new FormulaFRSClient(),
      ssClient: new FormulaSSClient(),
    });

    const { routes } = await scoring.scoreAndRank([route], 'shaded', env.inputs);
    expect(routes[0]!.segments[0]!.score!.ss.value).toBeGreaterThan(0.5);
  });

  it('predictive FRS ranks higher when mid-journey rain and saturation increase', async () => {
    const route = makeRoute('r1', [
      [72.8777, 19.076],
      [72.904, 19.112],
    ]);

    const departure = new Date('2026-06-06T14:00:00.000Z');
    const enrichment = new MockEnvironmentalEnrichment({
      rainfallNowMmHr: 2,
      rainfallMmHr: 35,
      antecedentSaturation: 0.8,
      floodOverlapPct: 45,
    });
    const env = await enrichment.enrichRoutes([route], departure, ORIGIN);

    const scoring = new ScoringService({
      frsClient: new FormulaFRSClient(),
      ssClient: new FormulaSSClient(),
    });

    const { routes } = await scoring.scoreAndRank([route], 'flood-safe', env.inputs, departure);
    const seg = routes[0]!.segments[0]!;
    expect(seg.score!.frs.value).toBeGreaterThan(seg.score!.frs.frsNow ?? 0);
    expect(seg.score!.frs.escalationLikely).toBe(true);
  });
});
