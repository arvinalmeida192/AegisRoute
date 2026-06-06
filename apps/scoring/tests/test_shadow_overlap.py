"""Building shadow overlap tests."""

from app.spatial.overlap import building_shadow_overlap


def test_building_shadow_overlap_with_footprint():
    coords = [[72.877, 19.076], [72.878, 19.076]]
    buildings = [{"bbox": [19.0758, 72.8768, 19.0762, 72.8772], "height_m": 30}]
    pct = building_shadow_overlap(coords, buildings, altitude_deg=45, azimuth_deg=180)
    assert 0 <= pct <= 100


def test_building_shadow_overlap_empty_buildings():
    coords = [[72.877, 19.076], [72.878, 19.076]]
    assert building_shadow_overlap(coords, [], altitude_deg=45, azimuth_deg=180) == 0.0


def test_building_shadow_overlap_noon_vs_evening():
    coords = [[72.877, 19.076], [72.878, 19.076]]
    buildings = [{"bbox": [19.0758, 72.8768, 19.0762, 72.8772], "height_m": 30}]
    noon = building_shadow_overlap(coords, buildings, altitude_deg=60, azimuth_deg=180)
    evening = building_shadow_overlap(coords, buildings, altitude_deg=15, azimuth_deg=90)
    assert noon != evening or noon > 0
