// =============================================================
// apps/api/src/scoring/SSClient.ts
// AegisRoute — SS (Shade Score) engine client
//
// Orchestration interface only.
// Full formula implementation deferred to Phase 2 Part C / scoring sidecar.
//
// SS value range: [0, 1]
//   0 = fully exposed (hot)   1 = fully shaded (cool)
// =============================================================

import type { SsScore, LatLng } from '../types/internal/index.js';

// -------------------------------------------------------------
// Request / response contracts
// -------------------------------------------------------------

export interface SSRequest {
  segmentId:   string;
  coordinates: [number, number][]; // [lng, lat] pairs
  centroid:    LatLng;
  datetime:    Date;
  canopyPct?: number;
  buildingShadowPct?: number;
  structureDensity?: number;
  structureAdjacentPct?: number;
  buildingCount?: number;
  sunAltitudeDeg?: number;
}

export interface SSResponse {
  segmentId: string;
  score:     SsScore;
  fromCache: boolean;
  latencyMs: number;
  degraded?: boolean;
  degradedReason?: string;
}

// -------------------------------------------------------------
// Client interface
// -------------------------------------------------------------

/**
 * Contract for all SS engine implementations.
 * Phase 2B: stub implementation with placeholder scores.
 * Phase 3: replaced by sidecar HTTP client.
 */
export interface ISSClient {
  score(request: SSRequest): Promise<SSResponse>;
  scoreBatch(requests: SSRequest[]): Promise<SSResponse[]>;
}

// -------------------------------------------------------------
// Stub implementation (Phase 2B placeholder)
// -------------------------------------------------------------

/**
 * StubSSClient — returns neutral placeholder scores.
 * All segments score 0.5 (moderate shade).
 * Replaced by the HTTP sidecar client in Phase 3.
 */
export class StubSSClient implements ISSClient {
  async score(request: SSRequest): Promise<SSResponse> {
    const now = new Date();
    return {
      segmentId: request.segmentId,
      fromCache: false,
      latencyMs: 0,
      score: {
        value:      0.5,
        canopyPct:  50,
        shadowPct:  50,
        computedAt: now,
      },
    };
  }

  async scoreBatch(requests: SSRequest[]): Promise<SSResponse[]> {
    return Promise.all(requests.map((r) => this.score(r)));
  }
}
