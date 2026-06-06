from app.scoring.ss import compute_predictive_ss


def test_night_full_shade():
    ss = compute_predictive_ss(canopy_pct=20, building_shadow_pct=10, sun_altitude_deg=3)
    assert ss == 64.0  # 0.45*20 + 0.55*100


def test_structure_adjacent_path_produces_nonzero_ss():
    ss = compute_predictive_ss(
        canopy_pct=0,
        building_shadow_pct=0,
        structure_density=0,
        structure_adjacent_pct=75,
        sun_altitude_deg=50,
    )
    assert ss > 35


def test_structure_boost_urban_no_trees():
    ss = compute_predictive_ss(
        canopy_pct=0,
        building_shadow_pct=0,
        structure_density=0.8,
        sun_altitude_deg=45,
    )
    assert ss > 30


def test_structure_boost_when_sun_high():
    ss_plain = compute_predictive_ss(
        canopy_pct=30,
        building_shadow_pct=20,
        structure_density=0,
        sun_altitude_deg=45,
    )
    ss_dense = compute_predictive_ss(
        canopy_pct=30,
        building_shadow_pct=20,
        structure_density=0.8,
        sun_altitude_deg=45,
    )
    assert ss_dense > ss_plain


def test_predictive_ss_in_range():
    ss = compute_predictive_ss(
        canopy_pct=40,
        building_shadow_pct=60,
        structure_density=0.5,
        sun_altitude_deg=50,
    )
    assert 0 <= ss <= 100
