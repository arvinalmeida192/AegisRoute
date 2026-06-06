// =============================================================
// apps/api/src/services/RouteService/index.ts
// AegisRoute — RouteService (Phase 2 Part B)
//
// Responsibilities:
//   1. Accept InternalRouteRequest
//   2. Fetch candidate routes from provider (stub in Phase 2B)
//   3. Normalise geometry
//   4. Segment routes
//   5. Return SegmentedRoute[] for ScoringService
// =============================================================

import crypto from 'crypto';
import { segmentRoute }        from '../../segmentation/index.js';
import { assertValidLineString, lineStringLengthM, boundingBoxOf, normaliseToLineString, bearing, destinationPoint } from '../../geometry/index.js';
import { AegisError }          from '../../types/internal/index.js';
import type {
  InternalRouteRequest,
  SegmentedRoute,
  RawProviderRoute,
  GeoLineString,
  LatLng,
} from '../../types/internal/index.js';

// -------------------------------------------------------------
// Provider adapter interface (Part A owns concrete implementations)
// -------------------------------------------------------------

export interface IRouteProvider {
  fetchRoutes(request: InternalRouteRequest): Promise<RawProviderRoute[]>;
}

class StubRouteProvider implements IRouteProvider {
  async fetchRoutes(req: InternalRouteRequest): Promise<RawProviderRoute[]> {
    const maxRoutes = Math.max(1, req.options.maxRoutes ?? 1);
    const routes: RawProviderRoute[] = [];
    const routeBearing = bearing(req.origin, req.destination);

    for (let i = 0; i < maxRoutes; i++) {
      const midBase: LatLng = {
        lat: (req.origin.lat + req.destination.lat) / 2,
        lng: (req.origin.lng + req.destination.lng) / 2,
      };
      const mid =
        i === 0
          ? midBase
          : destinationPoint(
              midBase,
              i % 2 === 1 ? (routeBearing + 90) % 360 : (routeBearing + 270) % 360,
              400 * Math.ceil(i / 2),
            );

      const geometry: GeoLineString = {
        type: 'LineString',
        coordinates: [
          [req.origin.lng, req.origin.lat],
          [mid.lng, mid.lat],
          [req.destination.lng, req.destination.lat],
        ],
      };

      routes.push({
        providerRouteId: crypto.randomUUID(),
        provider: 'stub',
        geometry,
        durationS: 600 + i * 45,
        distanceM: lineStringLengthM(geometry),
      });
    }

    return routes;
  }
}

// -------------------------------------------------------------
// RouteService config
// -------------------------------------------------------------

export interface RouteServiceConfig {
  provider?: IRouteProvider;
}

function allowsRoutingStubFallback(): boolean {
  return (
    process.env['MOCK_PROVIDERS'] === 'true' ||
    process.env['ROUTING_ALLOW_STUB_FALLBACK'] === 'true'
  );
}

// -------------------------------------------------------------
// RouteService
// -------------------------------------------------------------

export class RouteService {
  private readonly provider: IRouteProvider;
  private readonly usingStubProvider: boolean;

  constructor(config: RouteServiceConfig = {}) {
    if (config.provider) {
      this.provider = config.provider;
      this.usingStubProvider = false;
    } else {
      this.provider = new StubRouteProvider();
      this.usingStubProvider = true;
    }
  }

  /**
   * Full fetch → normalise → segment pipeline.
   * Returns an array of SegmentedRoutes ready for scoring.
   */
  async prepareRoutes(request: InternalRouteRequest): Promise<SegmentedRoute[]> {
    if (this.usingStubProvider && process.env['MOCK_PROVIDERS'] !== 'true') {
      throw new AegisError(
        'routing-unavailable',
        'Routing provider unavailable — configure OSRM_BASE_URL or enable MOCK_PROVIDERS',
        503,
      );
    }

    let rawRoutes: RawProviderRoute[];
    try {
      rawRoutes = await this.provider.fetchRoutes(request);
    } catch (err) {
      if (allowsRoutingStubFallback()) {
        rawRoutes = await new StubRouteProvider().fetchRoutes(request);
      } else {
        throw err instanceof AegisError
          ? err
          : new AegisError(
              'routing-unavailable',
              `Routing provider failed: ${err instanceof Error ? err.message : String(err)}`,
              503,
            );
      }
    }

    if (rawRoutes.length === 0) {
      throw new AegisError('empty-route', 'Provider returned no candidate routes', 502);
    }

    return rawRoutes.map((raw) => this.normaliseAndSegment(raw, request.requestId));
  }

  // -----------------------------------------------------------
  // Internal
  // -----------------------------------------------------------

  private normaliseAndSegment(raw: RawProviderRoute, requestId: string): SegmentedRoute {
    const geometry = this.normaliseGeometry(raw.geometry);
    assertValidLineString(geometry, `route ${raw.providerRouteId}`);

    let segments;
    try {
      segments = segmentRoute(geometry, raw.providerRouteId, raw.durationS);
    } catch (err) {
      if (err instanceof AegisError) throw err;
      throw new AegisError(
        'segmentation-failure',
        `Segmentation failed for route ${raw.providerRouteId}: ${String(err)}`,
        500,
      );
    }

    return {
      id:          crypto.randomUUID(),
      requestId,
      provider:    raw.provider,
      geometry,
      durationS:   raw.durationS,
      distanceM:   raw.distanceM,
      segments,
      boundingBox: boundingBoxOf(geometry),
    };
  }

  private normaliseGeometry(raw: GeoLineString): GeoLineString {
    return normaliseToLineString(raw.coordinates);
  }
}
