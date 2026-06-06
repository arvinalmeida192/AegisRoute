// =============================================================
// apps/api/src/adapters/routing/google-directions.adapter.ts
// AegisRoute — Google Directions API adapter (scaffold / fallback)
// =============================================================

import { httpGet } from '../../lib/http/http-client.js';
import { decodePolyline } from '../../lib/http/polyline.js';
import type { IRoutingAdapter, FetchRoutesOptions } from '../../providers/routing/routing-provider.interface.js';
import type {
  LatLng,
  NormalizedRoute,
  NormalizedSegment,
  GoogleDirectionsResponse,
  GoogleStep,
  GoogleRoute,
} from '../../types/external/routing.js';
import { makeUpstreamError, makeValidationError } from '../../utils/errors/provider-error.js';
import { withRetry } from '../../utils/retry/retry.js';

const PROVIDER = 'google-directions' as const;
const TIMEOUT_MS = 4_000;
const GOOGLE_DIRECTIONS_URL = 'https://maps.googleapis.com/maps/api/directions/json';

export interface GoogleDirectionsAdapterConfig {
  apiKey: string;
}

export class GoogleDirectionsAdapter implements IRoutingAdapter {
  readonly providerName = PROVIDER;

  private readonly apiKey: string;

  constructor(config: GoogleDirectionsAdapterConfig) {
    this.apiKey = config.apiKey;
  }

  async fetchRoutes(
    origin: LatLng,
    destination: LatLng,
    options: FetchRoutesOptions = {},
  ): Promise<NormalizedRoute[]> {
    const params: Record<string, string | number | boolean> = {
      origin: `${origin.lat},${origin.lng}`,
      destination: `${destination.lat},${destination.lng}`,
      key: this.apiKey,
      alternatives: options.alternatives ? 'true' : 'false',
    };

    if (options.via?.length) {
      params['waypoints'] = options.via.map((p) => `via:${p.lat},${p.lng}`).join('|');
    }

    if (options.profile === 'cycling') params['mode'] = 'bicycling';
    else if (options.profile === 'walking') params['mode'] = 'walking';
    else params['mode'] = 'driving';

    const { data } = await withRetry(() =>
      httpGet<GoogleDirectionsResponse>(PROVIDER, GOOGLE_DIRECTIONS_URL, {
        timeoutMs: TIMEOUT_MS,
        params,
      }),
    );

    if (data.status !== 'OK') {
      if (data.status === 'REQUEST_DENIED' || data.status === 'INVALID_REQUEST') {
        throw makeUpstreamError(PROVIDER, 400, data.status);
      }
      throw makeValidationError(PROVIDER, `Google returned status=${data.status}`);
    }

    if (!Array.isArray(data.routes) || data.routes.length === 0) {
      throw makeValidationError(PROVIDER, 'No routes in Google Directions response');
    }

    return data.routes.map((r) => this.normalizeRoute(r));
  }

  private normalizeRoute(raw: GoogleRoute): NormalizedRoute {
    const geometry = decodePolyline(raw.overview_polyline.points);
    const segments = this.normalizeSegments(raw);
    const totalDistance = raw.legs.reduce((s, l) => s + l.distance.value, 0);
    const totalDuration = raw.legs.reduce((s, l) => s + l.duration.value, 0);

    return {
      provider: PROVIDER,
      geometry,
      durationSeconds: totalDuration,
      distanceMeters: totalDistance,
      segments,
    };
  }

  private normalizeSegments(raw: GoogleRoute): NormalizedSegment[] {
    const segments: NormalizedSegment[] = [];
    let idx = 0;

    for (const leg of raw.legs) {
      for (const step of leg.steps) {
        segments.push(this.normalizeStep(step, idx++));
      }
    }

    return segments;
  }

  private normalizeStep(step: GoogleStep, index: number): NormalizedSegment {
    const coordinates = decodePolyline(step.polyline.points);

    return {
      index,
      coordinates,
      distanceMeters: step.distance.value,
      durationSeconds: step.duration.value,
      bearingDegrees: null,
      providerMeta: {
        startLocation: step.start_location,
        endLocation: step.end_location,
      },
    };
  }
}

export function createGoogleDirectionsAdapter(): GoogleDirectionsAdapter {
  const apiKey = process.env['GOOGLE_MAPS_API_KEY'];
  if (!apiKey) {
    throw new Error('[config] GOOGLE_MAPS_API_KEY is required for Google Directions adapter');
  }
  return new GoogleDirectionsAdapter({ apiKey });
}
