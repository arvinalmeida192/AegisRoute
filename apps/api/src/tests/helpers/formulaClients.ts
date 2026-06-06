import { classifyFrsTier, type FRSRequest, type FRSResponse, type IFRSClient } from '../../scoring/FRSClient.js';
import { type ISSClient, type SSRequest, type SSResponse } from '../../scoring/SSClient.js';
import { loadPredictionConfig } from '../../config/prediction.js';

function slopeScore(elevationDeltaM: number, lengthM: number): number {
  return Math.min(100, Math.abs(elevationDeltaM) / Math.max(lengthM, 1) * 1000);
}

function predictiveFrs(req: FRSRequest): { pred: number; now: number; escalation: boolean } {
  const rainfall = req.rainfallContext?.forecastMmHr ?? 0;
  const rainfallNow = req.rainfallContext?.nowMmHr ?? rainfall;
  const overlap = (req.floodOverlapPct ?? 0) / 100;
  const slope = slopeScore(req.elevationDeltaM ?? 0, req.lengthM ?? 1);
  const kSat = loadPredictionConfig().floodSaturationBoost;
  const sat = req.antecedentSaturation ?? 0;
  const fEff = Math.min(1, overlap * (1 + kSat * sat));

  const predRaw = 0.4 * rainfall + 0.4 * fEff * 100 + 0.2 * slope;
  const nowRaw = 0.4 * rainfallNow + 0.4 * overlap * 100 + 0.2 * slope;
  const pred = Math.min(1, predRaw / 100);
  const now = Math.min(1, nowRaw / 100);
  const threshold = loadPredictionConfig().frsEscalationThreshold;
  const escalation = (pred * 100 - now * 100) > threshold && overlap > 0.2;

  return { pred, now, escalation };
}

export class FormulaFRSClient implements IFRSClient {
  async scoreBatch(requests: FRSRequest[]): Promise<FRSResponse[]> {
    return requests.map((r) => {
      const { pred, now, escalation } = predictiveFrs(r);
      return {
        segmentId: r.segmentId,
        score: {
          value: pred,
          tier: classifyFrsTier(pred),
          frsNow: now,
          escalationLikely: escalation,
          computedAt: new Date(),
        },
        fromCache: false,
        latencyMs: 1,
      };
    });
  }

  score(r: FRSRequest): Promise<FRSResponse> {
    return this.scoreBatch([r]).then((x) => x[0]!);
  }
}

const W_CANOPY = 0.45;
const W_BUILDING = 0.55;
const STRUCT_SHADOW_CAP = 85;

function effectiveBuildingShadowPct(shadow: number, dStruct: number, alt: number): number {
  if (alt <= 5) return 100;
  const bStruct = Math.min(STRUCT_SHADOW_CAP, dStruct * 100 * 0.85);
  return Math.max(shadow, bStruct);
}

export class FormulaSSClient implements ISSClient {
  async scoreBatch(requests: SSRequest[]): Promise<SSResponse[]> {
    return requests.map((r) => {
      const alt = r.sunAltitudeDeg ?? 45;
      const canopy = r.canopyPct ?? 0;
      const dStruct = r.structureDensity ?? 0;
      const adjacent = r.structureAdjacentPct ?? 0;
      const shadow = Math.max(
        effectiveBuildingShadowPct(r.buildingShadowPct ?? 0, dStruct, alt),
        alt <= 5 ? 100 : adjacent,
      );
      const ss100 = W_CANOPY * canopy + W_BUILDING * shadow;
      const value = Math.min(1, ss100 / 100);
      return {
        segmentId: r.segmentId,
        score: {
          value,
          value100: ss100,
          canopyPct: r.canopyPct ?? 0,
          shadowPct: shadow,
          computedAt: new Date(),
        },
        fromCache: false,
        latencyMs: 1,
      };
    });
  }

  score(r: SSRequest): Promise<SSResponse> {
    return this.scoreBatch([r]).then((x) => x[0]!);
  }
}
