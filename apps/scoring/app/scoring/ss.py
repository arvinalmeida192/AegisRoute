"""Shade Scoring Engine — urban-aware SS with structure-density building shade fallback."""

from __future__ import annotations

W_CANOPY = 0.45
W_BUILDING = 0.55
STRUCT_SHADOW_CAP = 85.0


def clip(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def compute_ss(canopy_pct: float, building_shadow_pct: float) -> float:
    """Compute SS on 0–100 scale (legacy balanced blend)."""
    return clip(0.5 * canopy_pct + 0.5 * building_shadow_pct, 0, 100)


def normalize_ss(ss_0_100: float) -> float:
    return clip(ss_0_100 / 100.0, 0, 1)


def adjusted_canopy(canopy_pct: float, structure_density: float, sun_altitude_deg: float) -> float:
    """Canopy term; structure no longer inflates canopy when building shade uses D_struct."""
    return clip(canopy_pct, 0, 100)


def structure_shadow_proxy(structure_density: float, building_count: int = 0) -> float:
    """Urban corridor shade proxy from structure density (SDD §7.2 urban fallback)."""
    if building_count > 0 and structure_density < 0.05:
        return 0.0
    return clip(structure_density * 100 * 0.85, 0, STRUCT_SHADOW_CAP)


def effective_building_shadow(
    building_shadow_pct: float,
    structure_density: float,
    sun_altitude_deg: float,
    building_count: int = 0,
    structure_adjacent_pct: float = 0.0,
) -> float:
    if sun_altitude_deg <= 5:
        return 100.0
    b_corridor = clip(structure_adjacent_pct, 0, 100)
    b_struct = max(structure_shadow_proxy(structure_density, building_count), b_corridor)
    return max(building_shadow_pct, b_struct)


def compute_predictive_ss(
    canopy_pct: float,
    building_shadow_pct: float,
    structure_density: float = 0.0,
    sun_altitude_deg: float = 45.0,
    building_count: int = 0,
    structure_adjacent_pct: float = 0.0,
) -> float:
    """SS at segment arrival time — canopy + max(shadow, flanking-structure path %)."""
    c_adj = adjusted_canopy(canopy_pct, structure_density, sun_altitude_deg)
    b_eff = effective_building_shadow(
        building_shadow_pct,
        structure_density,
        sun_altitude_deg,
        building_count,
        structure_adjacent_pct,
    )
    return clip(W_CANOPY * c_adj + W_BUILDING * b_eff, 0, 100)
