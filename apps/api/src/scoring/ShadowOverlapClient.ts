// HTTP client for Python sidecar building shadow overlap

import { loadScoringConfig } from '../config/scoring.js';
import type { BuildingFootprint } from '../adapters/osm/overpass.adapter.js';
import type { RouteSegmentInternal } from '../types/internal/index.js';
import { getSunAngles } from '../environmental/shadowAnalysis.js';

export interface ShadowOverlapResult {
  segmentId: string;
  shadowPct: number;
}

export class ShadowOverlapClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly enabled: boolean;

  constructor(config = loadScoringConfig()) {
    this.baseUrl = config.baseUrl;
    this.timeoutMs = config.timeoutMs;
    this.enabled = config.enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async computeShadowPct(
    segment: RouteSegmentInternal,
    buildings: BuildingFootprint[],
    datetime: Date,
    sunAngles?: { altitudeDeg: number; azimuthDeg: number },
  ): Promise<number | null> {
    if (!this.enabled || buildings.length === 0) return null;

    const angles = sunAngles ?? getSunAngles(segment, datetime);
    if (angles.altitudeDeg <= 5) return 100;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/v1/spatial/shadow-overlap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segment_id: segment.id,
          coordinates: segment.geometry.coordinates,
          buildings: buildings.map((b) => ({
            bbox: b.bbox,
            height_m: b.heightM,
            polygon: b.polygon,
          })),
          sun_altitude_deg: angles.altitudeDeg,
          sun_azimuth_deg: angles.azimuthDeg,
        }),
        signal: controller.signal,
      });

      if (!res.ok) return null;
      const data = (await res.json()) as { shadow_pct: number };
      return data.shadow_pct;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createShadowOverlapClient(): ShadowOverlapClient {
  return new ShadowOverlapClient();
}
