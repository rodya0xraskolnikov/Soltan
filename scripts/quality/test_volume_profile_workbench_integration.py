from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKBENCH = (ROOT / "apps/web/components/QuantWorkbench.tsx").read_text(encoding="utf-8")
PAGE = (ROOT / "apps/web/components/terminal/VolumeProfilePage.tsx").read_text(encoding="utf-8")
ENGINE = (ROOT / "apps/web/lib/volume-profile-engine.ts").read_text(encoding="utf-8")
CSS = (ROOT / "apps/web/app/globals.css").read_text(encoding="utf-8")


def test_volume_profile_is_a_real_workbench_route():
    assert '\"volume-profile\"' in WORKBENCH
    assert 'activePage === "volume-profile"' in WORKBENCH
    assert '<VolumeProfilePage' in WORKBENCH
    assert 'id === "volume-profile"' in WORKBENCH


def test_all_profile_modes_and_controls_are_present():
    for mode in ("session", "daily", "weekly", "monthly", "fixed_range", "visible_range", "composite", "anchored"):
        assert f'value: "{mode}"' in PAGE
    for control in ("POC", "VAH", "VAL", "HVN", "LVN", "TPO", "توسعه", "اندازه ردیف"):
        assert control in PAGE


def test_chart_and_profile_share_validated_sorted_index_domain():
    assert "normalizeVolumeBars(bars, selectedSource)" in PAGE
    assert "normalizedBars.map((bar) => bars[bar.index])" in PAGE
    assert 'direction: ltr;' in CSS[CSS.index("Volume Profile Intelligence Workstation"):]


def test_chart_volume_histogram_is_not_clipped_by_price_plot_clip():
    chart = PAGE[PAGE.index("function VolumeProfileChart"):PAGE.index("function VolumeDistributionBars")]
    assert "vp-plot-clip" in chart
    assert "vp-volume-clip" in chart
    assert "volume-${bar.timestamp_utc}" in chart
    assert 'viewBox="0 0 1050 390"' in chart


def test_volume_sources_are_separated_and_provenance_is_explicit():
    assert "real_volume" in ENGINE and "tick_volume" in ENGINE
    assert "OHLC" in ENGINE
    assert '!usable.length ? "unavailable"' in ENGINE
    assert 'marketType: "spot" | "futures" | "unknown"' in ENGINE
    assert "تفکیک خرید و فروش" in PAGE


def test_tpo_is_a_separate_time_at_price_calculation():
    assert "buildTPOProfile" in ENGINE
    assert "distinct time bracket" in ENGINE
    assert "bracketMinutes" in ENGINE
    assert "طول بازه" in PAGE
    assert "TPO POC" in PAGE


def test_page_has_loading_empty_and_data_quality_states():
    assert "در حال دریافت داده‌های بازار" in PAGE
    assert "داده‌ای برای محاسبه پروفایل حجم وجود ندارد" in PAGE
    assert "در Dataset انتخاب‌شده حجم واقعی یا تیک قابل استفاده موجود نیست" in PAGE


def test_responsive_volume_profile_layout_is_defined():
    css = CSS[CSS.index("Volume Profile Intelligence Workstation"): ]
    assert "@media (max-width: 1399px)" in css
    assert "@media (max-width: 1120px)" in css
    assert "@media (max-width: 900px)" in css
    assert "@media (max-width: 767px)" in css
