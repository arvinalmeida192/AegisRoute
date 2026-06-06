// Test helper — mock environmental enrichment (no external APIs)

import { EnvironmentalEnrichmentService } from '../../environmental/EnvironmentalEnrichment.js';
import type { LatLng, SegmentedRoute } from '../../types/internal/index.js';
import type { SegmentEnvironmentalInput } from '../../types/internal/environmental.js';

function defaultInput(segId: string, lengthM: number, datetime: Date): SegmentEnvironmentalInput {
  const iso = datetime.toISOString();
  return {
    segmentId: segId,
    rainfallMmHr: 8,
    rainfallNowMmHr: 8,
    rainfallForecastMmHr: 8,
    precipitationProbabilityPct: 50,
    antecedentSaturation: 0.2,
    arrivalTime: iso,
    midpointTime: iso,
    structureDensity: 0.3,
    structureAdjacentLengthM: 80,
    structureAdjacentPct: 65,
    buildingCount: 4,
    sunAltitudeDeg: 45,
    sunAzimuthDeg: 180,
    floodOverlapPct: 12,
    elevationStartM: 20,
    elevationEndM: 18,
    elevationDeltaM: -2,
    lengthM,
    canopyPct: 35,
    buildingShadowPct: 25,
    sources: {
      weather: 'mock',
      forecast: 'open-meteo',
      flood: 'postgis',
      elevation: 'opentopodata',
      canopy: 'overpass',
      shadow: 'suncalc+overpass',
    },
    degraded: false,
  };
}

export class MockEnvironmentalEnrichment extends EnvironmentalEnrichmentService {
  constructor(private readonly overrides: Partial<SegmentEnvironmentalInput> = {}) {
    super();
  }

  override async enrichRoutes(routes: SegmentedRoute[], datetime: Date, _origin: LatLng) {
    const inputs = new Map<string, SegmentEnvironmentalInput>();

    for (const route of routes) {
      for (const seg of route.segments) {
        inputs.set(seg.id, {
          ...defaultInput(seg.id, seg.lengthM, datetime),
          ...this.overrides,
          segmentId: seg.id,
          lengthM: seg.lengthM,
        });
      }
    }

    return {
      inputs,
      weather: { rainfallMmHr: 8, provider: 'mock', fetchedAt: new Date().toISOString() },
      metadata: {
        degraded: false,
        providers: [{ name: 'weather', status: 'ok' as const }],
        floodDataSource: 'postgis' as const,
        predictionMode: 'temporal_v1' as const,
        forecastProvider: 'mock',
        forecastHorizonHours: 48,
        segmentsWithClampedForecast: 0,
      },
    };
  }
}
