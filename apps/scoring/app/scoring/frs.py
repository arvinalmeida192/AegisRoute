"""Flood Risk Scoring Engine — FRS = clip(w1*R + w2*F*100 + w3*S, 0, 100)"""

from __future__ import annotations

W_RAINFALL = 0.40
W_FLOOD_ZONE = 0.40
W_SLOPE_DRAIN = 0.20

FRS_TIERS = (
    (0, 30, "low"),
    (31, 60, "moderate"),
    (61, 80, "high"),
    (81, 100, "critical"),
)


def clip(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def normalize_rainfall_mm_hr(rainfall_mm_hr: float) -> float:
    """Map rainfall 0–100 mm/hr to SDD 0–100 scale (capped at 100)."""
    return clip(rainfall_mm_hr, 0, 100)


def compute_frs(rainfall_mm_hr: float, flood_overlap_ratio: float, slope_drain_score: float) -> float:
    """Compute FRS on 0–100 scale."""
    r = normalize_rainfall_mm_hr(rainfall_mm_hr)
    raw = (
        W_RAINFALL * r
        + W_FLOOD_ZONE * flood_overlap_ratio * 100
        + W_SLOPE_DRAIN * slope_drain_score
    )
    return clip(raw, 0, 100)


def classify_frs_tier(frs_0_100: float) -> str:
    for lo, hi, tier in FRS_TIERS:
        if lo <= frs_0_100 <= hi:
            return tier
    return "critical"


def normalize_frs(frs_0_100: float) -> float:
    return clip(frs_0_100 / 100.0, 0, 1)


def effective_flood_overlap(flood_overlap_ratio: float, antecedent_saturation: float, k_sat: float = 0.5) -> float:
    """Amplify static GIS overlap when ground is saturated."""
    return clip(flood_overlap_ratio * (1.0 + k_sat * antecedent_saturation), 0, 1)


def compute_instantaneous_frs(
    rainfall_mm_hr: float,
    flood_overlap_ratio: float,
    slope_drain_score: float,
) -> float:
    """FRS at departure using current rainfall only."""
    return compute_frs(rainfall_mm_hr, flood_overlap_ratio, slope_drain_score)


def compute_predictive_frs(
    rainfall_mm_hr: float,
    flood_overlap_ratio: float,
    slope_drain_score: float,
    antecedent_saturation: float = 0.0,
    rainfall_now_mm_hr: float | None = None,
    k_sat: float = 0.5,
    escalation_threshold: float = 15.0,
) -> tuple[float, float, bool]:
    """
    Temporal FRS at segment arrival.
    Returns (frs_pred_0_100, frs_now_0_100, escalation_likely).
    """
    f_eff = effective_flood_overlap(flood_overlap_ratio, antecedent_saturation, k_sat)
    frs_pred = compute_frs(rainfall_mm_hr, f_eff, slope_drain_score)

    r_now = rainfall_now_mm_hr if rainfall_now_mm_hr is not None else rainfall_mm_hr
    frs_now = compute_instantaneous_frs(r_now, flood_overlap_ratio, slope_drain_score)

    escalation = (frs_pred - frs_now) > escalation_threshold and flood_overlap_ratio > 0.2
    return frs_pred, frs_now, escalation
