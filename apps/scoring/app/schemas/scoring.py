from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class LatLng(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class FRSRequest(BaseModel):
    segment_id: str
    coordinates: list[list[float]]
    centroid: LatLng
    datetime: datetime
    rainfall_mm_hr: float = 0.0
    rainfall_now_mm_hr: float | None = None
    flood_overlap_ratio: float = Field(default=0.0, ge=0, le=1)
    elevation_delta_m: float = 0.0
    length_m: float = 1.0
    antecedent_saturation: float = Field(default=0.0, ge=0, le=1)
    precipitation_probability_pct: float = Field(default=0.0, ge=0, le=100)


class FRSResponse(BaseModel):
    segment_id: str
    frs_0_100: float
    frs_normalized: float
    frs_now_0_100: float = 0.0
    frs_now_normalized: float = 0.0
    escalation_likely: bool = False
    tier: str
    rainfall_mm_hr: float
    flood_overlap_pct: float
    slope_drain_score: float
    from_cache: bool = False
    latency_ms: float = 0.0


class SSRequest(BaseModel):
    segment_id: str
    coordinates: list[list[float]]
    centroid: LatLng
    datetime: datetime
    canopy_pct: float = Field(default=0.0, ge=0, le=100)
    building_shadow_pct: float = Field(default=0.0, ge=0, le=100)
    structure_density: float = Field(default=0.0, ge=0, le=1)
    structure_adjacent_pct: float = Field(default=0.0, ge=0, le=100)
    building_count: int = Field(default=0, ge=0)
    sun_altitude_deg: float = Field(default=45.0, ge=-90, le=90)


class SSResponse(BaseModel):
    segment_id: str
    ss_0_100: float
    ss_normalized: float
    canopy_pct: float
    building_shadow_pct: float
    from_cache: bool = False
    latency_ms: float = 0.0


class BatchFRSRequest(BaseModel):
    requests: list[FRSRequest]


class BatchSSRequest(BaseModel):
    requests: list[SSRequest]


class FloodOverlapRequest(BaseModel):
    segment_id: str
    coordinates: list[list[float]]
    zone_geojson: dict[str, Any]


class FloodOverlapResponse(BaseModel):
    segment_id: str
    overlap_ratio: float
    overlap_pct: float


class BuildingFootprintInput(BaseModel):
    bbox: list[float] = Field(min_length=4, max_length=4)
    height_m: float = Field(default=12.0, ge=0)
    polygon: list[list[float]] | None = None


class ShadowOverlapRequest(BaseModel):
    segment_id: str
    coordinates: list[list[float]]
    buildings: list[BuildingFootprintInput] = Field(default_factory=list)
    sun_altitude_deg: float = Field(ge=0, le=90)
    sun_azimuth_deg: float = Field(ge=0, lt=360)


class ShadowOverlapResponse(BaseModel):
    segment_id: str
    shadow_pct: float = Field(ge=0, le=100)
