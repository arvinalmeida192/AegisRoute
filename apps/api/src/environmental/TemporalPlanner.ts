// =============================================================
// TemporalPlanner — per-segment arrival schedule for predictive scoring
// =============================================================

import type { RouteSegmentInternal, SegmentedRoute } from '../types/internal/index.js';
import { loadPredictionConfig } from '../config/prediction.js';

export interface SegmentTemporalPlan {
  segmentId: string;
  sequence: number;
  arrivalTime: Date;
  midpointTime: Date;
  offsetSeconds: number;
  /** True when midpoint exceeds forecast horizon */
  forecastClamped: boolean;
}

export interface RouteTemporalPlan {
  departureTime: Date;
  routeEndTime: Date;
  segments: SegmentTemporalPlan[];
  exceedsForecastHorizon: boolean;
}

export function planRouteTemporal(
  route: SegmentedRoute,
  departureTime: Date,
): RouteTemporalPlan {
  const config = loadPredictionConfig();
  const horizonMs = config.forecastHorizonH * 3600 * 1000;
  const horizonEnd = new Date(departureTime.getTime() + horizonMs);

  let offsetSeconds = 0;
  const segments: SegmentTemporalPlan[] = route.segments.map((seg) => {
    const arrivalTime = new Date(departureTime.getTime() + offsetSeconds * 1000);
    const midpointTime = new Date(arrivalTime.getTime() + (seg.durationS / 2) * 1000);
    const forecastClamped = midpointTime.getTime() > horizonEnd.getTime();

    const plan: SegmentTemporalPlan = {
      segmentId: seg.id,
      sequence: seg.sequence,
      arrivalTime,
      midpointTime,
      offsetSeconds,
      forecastClamped,
    };

    offsetSeconds += seg.durationS;
    return plan;
  });

  const routeEndTime = new Date(departureTime.getTime() + route.durationS * 1000);

  return {
    departureTime,
    routeEndTime,
    segments,
    exceedsForecastHorizon: routeEndTime.getTime() > horizonEnd.getTime(),
  };
}

export function planBySegmentId(
  plans: SegmentTemporalPlan[],
): Map<string, SegmentTemporalPlan> {
  return new Map(plans.map((p) => [p.segmentId, p]));
}

/** Centroid of segment geometry [lng, lat] */
export function segmentCentroid(seg: RouteSegmentInternal): { lat: number; lng: number } {
  const coords = seg.geometry.coordinates;
  if (coords.length === 0) return { lat: 0, lng: 0 };
  const sumLng = coords.reduce((s, c) => s + c[0], 0);
  const sumLat = coords.reduce((s, c) => s + c[1], 0);
  return { lng: sumLng / coords.length, lat: sumLat / coords.length };
}
