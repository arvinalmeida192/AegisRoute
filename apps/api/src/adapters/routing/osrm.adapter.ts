// =============================================================
// apps/api/src/adapters/routing/osrm.adapter.ts
// AegisRoute — OSRM routing adapter (primary)
//
// OSRM public demo: http://router.project-osrm.org
// API docs: http://project-osrm.org/docs/v5.24.0/api/
//
// Env vars required:
//   OSRM_BASE_URL  (e.g. http://router.project-osrm.org)
// =============================================================

import { loadProviderConfig } from '../../config/providers.js';
import { httpGet } from '../../lib/http/http-client.js';
import { decodePolyline, geojsonCoordsToLatLng } from '../../lib/http/polyline.js';
import type { IRoutingAdapter, FetchRoutesOptions } from '../../providers/routing/routing-provider.interface.js';
import type {
  LatLng,
  NormalizedRoute,
  NormalizedSegment,
  OsrmRouteResponse,
  OsrmRoute,
  OsrmStep,
} from '../../types/external/routing.js';
import { makeValidationError } from '../../utils/errors/provider-error.js';

const PROVIDER = 'osrm' as const;
const DEFAULT_TIMEOUT_MS = 8_000;

export interface OsrmAdapterConfig {
  baseUrl: string;
  timeoutMs?: number;
}

export class OsrmAdapter implements IRoutingAdapter {
  readonly providerName = PROVIDER;

  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: OsrmAdapterConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async fetchRoutes(
    origin: LatLng,
    destination: LatLng,
    options: FetchRoutesOptions = {},
  ): Promise<NormalizedRoute[]> {
    const profile = options.profile ?? 'driving';
    const coords = buildCoordinatePath(origin, destination, options.via);
    const url = `${this.baseUrl}/route/v1/${profile}/${coords}`;

    const params: Record<string, string | number | boolean> = {
      overview: 'full',
      geometries: 'geojson',
      steps: 'true',
      alternatives: options.alternatives ? 'true' : 'false',
    };

    const { data } = await httpGet<OsrmRouteResponse>(PROVIDER, url, {
      timeoutMs: this.timeoutMs,
      params,
    });

    if (data.code !== 'Ok' || !Array.isArray(data.routes) || data.routes.length === 0) {
      const detail = `OSRM returned code="${data.code}" with ${data.routes?.length ?? 0} routes`;
      throw makeValidationError(PROVIDER, detail);
    }

    return data.routes.map((route) => this.normalizeRoute(route));
  }

  private normalizeRoute(raw: OsrmRoute): NormalizedRoute {
    const geometry = this.extractGeometry(raw);
    const segments = this.normalizeSegments(raw);

    return {
      provider: PROVIDER,
      geometry,
      durationSeconds: Math.round(raw.duration),
      distanceMeters: Math.round(raw.distance),
      segments,
    };
  }

  private extractGeometry(raw: OsrmRoute): LatLng[] {
    const geo = raw.geometry;
    if (typeof geo === 'string') {
      return decodePolyline(geo);
    }
    if (geo && typeof geo === 'object' && Array.isArray(geo.coordinates)) {
      return geojsonCoordsToLatLng(geo.coordinates);
    }
    return [];
  }

  private normalizeSegments(raw: OsrmRoute): NormalizedSegment[] {
    const segments: NormalizedSegment[] = [];
    let segIndex = 0;

    for (const leg of raw.legs) {
      for (const step of leg.steps) {
        segments.push(this.normalizeStep(step, segIndex++));
      }
    }

    return segments;
  }

  private normalizeStep(step: OsrmStep, index: number): NormalizedSegment {
    const geo = step.geometry;
    let coordinates: LatLng[] = [];

    if (typeof geo === 'string') {
      coordinates = decodePolyline(geo);
    } else if (geo && typeof geo === 'object' && Array.isArray(geo.coordinates)) {
      coordinates = geojsonCoordsToLatLng(geo.coordinates);
    }

    return {
      index,
      coordinates,
      distanceMeters: Math.round(step.distance),
      durationSeconds: Math.round(step.duration),
      bearingDegrees: step.maneuver?.bearing_after ?? null,
      providerMeta: {
        rawDistance: step.distance,
        rawDuration: step.duration,
      },
    };
  }
}

function buildCoordinatePath(origin: LatLng, destination: LatLng, via?: LatLng[]): string {
  const points = [origin, ...(via ?? []), destination];
  return points.map((p) => `${p.lng},${p.lat}`).join(';');
}

export function createOsrmAdapter(): OsrmAdapter {
  const { osrmBaseUrl, osrmTimeoutMs } = loadProviderConfig();
  const baseUrl = osrmBaseUrl ?? 'http://router.project-osrm.org';
  return new OsrmAdapter({ baseUrl, timeoutMs: osrmTimeoutMs });
}
