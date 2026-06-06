// =============================================================
// apps/api/src/scoring/HttpSSClient.ts
// AegisRoute — HTTP client for Python SS scoring sidecar
// =============================================================

import { loadScoringConfig } from '../config/scoring.js';
import type { SsScore } from '../types/internal/index.js';
import { ResilientSSClient } from './ResilientSSClient.js';
import type { SSRequest, SSResponse, ISSClient } from './SSClient.js';

interface SidecarSSResponse {
  segment_id: string;
  ss_0_100: number;
  ss_normalized: number;
  canopy_pct: number;
  building_shadow_pct: number;
  from_cache: boolean;
  latency_ms: number;
}

export class HttpSSClient implements ISSClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config = loadScoringConfig()) {
    this.baseUrl = config.baseUrl;
    this.timeoutMs = config.timeoutMs;
  }

  async score(request: SSRequest): Promise<SSResponse> {
    const results = await this.scoreBatch([request]);
    return results[0]!;
  }

  async scoreBatch(requests: SSRequest[]): Promise<SSResponse[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/v1/ss/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: requests.map((r) => ({
            segment_id: r.segmentId,
            coordinates: r.coordinates,
            centroid: r.centroid,
            datetime: r.datetime.toISOString(),
            canopy_pct: r.canopyPct ?? 0,
            building_shadow_pct: r.buildingShadowPct ?? 0,
            structure_density: r.structureDensity ?? 0,
            structure_adjacent_pct: r.structureAdjacentPct ?? 0,
            building_count: r.buildingCount ?? 0,
            sun_altitude_deg: r.sunAltitudeDeg ?? 45,
          })),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`SS sidecar error: HTTP ${res.status}`);
      }

      const data = (await res.json()) as SidecarSSResponse[];
      return data.map((item) => this.toResponse(item));
    } finally {
      clearTimeout(timer);
    }
  }

  private toResponse(item: SidecarSSResponse): SSResponse {
    const score: SsScore = {
      value: item.ss_normalized,
      value100: item.ss_0_100,
      canopyPct: item.canopy_pct,
      shadowPct: item.building_shadow_pct,
      computedAt: new Date(),
    };
    return {
      segmentId: item.segment_id,
      score,
      fromCache: item.from_cache,
      latencyMs: item.latency_ms,
    };
  }
}

export function createSSClient(): ISSClient {
  return new ResilientSSClient();
}
