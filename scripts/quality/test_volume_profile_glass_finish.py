from pathlib import Path

CSS = Path(__file__).resolve().parents[2] / "apps/web/app/globals.css"
SOURCE = CSS.read_text(encoding="utf-8")
MARKER = "QuantumTrade glass v3 — final global geometry, market header and surfaces."
FINAL = SOURCE[SOURCE.index(MARKER):]


def test_desktop_shell_uses_symmetric_outer_margins_and_rtl_rail():
    assert "margin: 0 240px 0 18px !important;" in FINAL
    assert "right: 18px !important;" in FINAL
    assert "inset: 96px 18px 18px auto !important;" in FINAL
    assert "width: 208px;" in FINAL


def test_brand_and_market_header_are_fully_visible():
    assert "top: 12px;" in FINAL
    assert "height: 72px;" in FINAL
    assert "overflow: visible;" in FINAL
    assert "grid-template-columns: minmax(118px, .9fr)" in FINAL
    assert "z-index: 40;" in FINAL


def test_header_responsive_rules_cover_tablet_and_mobile():
    assert "@media (max-width: 1319px) and (min-width: 1024px)" in FINAL
    assert "@media (max-width: 1023px) and (min-width: 768px)" in FINAL
    assert "@media (max-width: 767px)" in FINAL
    assert "grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);" in FINAL


def test_glass_panels_use_layered_border_and_elevation():
    assert "linear-gradient(132deg, rgba(173, 135, 255, .63)" in FINAL
    assert "padding-box" in FINAL and "border-box" in FINAL
    assert "inset 0 1px 0 rgba(255,255,255,.105)" in FINAL
    assert "0 0 15px rgba(103, 69, 236, .095)" in FINAL
    assert ".reference-data-card" in FINAL and ".ma-card" in FINAL
    assert ".ict-glass-card:not(.ict-chart-panel)" in FINAL
    assert ".pa-library-panel" in FINAL and ".live-order-card" in FINAL


def test_light_theme_and_chart_ltr_are_preserved():
    assert 'html[data-theme="light"] .reference-terminal' in FINAL
    assert "linear-gradient(145deg, rgba(255,255,255,.97)" in FINAL
    assert ".reference-terminal :is(.reference-chart-shell, .chart-shell, .market-chart, .ict-chart-panel, .pa-chart-chart-area) { direction: ltr; }" in FINAL


def test_nav_type_and_rows_fit_full_sidebar_density():
    assert "flex: 0 0 33px;" in FINAL
    assert 'font: 500 13px/1.45 "Vazirmatn Variable", Vazirmatn, sans-serif;' in FINAL
    assert "min-height: 86px;" in FINAL
