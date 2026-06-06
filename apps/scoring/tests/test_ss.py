"""Shade Score (SS) unit tests."""

from app.scoring.ss import compute_ss, normalize_ss, clip


def test_compute_ss_balanced_blend():
    assert compute_ss(80, 40) == 60.0


def test_compute_ss_clips_high():
    assert compute_ss(150, 150) == 100.0


def test_compute_ss_clips_low():
    assert compute_ss(-10, -10) == 0.0


def test_normalize_ss():
    assert normalize_ss(50) == 0.5
    assert normalize_ss(100) == 1.0


def test_clip_helper():
    assert clip(120, 0, 100) == 100.0
