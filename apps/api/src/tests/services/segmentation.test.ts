// =============================================================
// apps/api/src/tests/services/segmentation.test.ts
// AegisRoute — Phase 2B segmentation + geometry tests
// =============================================================

import { describe, it, expect } from 'vitest';
import { segmentRoute } from '../../segmentation/segmentRoute.js';
import {
  haversineDistance,
  bearing,
  lineStringLengthM,
  boundingBoxOf,
  assertValidLineString,
  normaliseToLineString,
  interpolateAt,
} from '../../geometry/geoUtils.js';
import { AegisError } from '../../types/internal/index.js';
import type { GeoLineString } from '../../types/internal/index.js';

// ---- Fixtures -----------------------------------------------

/** ~1 km straight line in Mumbai */
const MUMBAI_LINE: GeoLineString = {
  type: 'LineString',
  coordinates: [
    [72.8777, 19.0760],
    [72.8800, 19.0800],
    [72.8830, 19.0840],
    [72.8860, 19.0880],
    [72.8890, 19.0920],
    [72.8920, 19.0960],
    [72.8950, 19.1000],
    [72.8980, 19.1040],
    [72.9010, 19.1080],
    [72.9040, 19.1120],
  ],
};

const ROUTE_ID = 'test-route-001';

// ---- haversineDistance --------------------------------------

describe('haversineDistance', () => {
  it('returns 0 for identical points', () => {
    expect(haversineDistance({ lat: 0, lng: 0 }, { lat: 0, lng: 0 })).toBe(0);
  });

  it('approximates equatorial degree as ~111 km', () => {
    const d = haversineDistance({ lat: 0, lng: 0 }, { lat: 0, lng: 1 });
    expect(d).toBeGreaterThan(110_000);
    expect(d).toBeLessThan(112_000);
  });

  it('is symmetric', () => {
    const a = { lat: 19.076, lng: 72.877 };
    const b = { lat: 19.112, lng: 72.904 };
    expect(haversineDistance(a, b)).toBeCloseTo(haversineDistance(b, a), 5);
  });
});

// ---- bearing ------------------------------------------------

describe('bearing', () => {
  it('north is 0', () => {
    const b = bearing({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(b).toBeCloseTo(0, 0);
  });

  it('east is 90', () => {
    const b = bearing({ lat: 0, lng: 0 }, { lat: 0, lng: 1 });
    expect(b).toBeCloseTo(90, 0);
  });

  it('south is 180', () => {
    const b = bearing({ lat: 1, lng: 0 }, { lat: 0, lng: 0 });
    expect(b).toBeCloseTo(180, 0);
  });

  it('result is in [0, 360)', () => {
    const b = bearing({ lat: 19, lng: 73 }, { lat: 18, lng: 72 });
    expect(b).toBeGreaterThanOrEqual(0);
    expect(b).toBeLessThan(360);
  });
});

// ---- lineStringLengthM --------------------------------------

describe('lineStringLengthM', () => {
  it('single segment ~100 m', () => {
    const line: GeoLineString = {
      type: 'LineString',
      coordinates: [
        [72.877, 19.076],
        [72.877, 19.0769], // ~100 m north
      ],
    };
    const len = lineStringLengthM(line);
    expect(len).toBeGreaterThan(80);
    expect(len).toBeLessThan(120);
  });

  it('two-point identical coords returns 0', () => {
    const line: GeoLineString = {
      type: 'LineString',
      coordinates: [[0, 0], [0, 0]],
    };
    expect(lineStringLengthM(line)).toBe(0);
  });
});

// ---- assertValidLineString ----------------------------------

describe('assertValidLineString', () => {
  it('throws on single-point linestring', () => {
    expect(() =>
      assertValidLineString({ type: 'LineString', coordinates: [[0, 0]] })
    ).toThrow(AegisError);
  });

  it('throws on wrong type', () => {
    expect(() =>
      assertValidLineString({ type: 'Point' as 'LineString', coordinates: [[0, 0], [1, 1]] })
    ).toThrow(AegisError);
  });

  it('accepts valid linestring', () => {
    expect(() => assertValidLineString(MUMBAI_LINE)).not.toThrow();
  });

  it('throws on out-of-range lat', () => {
    expect(() =>
      assertValidLineString({ type: 'LineString', coordinates: [[0, 91], [1, 0]] })
    ).toThrow(AegisError);
  });
});

// ---- boundingBoxOf ------------------------------------------

describe('boundingBoxOf', () => {
  it('sw < ne', () => {
    const bb = boundingBoxOf(MUMBAI_LINE);
    expect(bb.sw.lat).toBeLessThan(bb.ne.lat);
    expect(bb.sw.lng).toBeLessThan(bb.ne.lng);
  });
});

// ---- normaliseToLineString ----------------------------------

describe('normaliseToLineString', () => {
  it('accepts [lng, lat] array pairs', () => {
    const result = normaliseToLineString([[72.8, 19.0], [72.9, 19.1]]);
    expect(result.type).toBe('LineString');
    expect(result.coordinates[0]).toEqual([72.8, 19.0]);
  });

  it('accepts {lat, lng} objects', () => {
    const result = normaliseToLineString([
      { lat: 19.0, lng: 72.8 },
      { lat: 19.1, lng: 72.9 },
    ]);
    expect(result.coordinates[0]).toEqual([72.8, 19.0]);
  });
});

// ---- interpolateAt ------------------------------------------

describe('interpolateAt', () => {
  it('returns null beyond total length', () => {
    const line: GeoLineString = { type: 'LineString', coordinates: [[0, 0], [0.001, 0]] };
    expect(interpolateAt(line, 1_000_000)).toBeNull();
  });

  it('returns start coords at distM=0', () => {
    const line: GeoLineString = { type: 'LineString', coordinates: [[72.877, 19.076], [72.9, 19.1]] };
    const pt = interpolateAt(line, 0);
    expect(pt).not.toBeNull();
    expect(pt![0]).toBeCloseTo(72.877, 3);
  });
});

// ---- segmentRoute -------------------------------------------

describe('segmentRoute', () => {
  it('produces segments for a valid route', () => {
    const segs = segmentRoute(MUMBAI_LINE, ROUTE_ID, 600);
    expect(segs.length).toBeGreaterThan(0);
  });

  it('segments are zero-based sequential', () => {
    const segs = segmentRoute(MUMBAI_LINE, ROUTE_ID, 600);
    segs.forEach((s, i) => expect(s.sequence).toBe(i));
  });

  it('all segments have positive length', () => {
    const segs = segmentRoute(MUMBAI_LINE, ROUTE_ID, 600);
    segs.forEach((s) => expect(s.lengthM).toBeGreaterThan(0));
  });

  it('segment durations sum approximately to total', () => {
    const totalDurS = 600;
    const segs = segmentRoute(MUMBAI_LINE, ROUTE_ID, totalDurS);
    const sumDur = segs.reduce((s, seg) => s + seg.durationS, 0);
    expect(sumDur).toBeCloseTo(totalDurS, 0);
  });

  it('is deterministic', () => {
    const a = segmentRoute(MUMBAI_LINE, ROUTE_ID, 600);
    const b = segmentRoute(MUMBAI_LINE, ROUTE_ID, 600);
    expect(a.map((s) => s.id)).toEqual(b.map((s) => s.id));
  });

  it('segment IDs are unique', () => {
    const segs = segmentRoute(MUMBAI_LINE, ROUTE_ID, 600);
    const ids = new Set(segs.map((s) => s.id));
    expect(ids.size).toBe(segs.length);
  });

  it('bearing is in [0, 360)', () => {
    const segs = segmentRoute(MUMBAI_LINE, ROUTE_ID, 600);
    segs.forEach((s) => {
      expect(s.bearingDeg).toBeGreaterThanOrEqual(0);
      expect(s.bearingDeg).toBeLessThan(360);
    });
  });

  it('throws on zero-length route', () => {
    const zeroLine: GeoLineString = {
      type: 'LineString',
      coordinates: [[72.877, 19.076], [72.877, 19.076]],
    };
    expect(() => segmentRoute(zeroLine, ROUTE_ID, 600)).toThrow(AegisError);
  });

  it('throws on invalid geometry', () => {
    expect(() =>
      segmentRoute({ type: 'LineString', coordinates: [[999, 0], [0, 0]] }, ROUTE_ID, 600)
    ).toThrow(AegisError);
  });
});
