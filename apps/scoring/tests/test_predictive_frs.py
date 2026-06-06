from app.scoring.frs import compute_predictive_frs, effective_flood_overlap
import pytest


def test_effective_flood_overlap_boosts_with_saturation():
    base = 0.4
    boosted = effective_flood_overlap(base, antecedent_saturation=1.0, k_sat=0.5)
    assert boosted == pytest.approx(0.6)


def test_predictive_frs_higher_when_rain_and_saturation_increase():
    pred, now, escalation = compute_predictive_frs(
        rainfall_mm_hr=40,
        flood_overlap_ratio=0.35,
        slope_drain_score=40,
        antecedent_saturation=0.6,
        rainfall_now_mm_hr=2,
    )
    assert pred > now
    assert 0 <= pred <= 100
    assert escalation is True


def test_predictive_frs_no_escalation_without_flood_zone():
    _, _, escalation = compute_predictive_frs(
        rainfall_mm_hr=30,
        flood_overlap_ratio=0.05,
        slope_drain_score=40,
        antecedent_saturation=0.8,
        rainfall_now_mm_hr=2,
    )
    assert escalation is False
