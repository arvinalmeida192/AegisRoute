from __future__ import annotations

import time

from fastapi import APIRouter

from app.schemas.scoring import (
    BatchFRSRequest,
    BatchSSRequest,
    FloodOverlapRequest,
    FloodOverlapResponse,
    FRSRequest,
    FRSResponse,
    ShadowOverlapRequest,
    ShadowOverlapResponse,
    SSRequest,
    SSResponse,
)
from app.scoring.frs import classify_frs_tier, compute_predictive_frs, normalize_frs
from app.scoring.ss import compute_predictive_ss, normalize_ss
from app.spatial.overlap import building_shadow_overlap, flood_overlap_ratio, slope_drain_score

router = APIRouter(prefix="/v1")


@router.post("/frs/score", response_model=FRSResponse)
async def score_frs(req: FRSRequest) -> FRSResponse:
    start = time.perf_counter()
    slope = slope_drain_score(req.elevation_delta_m, req.length_m)
    frs, frs_now, escalation = compute_predictive_frs(
        req.rainfall_mm_hr,
        req.flood_overlap_ratio,
        slope,
        req.antecedent_saturation,
        req.rainfall_now_mm_hr,
    )
    return FRSResponse(
        segment_id=req.segment_id,
        frs_0_100=frs,
        frs_normalized=normalize_frs(frs),
        frs_now_0_100=frs_now,
        frs_now_normalized=normalize_frs(frs_now),
        escalation_likely=escalation,
        tier=classify_frs_tier(frs),
        rainfall_mm_hr=req.rainfall_mm_hr,
        flood_overlap_pct=req.flood_overlap_ratio * 100,
        slope_drain_score=slope,
        latency_ms=(time.perf_counter() - start) * 1000,
    )


@router.post("/frs/batch", response_model=list[FRSResponse])
async def score_frs_batch(body: BatchFRSRequest) -> list[FRSResponse]:
    return [await score_frs(r) for r in body.requests]


@router.post("/ss/score", response_model=SSResponse)
async def score_ss(req: SSRequest) -> SSResponse:
    start = time.perf_counter()
    ss = compute_predictive_ss(
        req.canopy_pct,
        req.building_shadow_pct,
        req.structure_density,
        req.sun_altitude_deg,
        req.building_count,
        req.structure_adjacent_pct,
    )
    return SSResponse(
        segment_id=req.segment_id,
        ss_0_100=ss,
        ss_normalized=normalize_ss(ss),
        canopy_pct=req.canopy_pct,
        building_shadow_pct=req.building_shadow_pct,
        latency_ms=(time.perf_counter() - start) * 1000,
    )


@router.post("/ss/batch", response_model=list[SSResponse])
async def score_ss_batch(body: BatchSSRequest) -> list[SSResponse]:
    return [await score_ss(r) for r in body.requests]


@router.post("/spatial/flood-overlap", response_model=FloodOverlapResponse)
async def flood_overlap(req: FloodOverlapRequest) -> FloodOverlapResponse:
    ratio = flood_overlap_ratio(req.coordinates, req.zone_geojson)
    return FloodOverlapResponse(
        segment_id=req.segment_id,
        overlap_ratio=ratio,
        overlap_pct=ratio * 100,
    )


@router.post("/spatial/shadow-overlap", response_model=ShadowOverlapResponse)
async def shadow_overlap(req: ShadowOverlapRequest) -> ShadowOverlapResponse:
    buildings = [{"bbox": b.bbox, "height_m": b.height_m} for b in req.buildings]
    pct = building_shadow_overlap(
        req.coordinates,
        buildings,
        req.sun_altitude_deg,
        req.sun_azimuth_deg,
    )
    return ShadowOverlapResponse(segment_id=req.segment_id, shadow_pct=pct)
