// =============================================================
// apps/api/src/scoring/FRSClient.ts
// AegisRoute — FRS (Flood Risk Score) engine client
//
// Orchestration interface only.
// Full formula implementation deferred to Phase 2 Part C / scoring sidecar.
//
// FRS value range: [0, 1]
//   0 = no flood risk   1 = critical flood risk
// =============================================================

import type { FrsScore, FrsTier, LatLng } from '../types/internal/index.js';

// -------------------------------------------------------------
// Request / response contracts
// -------------------------------------------------------------

export interface FRSRequest {
  segmentId:   string;
  coordinates: [number, number][]; // [lng, lat] pairs
  centroid:    LatLng;
  datetime:    Date;
  rainfallContext?: {
    forecastMmHr: number;
    accumulatedMm: number;
    nowMmHr?: number;
  };
  floodOverlapPct?: number;
  elevationDeltaM?: number;
  lengthM?: number;
  antecedentSaturation?: number;
  precipitationProbabilityPct?: number;
}

export interface FRSResponse {
  segmentId:  string;
  score:      FrsScore;
  fromCache:  boolean;
  latencyMs:  number;
  degraded?:  boolean;
  degradedReason?: string;
}

// -------------------------------------------------------------
// Client interface
// -------------------------------------------------------------

/**
 * Contract for all FRS engine implementations.
 * Phase 2B: stub implementation with safe placeholder scores.
 * Phase 3: replaced by sidecar HTTP client.
 */
export interface IFRSClient {
  score(request: FRSRequest): Promise<FRSResponse>;
  scoreBatch(requests: FRSRequest[]): Promise<FRSResponse[]>;
}

// -------------------------------------------------------------
// Tier classification helper
// -------------------------------------------------------------

/** Classifies a raw FRS value [0,1] into a tier (Phase 3 thresholds). */
export function classifyFrsTier(value: number): FrsTier {
  const pct = value * 100;
  if (pct <= 30) return 'low';
  if (pct <= 60) return 'moderate';
  if (pct <= 80) return 'high';
  return 'critical';
}

// -------------------------------------------------------------
// Stub implementation (Phase 2B placeholder)
// -------------------------------------------------------------

/**
 * StubFRSClient — returns safe placeholder scores.
 * All segments score 0.1 (low risk) with zero latency.
 * Replaced by the HTTP sidecar client in Phase 3.
 */
export class StubFRSClient implements IFRSClient {
  async score(request: FRSRequest): Promise<FRSResponse> {
    const value = 0.1;
    const now   = new Date();
    return {
      segmentId: request.segmentId,
      fromCache: false,
      latencyMs: 0,
      score: {
        value,
        tier:       classifyFrsTier(value),
        computedAt: now,
      },
    };
  }

  async scoreBatch(requests: FRSRequest[]): Promise<FRSResponse[]> {
    return Promise.all(requests.map((r) => this.score(r)));
  }
}
