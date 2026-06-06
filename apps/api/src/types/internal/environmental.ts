// =============================================================
// Environmental input types for pre-ranking enrichment
// =============================================================

export type TransportProfile = 'walking' | 'cycling' | 'driving' | 'transit';

export interface SegmentEnvironmentalInput {
  segmentId: string;
  /** Effective rainfall for scoring (blended nowcast + forecast) */
  rainfallMmHr: number;
  rainfallNowMmHr: number;
  rainfallForecastMmHr: number;
  precipitationProbabilityPct: number;
  antecedentSaturation: number;
  arrivalTime: string;
  midpointTime: string;
  structureDensity: number;
  /** Metres of path with buildings flanking within corridor buffer */
  structureAdjacentLengthM: number;
  /** 0–100 % of segment length with flanking structures */
  structureAdjacentPct: number;
  /** Buildings flanking this segment within corridor buffer */
  buildingCount: number;
  sunAltitudeDeg: number;
  sunAzimuthDeg: number;
  forecastClamped?: boolean;
  /** Flood-zone overlap 0–100 */
  floodOverlapPct: number;
  elevationStartM: number;
  elevationEndM: number;
  elevationDeltaM: number;
  lengthM: number;
  canopyPct: number;
  buildingShadowPct: number;
  sources: {
    weather: string | 'unavailable';
    forecast: string | 'unavailable';
    flood: 'postgis' | 'unavailable';
    elevation: 'opentopodata' | 'unavailable';
    canopy: 'overpass' | 'unavailable';
    shadow: 'suncalc+overpass' | 'sidecar+overpass' | 'unavailable';
  };
  degraded: boolean;
}

export type ProviderHealth = 'ok' | 'degraded' | 'unavailable';

export interface ProviderStatusEntry {
  name: string;
  status: ProviderHealth;
  error?: string;
}

export interface PipelineMetadata {
  degraded: boolean;
  providers: ProviderStatusEntry[];
  /** Whether flood zones are demo fixtures only */
  floodDataSource: 'postgis' | 'demo_fixture' | 'unavailable';
  scoringUsedStubFallback: boolean;
  predictionMode?: 'temporal_v1' | 'instantaneous';
  forecastProvider?: string;
  forecastHorizonHours?: number;
  segmentsWithClampedForecast?: number;
}
