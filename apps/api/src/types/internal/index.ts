// =============================================================
// apps/api/src/types/internal/index.ts
// AegisRoute — Internal domain types (Phase 2 Part B)
//
// These are INTERNAL types used within the service layer.
// They are NOT API DTOs — those live in the OpenAPI contract.
// They align structurally with OpenAPI schemas but are not
// constrained by serialization concerns.
// =============================================================

// -------------------------------------------------------------
// Coordinate + Geometry primitives
// -------------------------------------------------------------

/** WGS84 coordinate pair */
export interface LatLng {
  lat: number; // -90 to 90
  lng: number; // -180 to 180
}

/** GeoJSON LineString (internal) */
export interface GeoLineString {
  type: 'LineString';
  coordinates: [number, number][]; // [lng, lat] pairs — GeoJSON order
}

/** GeoJSON MultiPolygon (internal) */
export interface GeoMultiPolygon {
  type: 'MultiPolygon';
  coordinates: [number, number][][][][];
}

/** Bounding box */
export interface BoundingBox {
  sw: LatLng;
  ne: LatLng;
}

// -------------------------------------------------------------
// Routing mode + weights
// -------------------------------------------------------------

export type RoutingMode = 'fastest' | 'flood-safe' | 'shaded' | 'balanced';

/**
 * Mode weights (α, β, γ) from the SDD composite cost formula:
 *   cost(r) = Σ_i [ len_i * (α*FRS_i + β*(1-SS_i) + γ*t_i) ] / Σlen_i
 *
 * α = flood weight
 * β = shade weight (applied to inverse shade: 1 - SS)
 * γ = travel-time weight
 */
export interface ModeWeights {
  alpha: number; // flood risk weight
  beta:  number; // shade weight (applied to discomfort = 1 - SS)
  gamma: number; // time weight
}

// -------------------------------------------------------------
// FRS / SS score types
// -------------------------------------------------------------

export type FrsTier = 'low' | 'moderate' | 'high' | 'critical';

/** Raw FRS result from the scoring engine */
export interface FrsScore {
  value:          number;      // [0, 1] predictive score at segment arrival
  tier:           FrsTier;
  /** Instantaneous FRS at departure (0–1) for UI comparison */
  frsNow?:        number;
  escalationLikely?: boolean;
  rainfallMmHr?:  number;
  floodOverlapPct?: number;
  elevationM?:    number;
  slopePct?:      number;
  computedAt:     Date;
}

/** Raw SS result from the scoring engine */
export interface SsScore {
  value:      number; // [0, 1] normalized; API maps to 0–100
  /** SS on 0–100 scale */
  value100?:  number;
  canopyPct:  number;
  shadowPct:  number;
  /** % of path length with flanking structures */
  structureAdjacentPct?: number;
  structureAdjacentLengthM?: number;
  computedAt: Date;
}

/** Per-segment combined score (after both engines resolve) */
export interface SegmentScore {
  segmentId:  string;
  frs:        FrsScore;
  ss:         SsScore;
  /** Normalised travel-time contribution [0, 1] for this segment */
  timeNorm:   number;
}

// -------------------------------------------------------------
// Route segment (internal)
// -------------------------------------------------------------

export interface RouteSegmentInternal {
  id:             string;    // UUID
  sequence:       number;    // zero-based
  geometry:       GeoLineString;
  lengthM:        number;
  bearingDeg:     number;
  durationS:      number;    // estimated traversal time in seconds
  elevationStartM?: number;
  elevationEndM?:   number;
  name?:          string;    // street/path name if available
  tags?:          SegmentTag[];
  /** Score — attached after scoring phase; undefined pre-scoring */
  score?:         SegmentScore;
}

export type SegmentTag =
  | 'underpass' | 'bridge' | 'low-lying' | 'tree-lined'
  | 'exposed'   | 'flood-prone' | 'residential' | 'commercial';

// -------------------------------------------------------------
// Route (internal)
// -------------------------------------------------------------

/** A provider-supplied raw route before segmentation */
export interface RawProviderRoute {
  providerRouteId: string;
  provider:        string;
  geometry:        GeoLineString;
  durationS:       number;
  distanceM:       number;
}

/** A route after segmentation + before scoring */
export interface SegmentedRoute {
  id:          string;               // internal UUID (pre-DB)
  requestId:   string;
  provider:    string;
  geometry:    GeoLineString;
  durationS:   number;
  distanceM:   number;
  segments:    RouteSegmentInternal[];
  boundingBox: BoundingBox;
}

/** Aggregated scoring metrics across all segments of a route */
export interface AggregatedMetrics {
  avgFrs:               number;
  maxFrs:               number;
  maxFrsTier:           FrsTier;
  avgSs:                number;
  criticalSegmentCount: number;
  /** Weighted composite cost — computed by Aggregator */
  compositeCost:        number;
}

/** A fully scored + ranked route ready for API response */
export interface RankedRoute {
  id:          string;
  requestId:   string;
  mode:        RoutingMode;
  provider:    string;
  geometry:    GeoLineString;
  durationS:   number;
  distanceM:   number;
  segments:    RouteSegmentInternal[];
  metrics:     AggregatedMetrics;
  rank:        number;
  recommended: boolean;
  computedAt:  Date;
  expiresAt:   Date;
  boundingBox: BoundingBox;
}

// -------------------------------------------------------------
// Route request (internal — parsed + validated from HTTP body)
// -------------------------------------------------------------

export interface RouteRequestOptions {
  maxRoutes:        number;
  avoidHighways:    boolean;
  maxFrsThreshold?: number;
}

export interface InternalRouteRequest {
  requestId:        string;
  origin:           LatLng;
  destination:      LatLng;
  mode:             RoutingMode;
  transportProfile: import('./environmental.js').TransportProfile;
  datetime:         Date;
  options:          RouteRequestOptions;
}

// -------------------------------------------------------------
// Pipeline result types
// -------------------------------------------------------------

/** Outcome of the full route-processing pipeline */
export interface PipelineResult {
  requestId:        string;
  routes:           RankedRoute[];
  computedAt:       Date;
  metadata:         import('./environmental.js').PipelineMetadata;
  preferenceMode:   RoutingMode;
  transportProfile: import('./environmental.js').TransportProfile;
}

// -------------------------------------------------------------
// Error types (RFC 7807 aligned)
// -------------------------------------------------------------

export type AegisErrorType =
  | 'invalid-coordinates'
  | 'invalid-mode'
  | 'malformed-timestamp'
  | 'empty-route'
  | 'segmentation-failure'
  | 'scoring-unavailable'
  | 'routing-unavailable'
  | 'no-safe-routes'
  | 'provider-unavailable'
  | 'geometry-invalid';

export class AegisError extends Error {
  constructor(
    public readonly errorType: AegisErrorType,
    public readonly detail:    string,
    public readonly status:    number = 500,
    public readonly field?:    string,
  ) {
    super(detail);
    this.name = 'AegisError';
  }
}

// Re-export geometry helpers used across services
export { assertValidLatLng, isValidLatLng } from '../../geometry/geoUtils.js';
