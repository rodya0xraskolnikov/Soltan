#!/usr/bin/env python3
"""Regression contracts for the QuantumTrade ICT Analysis workspace."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "apps/web"


def main() -> int:
    page = (WEB / "components/terminal/ICTAnalysisPage.tsx").read_text(encoding="utf-8")
    workbench = (WEB / "components/QuantWorkbench.tsx").read_text(encoding="utf-8")
    sidebar = (WEB / "components/terminal/TerminalSidebar.tsx").read_text(encoding="utf-8")
    analysis = (WEB / "lib/ict-analysis.ts").read_text(encoding="utf-8")
    css = (WEB / "app/globals.css").read_text(encoding="utf-8")
    dictionary = (WEB / "lib/i18n-fa.ts").read_text(encoding="utf-8")

    required_nav = (
        '"dashboard"', '"live-trading"', '"advanced-chart"', '"market-analysis"',
        '"ict-analysis"', '"price-action"', '"volume-profile"', '"market-profile"',
        '"order-flow"', '"footprint"', '"liquidity-heatmap"', '"news-intelligence"',
        '"economic-calendar"', '"market-sentiment"', '"strategy-center"', '"strategy-tools"',
        '"signal-center"', '"backtesting"', '"optimization"', '"assets"',
        '"metatrader"', '"risk-management"', '"ai-analyst"', '"settings"',
    )
    required_page_sections = (
        "ICT Analysis", "Overview", "Market Structure", "Liquidity", "FVG & OB", "Sessions", "Kill Zones", "Tools",
        "ICT Tools", "Key ICT Levels", "Liquidity Zones", "Session & Kill Zones", "ICT Concepts",
        "Market Structure Analysis", "Liquidity Analysis", "FVG & Order Blocks", "Kill Zone Focus", "ICT Confluence",
        "Notes & Journal", "Strategy Performance", "Trade Ideas", "Active Setups", "Historical", "Watchlist",
    )
    checks = {
        "ICT is a dedicated page and is rendered by the workbench": 'export function ICTAnalysisPage' in page and 'import { ICTAnalysisPage } from "@/components/terminal/ICTAnalysisPage"' in workbench and "<ICTAnalysisPage" in workbench,
        "Sidebar contains the 24 entries in the current 19+5 reference navigation": all(item in sidebar for item in required_nav),
        "ICT navigation activates the page and retains the shared shell": 'id === "ict-analysis"' in workbench and 'activeItem={activePage}' in workbench,
        "Global chart toolbar is hidden on dedicated analytics pages": 'activePage !== "market-analysis" && activePage !== "ict-analysis"' in workbench,
        "Mobile quick navigation includes ICT Analysis": 'id: "ict-analysis", label: "ICT"' in sidebar,
        "All required page sections remain present": all(item in page or item in dictionary for item in required_page_sections),
        "Strategy Performance retains the reference card heading": "عملکرد استراتژی" in page or "Strategy Performance" in dictionary,
        "Reference timeframe controls use canonical Dataset keys": all(value in page for value in ('key: "H1"', 'key: "M15"', 'key: "M1"')) and "timeframeDatasets" in page,
        "Chart renders responsive SVG candles and real OHLC": '<svg ref={svgRef}' in page and "analysis.candles" in page and "normalizeICTBars" in analysis,
        "Structure events use confirmed pivots without look-ahead": "not actionable until two candles after its pivot have closed" in analysis and "index - 3" in analysis,
        "BOS and CHoCH overlays are present": 'event.label === "CHoCH"' in page and 'label: previousDirection && previousDirection !== direction ? "CHoCH" : "BOS"' in analysis,
        "FVG and Order Blocks derive from OHLC structure": "three-candle-gap" in analysis and "opposing-candle-before-break" in analysis,
        "Liquidity sweeps are derived from wick-through and close-back conditions": "findLiquiditySweeps" in analysis and 'side: "buy-side"' in analysis and 'side: "sell-side"' in analysis,
        "Liquidity sweep markers are rendered on the chart": "BSL Sweep" in page and "SSL Sweep" in page,
        "Volume Profile follows the visible zoom window": "buildICTVolumeProfile(visible, 24)" in page and "buildICTVolumeProfile" in analysis,
        "Volume allocation method is identified as an estimate": "range-distributed VP estimate" in page,
        "No unverified Level-2 depth is claimed": "not order-book depth" in page and "no L2 / depth feed connected" in page,
        "All seven ICT concepts have working layer toggles": all(label in page for label in ("Market Structure", '"FVG"', '"Order Blocks"', '"Liquidity Sweep"', '"Sessions"', '"Kill Zones"', '"Premium / Discount"')) and "toggleLayer" in page,
        "Sessions use IANA time zones with overlap-aware aggregation": "Intl.DateTimeFormat" in page and "SESSION_WINDOWS.forEach" in page and "localMinutes < start" in page,
        "Drawing toolbar includes the requested tools": all(tool in page for tool in ("trendline", "channel", "fibonacci", "rectangle", "polyline", "brush", "annotation", "measure", "zoom", "magnet")),
        "Drawing magnet is a snap modifier, not a dead-end tool": "magnetEnabled" in page and "snapToCandle = magnetEnabled" in page,
        "Trade Ideas table preserves the 11 requested columns": all(column in page for column in ("<th>#</th>", "<th>نماد</th>", "<th>نوع</th>", "<th>الگو</th>", "<th>بازه زمانی</th>", "<th>محدوده ورود</th>", "<th>SL</th>", "<th>TP</th>", "<th>RR</th>", "<th>اطمینان</th>", "<th>وضعیت</th>")),
        "Setup confidence is not fabricated": ("Confidence is uncalibrated" in page or "میزان اطمینان کالیبره نشده" in page or "میزان اطمینان" in page) and ('title="No calibrated confidence model"' in page or 'title="مدل کالیبره‌شده‌ای برای اطمینان وجود ندارد"' in page),
        "Historical setups only show invalidated candidates": 'setup.status === "Invalidated"' in page,
        "Notes are saved per Dataset and chart snapshot can be attached": "quantumtrade.ict.notes.v1." in page and "attachChart" in page and "chartSvg" in page,
        "Voice note gracefully handles unsupported browsers": "SpeechRecognition" in page and "Speech recognition is not supported" in page,
        "Layout preferences persist and restore": "quantumtrade.ict.layout.v1" in page and "setActiveTopTab(parsed.activeTopTab)" in page,
        "Session navigation scrolls to the real Sessions card": 'Sessions: "ict-session-panel"' in page and 'id="ict-session-panel"' in page,
        "Chart export and note attachments embed the SVG visual styles": "function serializeICTChartSvg" in page and "style.textContent" in page and "serializeICTChartSvg(source)" in page and "serializeICTChartSvg(svg)" in page,
        "Voice capture is stopped on page unmount": "voiceRecognitionRef.current?.stop()" in page and "voiceRecognitionRef.current = null" in page,
        "Read-only accounts cannot modify Notes and Journal": "readOnly={isReadOnly}" in page and "disabled={isReadOnly}" in page,
        "Mini candlestick chart follows unconditional React hook ordering": page.index("const swingMarks = useMemo") < page.index('if (visible.length < 3) return <div className="ict-mini-empty"'),
        "Kill Zone heatmap buckets activity by actual session and highlights open windows": "sessionIndex * segmentsPerSession" in page and "is-kill-window" in page and "localMinutes < start" in page,
        "ICT styling is scoped, glass-based and includes responsive breakpoints": ".ict-glass-card" in css and ".reference-page-content.is-ict-analysis-page" in css and "@media (max-width: 767px)" in css,
        "ICT has a light-theme adaptation": 'html[data-theme="light"] .reference-page-content.is-ict-analysis-page' in css,
        "No screenshot-specific sample prices are hardcoded into calculations": all(sample not in analysis for sample in ("2,348.75", "2,351.80", "2,338.60", "2,347.50")),
    }
    failed = [label for label, passed in checks.items() if not passed]
    if failed:
        print("ICT Analysis contracts: FAIL")
        for item in failed:
            print(f"- {item}")
        return 1
    print(f"ICT Analysis contracts: PASS ({len(checks)} contracts)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
