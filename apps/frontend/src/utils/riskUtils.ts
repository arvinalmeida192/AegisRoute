import { FrsTier } from '@/types';

/** Tailwind text color class per FRS tier */
export function frsTierColor(tier: FrsTier): string {
  switch (tier) {
    case 'low':      return 'text-risk-low';
    case 'moderate': return 'text-risk-moderate';
    case 'high':     return 'text-risk-high';
    case 'critical': return 'text-risk-critical';
  }
}

/** Hex color string per FRS tier (for Leaflet polylines) */
export function frsTierHex(tier: FrsTier): string {
  switch (tier) {
    case 'low':      return '#22c55e';
    case 'moderate': return '#f59e0b';
    case 'high':     return '#f97316';
    case 'critical': return '#ef4444';
  }
}

/** Background Tailwind class per FRS tier */
export function frsTierBg(tier: FrsTier): string {
  switch (tier) {
    case 'low':      return 'bg-risk-low/20';
    case 'moderate': return 'bg-risk-moderate/20';
    case 'high':     return 'bg-risk-high/20';
    case 'critical': return 'bg-risk-critical/20';
  }
}

/** Badge bg Tailwind class per FRS tier */
export function frsTierBadge(tier: FrsTier): string {
  switch (tier) {
    case 'low':      return 'bg-risk-low/20 text-risk-low border-risk-low/30';
    case 'moderate': return 'bg-risk-moderate/20 text-risk-moderate border-risk-moderate/30';
    case 'high':     return 'bg-risk-high/20 text-risk-high border-risk-high/30';
    case 'critical': return 'bg-risk-critical/20 text-risk-critical border-risk-critical/30';
  }
}

/** Format seconds → "Xm" or "Xh Ym" */
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Format metres → "X.X km" or "X m" */
export function formatDistance(metres: number): string {
  if (metres >= 1000) return `${(metres / 1000).toFixed(1)} km`;
  return `${Math.round(metres)} m`;
}

/** Convert GeoJSON [lng, lat] to Leaflet [lat, lng] */
export function geoJsonToLeaflet(coords: [number, number][]): [number, number][] {
  return coords.map(([lng, lat]) => [lat, lng]);
}

/** Clamp value to [0, 1] */
export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** Resolve SDD FRS 0–100 from segment (supports transition payloads) */
export function frsDisplay100(seg: { frs: number; frs_normalized?: number }): number {
  if (seg.frs > 1) return seg.frs;
  if (seg.frs_normalized != null) return seg.frs_normalized * 100;
  return seg.frs * 100;
}

/** Resolve normalized FRS 0–1 from segment */
export function frsNormalized(seg: { frs: number; frs_normalized?: number }): number {
  if (seg.frs_normalized != null) return seg.frs_normalized;
  if (seg.frs > 1) return seg.frs / 100;
  return seg.frs;
}

/** Resolve SS 0–100 from segment */
export function ssDisplay100(seg: { ss: number; ss_normalized?: number }): number {
  if (seg.ss > 1) return seg.ss;
  if (seg.ss_normalized != null) return seg.ss_normalized * 100;
  return seg.ss * 100;
}

/** Shade score opacity helper (higher SS = more opaque green shade) */
export function ssToOpacity(ss: number): number {
  const norm = ss > 1 ? ss / 100 : ss;
  return 0.15 + clamp01(norm) * 0.35;
}
