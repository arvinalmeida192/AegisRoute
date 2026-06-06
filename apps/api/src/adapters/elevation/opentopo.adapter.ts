// =============================================================
// OpenTopoData elevation adapter (ASTER/SRTM)
// =============================================================

import { httpGet } from '../../lib/http/http-client.js';
import type { LatLng } from '../../types/internal/index.js';
import { withRetry } from '../../utils/retry/retry.js';

const PROVIDER = 'opentopodata' as const;
const TIMEOUT_MS = 4_000;
const DATASET = 'aster30m';

export interface ElevationSample {
  lat: number;
  lng: number;
  elevationM: number;
}

interface OpenTopoResponse {
  results: Array<{
    elevation: number | null;
    location: { lat: number; lng: number };
  }>;
  status: string;
}

export class OpenTopoAdapter {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = (baseUrl ?? process.env['OPENTOPO_API_URL'] ?? 'https://api.opentopodata.org/v1').replace(/\/$/, '');
  }

  /** Batch elevation lookup (max ~100 points per request). */
  async fetchElevations(locations: LatLng[]): Promise<ElevationSample[]> {
    if (locations.length === 0) return [];

    const results: ElevationSample[] = [];
    const batchSize = 50;

    for (let i = 0; i < locations.length; i += batchSize) {
      const batch = locations.slice(i, i + batchSize);
      const locParam = batch.map((p) => `${p.lat},${p.lng}`).join('|');
      const url = `${this.baseUrl}/${DATASET}`;

      const { data } = await withRetry(() =>
        httpGet<OpenTopoResponse>(PROVIDER, url, {
          timeoutMs: TIMEOUT_MS,
          params: { locations: locParam },
        }),
      );

      if (data.status !== 'OK' || !Array.isArray(data.results)) {
        throw new Error(`OpenTopoData returned status=${data.status}`);
      }

      for (const row of data.results) {
        results.push({
          lat: row.location.lat,
          lng: row.location.lng,
          elevationM: row.elevation ?? 0,
        });
      }
    }

    return results;
  }
}

export function createOpenTopoAdapter(): OpenTopoAdapter {
  return new OpenTopoAdapter();
}
