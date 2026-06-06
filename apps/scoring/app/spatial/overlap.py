"""Spatial overlap helpers for flood-zone intersection and building shadows."""

from __future__ import annotations

import math

from shapely.geometry import LineString, Point, Polygon, shape
from shapely.geometry.base import BaseGeometry


def flood_overlap_ratio(segment_coords: list[list[float]], zone_geojson: dict) -> float:
    """
    Compute flood-zone overlap ratio for a segment LineString.
    Coordinates are [lng, lat] pairs.
    Returns 0–1 ratio.
    """
    if len(segment_coords) < 2:
        return 0.0

    segment = LineString([(c[0], c[1]) for c in segment_coords])
    zone_geom: BaseGeometry = shape(zone_geojson)

    if segment.length == 0 or zone_geom.is_empty:
        return 0.0

    try:
        intersection = segment.intersection(zone_geom)
        if intersection.is_empty:
            return 0.0
        return min(1.0, intersection.length / segment.length)
    except Exception:
        return 0.0


def slope_drain_score(elevation_delta_m: float, length_m: float) -> float:
    """Drainage score 0–100 based on slope (higher slope = better drainage)."""
    if length_m <= 0:
        return 50.0
    slope_pct = abs(elevation_delta_m) / length_m * 100
    return min(100.0, slope_pct * 10)


def _footprint_polygon(building: dict) -> Polygon | None:
    polygon = building.get("polygon")
    if polygon and len(polygon) >= 3:
        try:
            return Polygon([(p[0], p[1]) for p in polygon])
        except Exception:
            pass

    bbox = building.get("bbox") or []
    if len(bbox) != 4:
        return None
    south, west, north, east = bbox
    return Polygon([(west, south), (east, south), (east, north), (west, north)])


def _shadow_polygon(
    footprint: Polygon,
    height_m: float,
    altitude_deg: float,
    azimuth_deg: float,
) -> Polygon | None:
    if altitude_deg <= 5 or height_m <= 0:
        return None

    minx, miny, maxx, maxy = footprint.bounds
    shadow_len_m = min(120.0, height_m / math.tan(math.radians(altitude_deg)))
    shadow_dir_rad = math.radians((azimuth_deg + 180) % 360)
    lat_mid = (miny + maxy) / 2
    lat_delta = (math.cos(shadow_dir_rad) * shadow_len_m) / 111_320
    lng_delta = (math.sin(shadow_dir_rad) * shadow_len_m) / (
        111_320 * max(0.01, math.cos(math.radians(lat_mid)))
    )

    shadow = Polygon(
        [
            (minx, miny),
            (maxx, miny),
            (maxx + lng_delta, miny + lat_delta),
            (minx + lng_delta, maxy + lat_delta),
        ]
    )
    return footprint.union(shadow)


def building_shadow_overlap(
    segment_coords: list[list[float]],
    buildings: list[dict],
    altitude_deg: float,
    azimuth_deg: float,
) -> float:
    """
    Fraction of segment length shaded by building footprints + projected shadows.
    buildings: [{ "bbox": [south, west, north, east], "height_m": float, "polygon": [[lng,lat],...]? }]
    Returns 0–100 percent.
    """
    if len(segment_coords) < 2 or not buildings:
        return 0.0

    segment = LineString([(c[0], c[1]) for c in segment_coords])
    if segment.length == 0:
        return 0.0

    shaded_len = 0.0
    sample_count = max(8, int(segment.length * 111_320 / 10))
    for i in range(sample_count + 1):
        t = i / sample_count
        pt = segment.interpolate(t, normalized=True)
        point = Point(pt.x, pt.y)
        for b in buildings:
            footprint = _footprint_polygon(b)
            if footprint is None:
                continue
            height_m = float(b.get("height_m") or 12)
            if footprint.contains(point):
                shaded_len += segment.length / sample_count
                break
            shadow = _shadow_polygon(footprint, height_m, altitude_deg, azimuth_deg)
            if shadow and shadow.contains(point):
                shaded_len += segment.length / sample_count
                break

    ratio = min(1.0, shaded_len / segment.length)
    return ratio * 100.0
