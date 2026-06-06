// ─── Core Domain Types ────────────────────────────────────────────────────────

export type RoutingMode = 'fastest' | 'flood-safe' | 'shaded' | 'balanced';

export type FrsTier = 'low' | 'moderate' | 'high' | 'critical';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface BoundingBox {
  sw: LatLng;
  ne: LatLng;
}

// ─── Segment ─────────────────────────────────────────────────────────────────

export interface RouteSegmentElevation {
  start_m: number;
  end_m: number;
  delta_m: number;
}

export interface RouteSegmentGeometry {
  type: 'LineString';
  /** [lng, lat] pairs (GeoJSON order) */
  coordinates: [number, number][];
}

export type SegmentTag =
  | 'underpass'
  | 'bridge'
  | 'low-lying'
  | 'tree-lined'
  | 'exposed'
  | 'flood-prone'
  | 'residential'
  | 'commercial';

export interface RouteSegment {
  id: string;
  sequence: number;
  name?: string | null;
  geometry?: RouteSegmentGeometry;
  length_m: number;
  bearing_deg: number;
  elevation?: RouteSegmentElevation | null;
  /** SDD FRS 0–100 */
  frs: number;
  /** Normalized FRS 0–1 (transition) */
  frs_normalized?: number;
  frs_tier: FrsTier;
  /** SDD SS 0–100 */
  ss: number;
  /** Normalized SS 0–1 */
  ss_normalized?: number;
  /** % of path with buildings flanking within corridor buffer */
  structure_adjacent_pct?: number;
  structure_adjacent_length_m?: number;
  canopy_pct?: number;
  shadow_pct?: number;
  tags?: SegmentTag[];
}

// ─── Route ───────────────────────────────────────────────────────────────────

export interface RouteSummary {
  avgFrs100?: number;
  maxFrs100?: number;
  avgFrs: number;
  maxFrs: number;
  maxFrsTier: FrsTier;
  avgSs: number;
  criticalSegmentCount: number;
}

export interface PredictiveRiskPoint {
  segmentId: string;
  currentFrs: number;
  predictedFrs1h: number;
  escalationLikely: boolean;
}

export interface RouteResult {
  id: string;
  rank: number;
  recommended: boolean;
  mode: RoutingMode;
  duration_s: number;
  distance_m: number;
  segments: RouteSegment[];
  summary: RouteSummary;
  boundingBox?: BoundingBox;
  computedAt: string;
  expiresAt?: string;
  confidencePct?: number;
  rerouteRecommendations?: string[];
  predictiveRisk?: PredictiveRiskPoint[];
}

// ─── Request ─────────────────────────────────────────────────────────────────

export interface RouteRequestOptions {
  maxRoutes?: number;
  avoidHighways?: boolean;
  maxFrsThreshold?: number;
}

export interface RouteRequest {
  origin: LatLng;
  destination: LatLng;
  mode: RoutingMode;
  datetime?: string;
  options?: RouteRequestOptions;
}

// ─── Weather ─────────────────────────────────────────────────────────────────

export interface WeatherDTO {
  temperature_c: number;
  humidity_pct: number;
  rainfall_mm_1h: number;
  description: string;
  fetchedAt: string;
}

// ─── Map ──────────────────────────────────────────────────────────────────────

export type MapLayerId = 'flood' | 'shade' | 'segments' | 'markers';

export interface MapLayers {
  flood: boolean;
  shade: boolean;
  segments: boolean;
  markers: boolean;
}

export type LoadingState = 'idle' | 'loading' | 'success' | 'error';

export interface AppError {
  message: string;
  code?: string;
  retryable?: boolean;
}

// ─── Location Input ───────────────────────────────────────────────────────────

export interface LocationInput {
  label: string;
  coords?: LatLng;
}
