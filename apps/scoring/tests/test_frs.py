from app.scoring.frs import classify_frs_tier, compute_frs, normalize_frs


def test_compute_frs_formula():
    frs = compute_frs(rainfall_mm_hr=10, flood_overlap_ratio=0.5, slope_drain_score=60)
    assert 0 <= frs <= 100
    assert frs == 4 + 20 + 12  # 0.4*10 + 0.4*50 + 0.2*60


def test_frs_tiers():
    assert classify_frs_tier(15) == "low"
    assert classify_frs_tier(45) == "moderate"
    assert classify_frs_tier(70) == "high"
    assert classify_frs_tier(90) == "critical"


def test_normalize():
    assert normalize_frs(50) == 0.5


def test_rainfall_capped_at_100():
    """SDD normalises rainfall to 0–100 scale."""
    low = compute_frs(rainfall_mm_hr=10, flood_overlap_ratio=0, slope_drain_score=0)
    high = compute_frs(rainfall_mm_hr=150, flood_overlap_ratio=0, slope_drain_score=0)
    assert low == 4  # 0.4 * 10
    assert high == 40  # 0.4 * 100 (capped)
