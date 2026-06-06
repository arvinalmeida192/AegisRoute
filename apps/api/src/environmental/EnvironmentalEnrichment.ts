// =============================================================
// EnvironmentalEnrichmentService
// Fetches REAL environmental inputs BEFORE scoring/ranking
// (temporal_v1 — per-segment forecast + sun-at-arrival)
// =============================================================

import { createOpenTopoAdapter } from '../adapters/elevation/opentopo.adapter.js';
import {
  createOverpassAdapter,
  expandBBox,
  type OverpassFeatures,
} from '../adapters/osm/overpass.adapter.js';
import {
  antecedentSaturationIndex,
  createOpenMeteoForecastAdapter,
  forecastLocationKey,
  normalizeHourlyForecastSeries,
  nowcastWeight,
  sampleForecastAt,
  type HourlyForecastSeries,
} from '../adapters/weather/open-meteo-forecast.adapter.js';
import { createCacheStore } from '../cache/createCacheStore.js';
import { CacheManager } from '../cache/CacheManager.js';
import { CACHE_TTL, forecastCacheKey, scoreCacheKey } from '../cache/index.js';
import { loadPredictionConfig } from '../config/prediction.js';
import { CacheService } from '../services/CacheService/index.js';
import { coordsToWKT, FloodZoneService } from '../spatial/FloodZoneService.js';
import { fetchWeatherWithFallback } from '../providers/weather/index.js';
import type {
  LatLng,
  RouteSegmentInternal,
  SegmentedRoute,
} from '../types/internal/index.js';
import type {
  PipelineMetadata,
  ProviderStatusEntry,
  SegmentEnvironmentalInput,
} from '../types/internal/environmental.js';
import { sql } from 'kysely';
import { db } from '../db/client.js';
import {
  estimateBuildingShadowPct,
  estimateCanopyPct,
  getSunAngles,
} from './shadowAnalysis.js';
import { createShadowOverlapClient, type ShadowOverlapClient } from '../scoring/ShadowOverlapClient.js';
import { distanceM } from '../adapters/osm/overpass.adapter.js';
import {
  planBySegmentId,
  planRouteTemporal,
  segmentCentroid,
  type SegmentTemporalPlan,
} from './TemporalPlanner.js';
import { computeStructureCorridorShade, computeStructureMetrics } from './StructureAnalysis.js';
import { mapWithConcurrency } from '../utils/concurrency.js';

export interface EnrichmentResult {
  inputs: Map<string, SegmentEnvironmentalInput>;
  weather: { rainfallMmHr: number; provider: string; fetchedAt: string };
  metadata: Pick<
    PipelineMetadata,
    | 'degraded'
    | 'providers'
    | 'floodDataSource'
    | 'predictionMode'
    | 'forecastProvider'
    | 'forecastHorizonHours'
    | 'segmentsWithClampedForecast'
  >;
}

interface CachedSegmentEnv {
  input: SegmentEnvironmentalInput;
}

const ELEVATION_SAMPLE_M = 100;
const SEGMENT_ENRICH_CONCURRENCY = Number(process.env['SEGMENT_ENRICH_CONCURRENCY'] ?? 8);

function useShadowSidecar(): boolean {
  if (process.env['SHADOW_OVERLAP_SIDECAR'] === 'false') return false;
  if (process.env['SHADOW_OVERLAP_SIDECAR'] === 'true') return true;
  if (process.env['SCORING_ALLOW_STUB_FALLBACK'] === 'true') return false;
  return true;
}

export class EnvironmentalEnrichmentService {
  private readonly floodZones = new FloodZoneService();
  private readonly openTopo = createOpenTopoAdapter();
  private readonly overpass = createOverpassAdapter();
  private readonly forecastAdapter = createOpenMeteoForecastAdapter();
  private readonly shadowOverlap: ShadowOverlapClient;
  private readonly cache: CacheService;
  private readonly cacheManager: CacheManager;

  constructor(cache?: CacheService, shadowOverlap?: ShadowOverlapClient) {
    this.cache = cache ?? new CacheService();
    this.cacheManager = new CacheManager(createCacheStore());
    this.shadowOverlap = shadowOverlap ?? createShadowOverlapClient();
  }

  async enrichRoutes(
    routes: SegmentedRoute[],
    datetime: Date,
    weatherLocation: LatLng,
  ): Promise<EnrichmentResult> {
    const providers: ProviderStatusEntry[] = [];
    let degraded = false;
    const predictionConfig = loadPredictionConfig();

    let rainfallNowMmHr = 0;
    let weatherProvider = 'unavailable';
    let weatherFetchedAt = new Date().toISOString();

    try {
      const weatherKey = `weather:${weatherLocation.lat},${weatherLocation.lng}:${datetime.toISOString().slice(0, 13)}`;
      const weatherPayload = await this.cacheManager.getStaleWhileRevalidate({
        key: weatherKey,
        ttlSeconds: CACHE_TTL['weather']!,
        staleTtlSeconds: CACHE_TTL['weather']! * 2,
        fetcher: async () => {
          const weather = await fetchWeatherWithFallback(weatherLocation);
          return {
            rainfallMmHr: weather.rainfallMmHour,
            provider: weather.provider,
            fetchedAt: weather.fetchedAt,
          };
        },
      });

      rainfallNowMmHr = weatherPayload.rainfallMmHr;
      weatherProvider = weatherPayload.provider;
      weatherFetchedAt = weatherPayload.fetchedAt;
      await this.cache.setWeather(weatherLocation.lat, weatherLocation.lng, datetime, weatherPayload);
      providers.push({ name: 'weather', status: 'ok' });
    } catch (err) {
      degraded = true;
      providers.push({
        name: 'weather',
        status: 'unavailable',
        error: err instanceof Error ? err.message : String(err),
      });
    }

    let forecastProvider = 'open-meteo-forecast';
    const forecastByLocation = new Map<string, HourlyForecastSeries>();

    const centroidKeys = new Set<string>();
    const centroidLocations = new Map<string, LatLng>();

    for (const route of routes) {
      const temporal = planRouteTemporal(route, datetime);
      for (const seg of route.segments) {
        const c = segmentCentroid(seg);
        const key = forecastLocationKey(c);
        centroidKeys.add(key);
        centroidLocations.set(key, c);
      }
      void temporal;
    }

    try {
      await Promise.all(
        [...centroidKeys].map(async (key) => {
          const loc = centroidLocations.get(key)!;
          const cacheKey = forecastCacheKey(loc.lat, loc.lng, datetime.toISOString());
          const series = await this.cacheManager.getStaleWhileRevalidate({
            key: cacheKey,
            ttlSeconds: predictionConfig.forecastCacheTtlS,
            staleTtlSeconds: predictionConfig.forecastCacheTtlS * 2,
            fetcher: () => this.forecastAdapter.fetchHourlyForecast(loc),
          });
          forecastByLocation.set(key, normalizeHourlyForecastSeries(series));
        }),
      );
      providers.push({ name: 'forecast', status: 'ok' });
    } catch (err) {
      degraded = true;
      forecastProvider = 'unavailable';
      providers.push({
        name: 'forecast',
        status: 'unavailable',
        error: err instanceof Error ? err.message : String(err),
      });
    }

    const floodDataSource = await this.detectFloodDataSource();

    const combinedBbox = this.combinedBBox(routes);
    let overpassFeatures: OverpassFeatures | null = null;

    try {
      overpassFeatures = await this.overpass.fetchFeatures(expandBBox(combinedBbox, 120));
      providers.push({ name: 'overpass', status: 'ok' });
    } catch (err) {
      degraded = true;
      overpassFeatures = { trees: [], buildings: [], greenAreas: [] };
      providers.push({
        name: 'overpass',
        status: 'unavailable',
        error: err instanceof Error ? err.message : String(err),
      });
    }

    const inputs = new Map<string, SegmentEnvironmentalInput>();
    let segmentsWithClampedForecast = 0;

    for (const route of routes) {
      const temporalPlan = planRouteTemporal(route, datetime);
      const temporalBySeg = planBySegmentId(temporalPlan.segments);

      const elevationMap = await this.fetchElevationsForRoute(route, providers, () => {
        degraded = true;
      });

      const segmentsToProcess: RouteSegmentInternal[] = [];
      for (const seg of route.segments) {
        const cached = await this.cache.getScore<CachedSegmentEnv>(seg.id, datetime);
        if (cached?.input) {
          inputs.set(seg.id, cached.input);
          continue;
        }
        segmentsToProcess.push(seg);
      }

      const floodOverlapMap = await this.floodZones.getOverlapMapForSegments(
        segmentsToProcess.map((seg) => ({
          segmentId: seg.id,
          wktLineString: coordsToWKT(seg.geometry.coordinates as [number, number][]),
        })),
      );

      await mapWithConcurrency(
        segmentsToProcess,
        SEGMENT_ENRICH_CONCURRENCY,
        async (seg) => {
          const temporal = temporalBySeg.get(seg.id)!;
          const centroid = segmentCentroid(seg);
          const forecastKey = forecastLocationKey(centroid);
          const forecastSeries = forecastByLocation.get(forecastKey);

          const input = await this.enrichSegment(
            seg,
            datetime,
            temporal,
            rainfallNowMmHr,
            weatherProvider,
            forecastProvider,
            forecastSeries,
            elevationMap,
            overpassFeatures!,
            floodDataSource,
            floodOverlapMap.get(seg.id) ?? 0,
          );

          if (input.degraded) degraded = true;
          if (input.forecastClamped) segmentsWithClampedForecast++;
          inputs.set(seg.id, input);
          await this.cache.setScore(seg.id, datetime, { input });
        },
      );
    }

    if (floodDataSource === 'demo_fixture') {
      degraded = true;
    }

    return {
      inputs,
      weather: { rainfallMmHr: rainfallNowMmHr, provider: weatherProvider, fetchedAt: weatherFetchedAt },
      metadata: {
        degraded,
        providers,
        floodDataSource,
        predictionMode: 'temporal_v1',
        forecastProvider,
        forecastHorizonHours: predictionConfig.forecastHorizonH,
        segmentsWithClampedForecast,
      },
    };
  }

  private async enrichSegment(
    seg: RouteSegmentInternal,
    departureTime: Date,
    temporal: SegmentTemporalPlan,
    rainfallNowMmHr: number,
    weatherProvider: string,
    forecastProvider: string,
    forecastSeries: HourlyForecastSeries | undefined,
    elevationMap: Map<string, number>,
    overpass: OverpassFeatures,
    floodDataSource: PipelineMetadata['floodDataSource'],
    precomputedFloodOverlapPct?: number,
  ): Promise<SegmentEnvironmentalInput> {
    let degraded = false;
    const predictionConfig = loadPredictionConfig();
    const coords = seg.geometry.coordinates;
    const segmentSamples = this.sampleLatLngAlongSegment(coords as [number, number][], ELEVATION_SAMPLE_M);
    const startKey = `${segmentSamples[0]!.lat},${segmentSamples[0]!.lng}`;
    const endKey = `${segmentSamples[segmentSamples.length - 1]!.lat},${segmentSamples[segmentSamples.length - 1]!.lng}`;

    const elevationStartM = elevationMap.get(startKey) ?? 0;
    const elevationEndM = elevationMap.get(endKey) ?? 0;
    const elevationDeltaM = elevationEndM - elevationStartM;

    if (!elevationMap.has(startKey) || !elevationMap.has(endKey)) degraded = true;

    let floodOverlapPct = precomputedFloodOverlapPct ?? 0;
    let floodSource: SegmentEnvironmentalInput['sources']['flood'] = 'postgis';

    if (precomputedFloodOverlapPct === undefined) {
      try {
        const wkt = coordsToWKT(coords as [number, number][]);
        floodOverlapPct = await this.floodZones.getMaxOverlapForSegment(seg.id, wkt);
      } catch {
        floodSource = 'unavailable';
        degraded = true;
      }
    }

    if (floodDataSource === 'unavailable') {
      floodSource = 'unavailable';
      degraded = true;
    }

    const midpointTime = temporal.midpointTime;
    const sunAngles = getSunAngles(seg, midpointTime);

    let rainfallForecastMmHr = rainfallNowMmHr;
    let precipitationProbabilityPct = 0;
    let antecedentSaturation = 0;
    let forecastClamped = temporal.forecastClamped;
    let forecastSource: SegmentEnvironmentalInput['sources']['forecast'] =
      forecastProvider === 'unavailable' ? 'unavailable' : 'open-meteo';

    if (forecastSeries) {
      try {
        const sample = sampleForecastAt(forecastSeries, midpointTime);
        rainfallForecastMmHr = sample.precipitationMmHr;
        precipitationProbabilityPct = sample.precipitationProbabilityPct;
        antecedentSaturation = antecedentSaturationIndex(
          forecastSeries,
          midpointTime,
          predictionConfig.saturationLookbackH,
          predictionConfig.saturationCapacityMm,
        );
        if (sample.forecastClamped) forecastClamped = true;
      } catch {
        forecastSource = 'unavailable';
        degraded = true;
      }
    } else {
      forecastSource = 'unavailable';
      degraded = true;
    }

    const nw = nowcastWeight(departureTime, midpointTime, predictionConfig.nowcastTauS);
    const fw = 1 - nw;
    const rainfallMmHr = Math.min(
      100,
      Math.max(
        0,
        nw * rainfallNowMmHr + fw * (rainfallForecastMmHr * precipitationProbabilityPct / 100),
      ),
    );

    const structure = computeStructureMetrics(seg, overpass.buildings);
    const corridor = computeStructureCorridorShade(
      seg,
      overpass.buildings,
      sunAngles.altitudeDeg,
    );

    const hasCanopyData = overpass.trees.length > 0 || overpass.greenAreas.length > 0;
    const canopyPct = hasCanopyData
      ? estimateCanopyPct(seg, overpass.trees, overpass.greenAreas)
      : 0;

    let buildingShadowPct = 0;
    let shadowSource: SegmentEnvironmentalInput['sources']['shadow'] = 'unavailable';

    if (overpass.buildings.length > 0) {
      if (sunAngles.altitudeDeg <= 5) {
        buildingShadowPct = 100;
        shadowSource = 'suncalc+overpass';
      } else if (useShadowSidecar()) {
        const sidecarShadow = await this.shadowOverlap.computeShadowPct(
          seg,
          overpass.buildings,
          midpointTime,
          sunAngles,
        );
        if (sidecarShadow != null) {
          buildingShadowPct = sidecarShadow;
          shadowSource = 'sidecar+overpass';
        } else {
          buildingShadowPct = estimateBuildingShadowPct(seg, overpass.buildings, midpointTime);
          shadowSource = 'suncalc+overpass';
          degraded = true;
        }
      } else {
        buildingShadowPct = estimateBuildingShadowPct(seg, overpass.buildings, midpointTime);
        shadowSource = 'suncalc+overpass';
      }

      // Urban shade from path length flanked by structures (buildings on both sides)
      if (corridor.shadePct > buildingShadowPct) {
        buildingShadowPct = corridor.shadePct;
      }
    }

    const canopySource = hasCanopyData ? 'overpass' : 'unavailable';

    if (canopySource === 'unavailable' && shadowSource === 'unavailable' && corridor.adjacentPct <= 0) {
      degraded = true;
    }

    seg.elevationStartM = elevationStartM;
    seg.elevationEndM = elevationEndM;

    return {
      segmentId: seg.id,
      rainfallMmHr,
      rainfallNowMmHr,
      rainfallForecastMmHr,
      precipitationProbabilityPct,
      antecedentSaturation,
      arrivalTime: temporal.arrivalTime.toISOString(),
      midpointTime: midpointTime.toISOString(),
      structureDensity: structure.structureDensity,
      structureAdjacentLengthM: corridor.adjacentLengthM,
      structureAdjacentPct: corridor.adjacentPct,
      buildingCount: corridor.buildingCount,
      sunAltitudeDeg: sunAngles.altitudeDeg,
      sunAzimuthDeg: sunAngles.azimuthDeg,
      forecastClamped,
      floodOverlapPct,
      elevationStartM,
      elevationEndM,
      elevationDeltaM,
      lengthM: seg.lengthM,
      canopyPct,
      buildingShadowPct,
      sources: {
        weather: weatherProvider,
        forecast: forecastSource,
        flood: floodSource,
        elevation: elevationMap.size > 0 ? 'opentopodata' : 'unavailable',
        canopy: canopySource,
        shadow: shadowSource,
      },
      degraded,
    };
  }

  private sampleLatLngAlongSegment(coords: [number, number][], spacingM: number): LatLng[] {
    if (coords.length < 2) {
      if (coords.length === 1) return [{ lat: coords[0]![1], lng: coords[0]![0] }];
      return [];
    }

    const points: LatLng[] = [];
    let accumulated = 0;
    let nextSample = 0;

    for (let i = 0; i < coords.length - 1; i++) {
      const a = { lat: coords[i]![1], lng: coords[i]![0] };
      const b = { lat: coords[i + 1]![1], lng: coords[i + 1]![0] };
      const segLen = distanceM(a, b);
      if (segLen <= 0) continue;

      while (nextSample <= accumulated + segLen) {
        const t = (nextSample - accumulated) / segLen;
        points.push({
          lat: a.lat + (b.lat - a.lat) * t,
          lng: a.lng + (b.lng - a.lng) * t,
        });
        nextSample += spacingM;
      }
      accumulated += segLen;
    }

    if (points.length === 0) {
      const mid = coords[Math.floor(coords.length / 2)]!;
      points.push({ lat: mid[1], lng: mid[0] });
    }

    return points;
  }

  private async fetchElevationsForRoute(
    route: SegmentedRoute,
    providers: ProviderStatusEntry[],
    onDegrade: () => void,
  ): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    const points: LatLng[] = [];
    const seen = new Set<string>();

    for (const seg of route.segments) {
      for (const pt of this.sampleLatLngAlongSegment(seg.geometry.coordinates as [number, number][], ELEVATION_SAMPLE_M)) {
        const key = `${pt.lat},${pt.lng}`;
        if (seen.has(key)) continue;
        seen.add(key);
        points.push(pt);
      }
    }

    try {
      const samples = await this.openTopo.fetchElevations(points);
      for (const s of samples) {
        map.set(`${s.lat},${s.lng}`, s.elevationM);
      }
      if (!providers.some((p) => p.name === 'opentopodata')) {
        providers.push({ name: 'opentopodata', status: 'ok' });
      }
    } catch (err) {
      onDegrade();
      if (!providers.some((p) => p.name === 'opentopodata')) {
        providers.push({
          name: 'opentopodata',
          status: 'unavailable',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return map;
  }

  private combinedBBox(routes: SegmentedRoute[]) {
    let minLat = 90;
    let minLng = 180;
    let maxLat = -90;
    let maxLng = -180;

    for (const route of routes) {
      for (const c of route.geometry.coordinates) {
        minLng = Math.min(minLng, c[0]);
        maxLng = Math.max(maxLng, c[0]);
        minLat = Math.min(minLat, c[1]);
        maxLat = Math.max(maxLat, c[1]);
      }
    }

    return { sw: { lat: minLat, lng: minLng }, ne: { lat: maxLat, lng: maxLng } };
  }

  private async detectFloodDataSource(): Promise<PipelineMetadata['floodDataSource']> {
    try {
      const result = await sql<{ demo_only: boolean; total: number }>`
        SELECT
          COUNT(*) FILTER (WHERE source_name = 'dev_fixture') = COUNT(*) AS demo_only,
          COUNT(*)::int AS total
        FROM flood_zones
      `.execute(db);

      const row = result.rows[0];
      if (!row || row.total === 0) return 'unavailable';
      if (row.demo_only) return 'demo_fixture';
      return 'postgis';
    } catch {
      return 'unavailable';
    }
  }
}

export const environmentalEnrichmentService = new EnvironmentalEnrichmentService();
