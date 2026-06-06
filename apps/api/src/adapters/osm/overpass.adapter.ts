// =============================================================
// Overpass API — trees, green cover, buildings for canopy/shadow (SDD §7.2)
// =============================================================

import { httpPost } from '../../lib/http/http-client.js';
import type { BoundingBox, LatLng } from '../../types/internal/index.js';
import { withRetry } from '../../utils/retry/retry.js';

const PROVIDER = 'overpass' as const;
const TIMEOUT_MS = 8_000;
const BBOX_CACHE_TTL_MS = 3_600_000;

interface BboxCacheEntry {
  features: OverpassFeatures;
  expiresAt: number;
}

const bboxCache = new Map<string, BboxCacheEntry>();

function bboxCacheKey(bbox: BoundingBox): string {
  const round = (n: number) => n.toFixed(4);
  return `${round(bbox.sw.lat)},${round(bbox.sw.lng)},${round(bbox.ne.lat)},${round(bbox.ne.lng)}`;
}

export interface TreePoint {
  lat: number;
  lng: number;
}

export interface GreenArea {
  id: number;
  /** Footprint ring as [lng, lat] pairs */
  polygon: [number, number][];
}

export interface BuildingFootprint {
  id: number;
  /** Axis-aligned bbox [south, west, north, east] */
  bbox: [number, number, number, number];
  heightM: number;
  /** Footprint ring [lng, lat] when Overpass returns geometry */
  polygon?: [number, number][];
}

export interface OverpassFeatures {
  trees: TreePoint[];
  buildings: BuildingFootprint[];
  greenAreas: GreenArea[];
}

interface OverpassGeometryNode {
  lat: number;
  lon: number;
}

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  bounds?: { minlat: number; minlon: number; maxlat: number; maxlon: number };
  geometry?: OverpassGeometryNode[];
}

interface OverpassResponse {
  elements: OverpassElement[];
}

function parseBuildingHeightM(tags?: Record<string, string>): number {
  const levels = tags?.['building:levels'];
  if (levels) {
    const n = parseFloat(levels);
    if (Number.isFinite(n) && n > 0) return n * 3;
  }
  const height = tags?.['height'];
  if (height) {
    const parsed = parseFloat(String(height).replace(/m$/i, '').trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 8;
}

function ringFromGeometry(geometry: OverpassGeometryNode[]): [number, number][] {
  return geometry.map((g) => [g.lon, g.lat] as [number, number]);
}

function bboxFromRing(ring: [number, number][]): [number, number, number, number] | null {
  if (ring.length === 0) return null;
  let minLat = 90;
  let minLng = 180;
  let maxLat = -90;
  let maxLng = -180;
  for (const [lng, lat] of ring) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  }
  return [minLat, minLng, maxLat, maxLng];
}

function isGreenWay(tags?: Record<string, string>): boolean {
  if (!tags) return false;
  const natural = tags['natural'] ?? '';
  const landuse = tags['landuse'] ?? '';
  const leisure = tags['leisure'] ?? '';
  return (
    natural === 'tree_row' ||
    /^(wood|forest)$/.test(natural) ||
    /^(forest|grass|meadow)$/.test(landuse) ||
    leisure === 'park'
  );
}

function isBuildingWay(tags?: Record<string, string>): boolean {
  return Boolean(tags?.['building']);
}

async function postOverpass(baseUrl: string, query: string): Promise<OverpassResponse> {
  const formBody = `data=${encodeURIComponent(query)}`;

  const tryFetch = async (url: string): Promise<OverpassResponse> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formBody,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
      return (await res.json()) as OverpassResponse;
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    const { data } = await httpPost<OverpassResponse>(PROVIDER, baseUrl, formBody, {
      timeoutMs: TIMEOUT_MS,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    return data;
  } catch {
    return tryFetch(baseUrl);
  }
}

function buildQuery(south: number, west: number, north: number, east: number): string {
  return `
    [out:json][timeout:25];
    (
      node["natural"="tree"](${south},${west},${north},${east});
      way["natural"="tree_row"](${south},${west},${north},${east});
      way["natural"~"wood|forest"](${south},${west},${north},${east});
      way["landuse"~"forest|grass|meadow"](${south},${west},${north},${east});
      way["leisure"="park"](${south},${west},${north},${east});
      way["building"](${south},${west},${north},${east});
      relation["building"](${south},${west},${north},${east});
    );
    out geom;
  `;
}

function parseElements(elements: OverpassElement[]): OverpassFeatures {
  const trees: TreePoint[] = [];
  const buildings: BuildingFootprint[] = [];
  const greenAreas: GreenArea[] = [];

  for (const el of elements) {
    if (el.type === 'node' && el.tags?.['natural'] === 'tree' && el.lat != null && el.lon != null) {
      trees.push({ lat: el.lat, lng: el.lon });
      continue;
    }

    if (el.type !== 'way' && el.type !== 'relation') continue;

    const ring = el.geometry?.length ? ringFromGeometry(el.geometry) : null;
    const bounds = el.bounds;
    const bbox: [number, number, number, number] | null = ring
      ? bboxFromRing(ring)
      : bounds
        ? [bounds.minlat, bounds.minlon, bounds.maxlat, bounds.maxlon]
        : null;

    if (!bbox) continue;

    if (isBuildingWay(el.tags)) {
      const building: BuildingFootprint = {
        id: el.id,
        bbox,
        heightM: parseBuildingHeightM(el.tags),
      };
      if (ring) building.polygon = ring;
      buildings.push(building);
    } else if (isGreenWay(el.tags) && ring && ring.length >= 3) {
      greenAreas.push({ id: el.id, polygon: ring });
    }
  }

  return { trees, buildings, greenAreas };
}

export class OverpassAdapter {
  private readonly baseUrl: string;
  private readonly fallbackUrl?: string;

  constructor(baseUrl?: string, fallbackUrl?: string) {
    this.baseUrl = (baseUrl ?? process.env['OVERPASS_API_URL'] ?? 'https://overpass-api.de/api/interpreter').replace(
      /\/$/,
      '',
    );
    const fb = fallbackUrl ?? process.env['OVERPASS_API_URL_FALLBACK'];
    if (fb) {
      this.fallbackUrl = fb.replace(/\/$/, '');
    }
  }

  async fetchFeatures(bbox: BoundingBox): Promise<OverpassFeatures> {
    const cacheKey = bboxCacheKey(bbox);
    const cached = bboxCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.features;
    }

    const south = bbox.sw.lat;
    const west = bbox.sw.lng;
    const north = bbox.ne.lat;
    const east = bbox.ne.lng;
    const query = buildQuery(south, west, north, east);

    let data: OverpassResponse;
    try {
      data = await withRetry(() => postOverpass(this.baseUrl, query));
    } catch (primaryErr) {
      if (!this.fallbackUrl) throw primaryErr;
      data = await withRetry(() => postOverpass(this.fallbackUrl!, query));
    }

    const result = parseElements(data.elements ?? []);
    bboxCache.set(cacheKey, { features: result, expiresAt: Date.now() + BBOX_CACHE_TTL_MS });
    return result;
  }
}

export function createOverpassAdapter(): OverpassAdapter {
  return new OverpassAdapter();
}

/** Expand bbox by metres (approximate). */
export function expandBBox(bbox: BoundingBox, metres: number): BoundingBox {
  const latDelta = metres / 111_320;
  const lngDelta = metres / (111_320 * Math.cos(((bbox.sw.lat + bbox.ne.lat) / 2) * (Math.PI / 180)));
  return {
    sw: { lat: bbox.sw.lat - latDelta, lng: bbox.sw.lng - lngDelta },
    ne: { lat: bbox.ne.lat + latDelta, lng: bbox.ne.lng + lngDelta },
  };
}

/** Haversine distance in metres between two points. */
export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
