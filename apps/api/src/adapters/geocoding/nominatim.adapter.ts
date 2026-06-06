// =============================================================
// apps/api/src/adapters/geocoding/nominatim.adapter.ts
// AegisRoute — Nominatim geocoding adapter
//
// API: https://nominatim.openstreetmap.org
// Env vars required:
//   NOMINATIM_BASE_URL  (default: https://nominatim.openstreetmap.org)
// =============================================================

import { httpGet } from '../../lib/http/http-client.js';
import type { IGeocodingAdapter } from '../../providers/geocoding/geocoding-provider.interface.js';
import type { LatLng } from '../../types/external/routing.js';
import type {
  NormalizedGeocodingResult,
  NominatimResult,
} from '../../types/external/geocoding.js';
import { makeValidationError } from '../../utils/errors/provider-error.js';
import { withRetry } from '../../utils/retry/retry.js';

const PROVIDER = 'nominatim' as const;
const DEFAULT_TIMEOUT_MS = 5_000;
const DEFAULT_BASE_URL = 'https://nominatim.openstreetmap.org';

export interface NominatimAdapterConfig {
  baseUrl: string;
  timeoutMs: number;
  countryCodes?: string;
}

export class NominatimAdapter implements IGeocodingAdapter {
  readonly providerName = PROVIDER;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly countryCodes?: string;

  constructor(config: NominatimAdapterConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.timeoutMs = config.timeoutMs;
    if (config.countryCodes) {
      this.countryCodes = config.countryCodes;
    }
  }

  async forwardGeocode(query: string): Promise<NormalizedGeocodingResult[]> {
    const url = `${this.baseUrl}/search`;
    const params: Record<string, string> = {
      q: query,
      format: 'json',
      limit: '5',
      addressdetails: '0',
    };
    if (this.countryCodes) {
      params['countrycodes'] = this.countryCodes;
    }

    const { data } = await withRetry(
      () => httpGet<NominatimResult[]>(PROVIDER, url, { timeoutMs: this.timeoutMs, params }),
      { maxAttempts: 1 },
    );

    if (!Array.isArray(data)) {
      throw makeValidationError(PROVIDER, 'Expected array from Nominatim /search');
    }

    return data.map((r) => this.normalizeResult(r));
  }

  async reverseGeocode(location: LatLng): Promise<NormalizedGeocodingResult> {
    const url = `${this.baseUrl}/reverse`;
    const params = {
      lat: location.lat,
      lon: location.lng,
      format: 'json',
    };

    const { data } = await withRetry(() =>
      httpGet<NominatimResult>(PROVIDER, url, { timeoutMs: this.timeoutMs, params }),
    );

    if (!data?.display_name) {
      throw makeValidationError(PROVIDER, 'Missing display_name in Nominatim /reverse response');
    }

    return this.normalizeResult(data);
  }

  // =============================================================
  // Normalization
  // =============================================================

  private normalizeResult(raw: NominatimResult): NormalizedGeocodingResult {
    const result: NormalizedGeocodingResult = {
      displayName: raw.display_name,
      coordinates: { lat: parseFloat(raw.lat), lng: parseFloat(raw.lon) },
      provider: PROVIDER,
    };

    if (Array.isArray(raw.boundingbox) && raw.boundingbox.length === 4) {
      result.boundingBox = [
        parseFloat(raw.boundingbox[0]!),
        parseFloat(raw.boundingbox[1]!),
        parseFloat(raw.boundingbox[2]!),
        parseFloat(raw.boundingbox[3]!),
      ];
    }

    return result;
  }
}

export function createNominatimAdapter(): NominatimAdapter {
  const baseUrl = process.env['NOMINATIM_BASE_URL'] ?? DEFAULT_BASE_URL;
  const timeoutMs = parseInt(process.env['NOMINATIM_TIMEOUT_MS'] ?? String(DEFAULT_TIMEOUT_MS), 10);
  const countryCodes = process.env['NOMINATIM_COUNTRY_CODES']?.trim();
  return countryCodes
    ? new NominatimAdapter({ baseUrl, timeoutMs, countryCodes })
    : new NominatimAdapter({ baseUrl, timeoutMs });
}
