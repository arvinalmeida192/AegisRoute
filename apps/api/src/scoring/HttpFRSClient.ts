// =============================================================
// apps/api/src/scoring/HttpFRSClient.ts
// AegisRoute — HTTP client for Python FRS scoring sidecar
// =============================================================

import { loadScoringConfig } from '../config/scoring.js';
import type { FrsScore, FrsTier } from '../types/internal/index.js';
import { ResilientFRSClient } from './ResilientFRSClient.js';
import type { FRSRequest, FRSResponse, IFRSClient } from './FRSClient.js';

interface SidecarFRSResponse {
  segment_id: string;
  frs_0_100: number;
  frs_normalized: number;
  frs_now_0_100: number;
  frs_now_normalized: number;
  escalation_likely: boolean;
  tier: string;
  from_cache: boolean;
  latency_ms: number;
  rainfall_mm_hr: number;
  flood_overlap_pct: number;
}

export class HttpFRSClient implements IFRSClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config = loadScoringConfig()) {
    this.baseUrl = config.baseUrl;
    this.timeoutMs = config.timeoutMs;
  }

  async score(request: FRSRequest): Promise<FRSResponse> {
    const results = await this.scoreBatch([request]);
    return results[0]!;
  }

  async scoreBatch(requests: FRSRequest[]): Promise<FRSResponse[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/v1/frs/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: requests.map((r) => ({
            segment_id: r.segmentId,
            coordinates: r.coordinates,
            centroid: r.centroid,
            datetime: r.datetime.toISOString(),
            rainfall_mm_hr: r.rainfallContext?.forecastMmHr ?? 0,
            rainfall_now_mm_hr: r.rainfallContext?.nowMmHr ?? r.rainfallContext?.forecastMmHr ?? 0,
            flood_overlap_ratio: (r.floodOverlapPct ?? 0) / 100,
            elevation_delta_m: r.elevationDeltaM ?? 0,
            length_m: r.lengthM ?? 1,
            antecedent_saturation: r.antecedentSaturation ?? 0,
            precipitation_probability_pct: r.precipitationProbabilityPct ?? 0,
          })),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`FRS sidecar error: HTTP ${res.status}`);
      }

      const data = (await res.json()) as SidecarFRSResponse[];
      return data.map((item) => this.toResponse(item));
    } finally {
      clearTimeout(timer);
    }
  }

  private toResponse(item: SidecarFRSResponse): FRSResponse {
    const score: FrsScore = {
      value: item.frs_normalized,
      tier: item.tier as FrsTier,
      frsNow: item.frs_now_normalized,
      escalationLikely: item.escalation_likely,
      rainfallMmHr: item.rainfall_mm_hr,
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

export function createFRSClient(): IFRSClient {
  return new ResilientFRSClient();
}
