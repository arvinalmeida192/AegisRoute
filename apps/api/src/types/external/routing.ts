// =============================================================
// apps/api/src/types/external/routing.ts
// AegisRoute — Normalized routing DTOs
// All routing providers are normalized into these shapes.
// Business logic MUST NOT import raw provider response types.
// =============================================================

export interface LatLng {
  lat: number;
  lng: number;
}

export interface NormalizedSegment {
  /** Zero-based segment index within the route */
  index: number;
  /** Ordered coordinate pairs for this segment */
  coordinates: LatLng[];
  /** Segment distance in metres */
  distanceMeters: number;
  /** Segment travel time in seconds */
  durationSeconds: number;
  /** Compass bearing at segment start (0–360, degrees true north) */
  bearingDegrees: number | null;
  /** Opaque provider-specific metadata — not for business logic */
  providerMeta: Record<string, unknown>;
}

export interface NormalizedRoute {
  /** Provider that generated this route (e.g. 'osrm', 'google') */
  provider: string;
  /** Full route geometry as ordered lat/lng pairs */
  geometry: LatLng[];
  /** Total route duration in seconds */
  durationSeconds: number;
  /** Total route distance in metres */
  distanceMeters: number;
  /** Per-segment breakdown */
  segments: NormalizedSegment[];
}

// =============================================================
// Raw provider shapes (internal — do not leak outside adapters)
// =============================================================

/** Raw OSRM /route response (subset we care about) */
export interface OsrmRouteResponse {
  code: string;
  routes: OsrmRoute[];
  waypoints: OsrmWaypoint[];
}

export interface OsrmRoute {
  geometry: string | OsrmGeometry; // polyline string or GeoJSON
  legs: OsrmLeg[];
  distance: number;
  duration: number;
}

export interface OsrmGeometry {
  coordinates: [number, number][]; // [lng, lat]
  type: 'LineString';
}

export interface OsrmLeg {
  steps: OsrmStep[];
  distance: number;
  duration: number;
}

export interface OsrmStep {
  geometry: string | OsrmGeometry;
  distance: number;
  duration: number;
  maneuver?: { bearing_after?: number };
}

export interface OsrmWaypoint {
  location: [number, number];
  name: string;
}

/** Raw Google Directions response (subset) */
export interface GoogleDirectionsResponse {
  status: string;
  routes: GoogleRoute[];
  error_message?: string;
}

export interface GoogleRoute {
  overview_polyline: { points: string };
  legs: GoogleLeg[];
}

export interface GoogleLeg {
  steps: GoogleStep[];
  distance: { value: number };
  duration: { value: number };
}

export interface GoogleStep {
  polyline: { points: string };
  distance: { value: number };
  duration: { value: number };
  start_location: { lat: number; lng: number };
  end_location: { lat: number; lng: number };
}
