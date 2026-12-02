from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "apps" / "web"
PAGE = WEB / "components" / "terminal" / "PriceActionPage.tsx"
ENGINE = WEB / "lib" / "price-action-engine.ts"
CHART = WEB / "components" / "MarketChart.tsx"
WORKBENCH = WEB / "components" / "QuantWorkbench.tsx"
CSS = WEB / "app" / "globals.css"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def test_price_action_page_is_wired_into_the_real_workbench():
    workbench = read(WORKBENCH)
    assert 'import { PriceActionPage } from "@/components/terminal/PriceActionPage"' in workbench
    assert 'activePage === "price-action"' in workbench
    assert 'setActivePage("price-action")' in workbench
    assert 'id === "price-action"' in workbench


def test_price_action_page_is_rtl_and_chart_canvas_remains_ltr():
    page = read(PAGE)
    assert '<section className="price-action-page" dir="rtl"' in page
    assert 'className="pa-chart-chart-area" dir="ltr"' in page
    assert 'className="pa-drawing-tools" dir="ltr"' in page
    assert 'ariaLabel="نمودار کندلی رفتار قیمت"' in page


def test_chart_reuses_the_market_chart_and_real_indicator_series():
    page = read(PAGE)
    chart = read(CHART)
    assert "<MarketChart" in page
    for indicator in ("EMA_9", "EMA_21", "SMA_50", "RSI_14", "ATR_14", "BB_UPPER_20_2", "VWAP"):
        assert indicator in page
    assert "eventMarkers={structureEventMarkers}" in page
    assert "eventMarkers?: ChartEventMarker[]" in chart
    assert "markerPlugin.setMarkers([...baseMarkers, ...structureMarkers]" in chart


def test_pattern_builder_exposes_all_three_creation_methods_and_versions():
    page = read(PAGE)
    for method in ("drawn", "rule_based", "example_based"):
        assert f'"{method}"' in page
    assert "history: previousSnapshot" in page
    assert "version: (previousPattern?.version ?? 0) + 1" in page
    assert "STORAGE_KEY" in page
    assert "storageScope" in page
    assert "encodeURIComponent(storageScope)" in page
    assert 'storageScope={authenticatedUser?.id ?? null}' in read(WORKBENCH)
    assert 'key={authenticatedUser?.id ?? "anonymous"}' in read(WORKBENCH)


def test_pattern_matching_discloses_structural_similarity_not_win_probability():
    page = read(PAGE)
    engine = read(ENGINE)
    assert "scanHistoricalPriceShapes" in page
    assert "امتیاز شباهت ساختاری؛ نه احتمال موفقیت معامله" in page
    assert "تطبیق زنده از طریق WebSocket" in page
    assert "sourceStartTime" in engine and "sourceEndTime" in engine


def test_swing_detection_waits_for_right_side_confirmation():
    engine = read(ENGINE)
    assert "confirmedIndex" in engine
    assert "index < candles.length - radius" in engine
    assert "index + radius" in engine


def test_catalog_has_multiple_price_action_families_and_is_paginated():
    page = read(PAGE)
    for category in ("کندلی", "بازگشتی", "ادامه‌دهنده", "هندسی", "رنج", "روند", "شکست", "ال بروکس"):
        assert category in page
    assert "catalogPageSize = 12" in page
    assert "setCatalogPage" in page


def test_unavailable_backtest_statistics_are_not_fabricated():
    page = read(PAGE)
    assert "Win Rate / Expectancy" in page
    assert "Spread" in page and "Commission" in page and "Slippage" in page
    assert '><strong>—</strong></div>' in page


def test_shared_rtl_navigation_and_responsive_glass_tokens_exist():
    css = read(CSS)
    assert "--qt-glass-primary" in css
    assert "--qt-glass-border-hot" in css
    assert ".reference-terminal .terminal-nav-item" in css
    assert "text-align: right" in css
    assert "@media (max-width: 767px)" in css
    assert "backdrop-filter: blur(" in css


def test_custom_pattern_storage_is_sanitized_before_rendering():
    page = read(PAGE)
    assert "Number.isFinite(Date.parse(candidate.createdAt))" in page
    assert "useId().replace(/:/g, \"\")" in page
    assert "candidate.history.flatMap" in page
    assert ".slice(-20)" in page
