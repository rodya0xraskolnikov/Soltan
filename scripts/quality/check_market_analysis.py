#!/usr/bin/env python3
"""Regression contracts for the QuantumTrade Market Analysis workspace."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "apps/web"


def main() -> int:
    page = (WEB / "components/terminal/MarketAnalysisPage.tsx").read_text(encoding="utf-8")
    workbench = (WEB / "components/QuantWorkbench.tsx").read_text(encoding="utf-8")
    sidebar = (WEB / "components/terminal/TerminalSidebar.tsx").read_text(encoding="utf-8")
    css = (WEB / "app/globals.css").read_text(encoding="utf-8")

    required_sections = (
        "سوگیری بازار", "قدرت روند", "رژیم نوسان", "وضعیت نقدینگی",
        "همبستگی (DXY)", "Multi-Timeframe Analysis", "Market Profile & Volume Profile",
        "Key Insights", "Order Flow Analysis", "Correlation Matrix", "Sentiment Analysis",
        "تقویم اقتصادی", "عملکرد استراتژی", "Top Strategies",
    )
    required_tabs = ('"Overview"', '"Trend Analysis"', '"Volatility"', '"Liquidity"', '"Correlation"', '"Key Levels"', '"Market Structure"', '"Dashboard"')
    checks = {
        "Market Analysis is a dedicated page component": "export function MarketAnalysisPage" in page,
        "Workbench imports and renders the new page": 'import { MarketAnalysisPage } from "@/components/terminal/MarketAnalysisPage"' in workbench and "<MarketAnalysisPage" in workbench,
        "Sidebar navigation activates Market Analysis": 'id: "market-analysis"' in sidebar and 'id === "market-analysis"' in workbench and 'activeItem === item.id' in sidebar,
        "The global chart toolbar is hidden on dedicated analytics workspaces": all(f'activePage !== "{page}"' in workbench for page in ("market-analysis", "ict-analysis", "price-action", "volume-profile", "footprint", "liquidity-heatmap", "news-intelligence")),
        "All required analytics panels are present": all(section in page for section in required_sections),
        "All eight reference analysis tabs are present": all(tab in page for tab in required_tabs),
        "Dataset timeframes are presented in trading-terminal notation": "function displayTimeframe" in page and 'ATR ({displayTimeframe(dataset?.timeframe)})' in page,
        "Provenance details are opt-in and do not crowd the reference view": "useState(false)" in page and "نمایش منشأ داده" in page,
        "Profile and order-flow controls expose pressed state accessibly": 'aria-pressed={profileMode === item.id}' in page and 'aria-pressed={orderFlowMode === item.id}' in page,
        "FVG insight uses a measured gap range rather than a generic placeholder": 'Recent FVG detected' in page and "analytics.fvg.lower" in page and "analytics.fvg.upper" in page,
        "Dashboard tab returns to the primary dashboard": 'if (tab === "Dashboard")' in page and "onGoDashboard();" in page,
        "Top Strategies compares saved runs only within the selected dataset": "if (run.dataset_id !== dataset?.id) continue;" in page and "[sortedBacktests, dataset?.id]" in page,
        "Bias visual tone follows Bullish/Bearish/Consolidation state": "const biasIconTone" in page and 'analytics?.bias === "Bearish" ? "is-red"' in page,
        "Sparkline fallback retains the same layout footprint": 'className="ma-sparkline ma-chart-unavailable"' in page and ".ma-chart-unavailable" in css,

        "The workspace follows four reference rows": "grid-template-rows: 126px 281px 193px 140px" in css,
        "Desktop grids preserve the reference horizontal hierarchy": all(token in css for token in ("grid-template-columns: 1.20fr 1fr .94fr .92fr .99fr", "grid-template-columns: 2.33fr 1.45fr 1fr", "grid-template-columns: 1.35fr 1.02fr .80fr 1fr", "grid-template-columns: 2.55fr 1fr")),
        "Tablet and mobile layouts have dedicated breakpoints": "@media (max-width: 1199px) and (min-width: 768px)" in css and "@media (max-width: 767px)" in css,
        "Market Analysis has a light-theme adaptation": 'html[data-theme="light"] .reference-terminal .market-analysis-page' in css,
        "Market Analysis styling is scoped to its page class": ".reference-terminal .market-analysis-page" in css and ".reference-page-content.is-market-analysis-page" in css,
        "OHLC bars are normalized from the typed market API": "normalizedBars(bars)" in page and "MarketBarsResponse" in page,
        "Secondary timeframes are loaded from matching datasets": 'dataset_id: match.id, limit: "220"' in page and "timeframeDatasets" in page,
        "Correlation uses timestamp-aligned returns": "alignedReturns(leftBars, rightBars)" in page and "Pearson correlation" in page,
        "No default timeframe is assumed without a dataset": "if (!dataset) return result" in page,
        "Volume Profile reports the OHLC allocation approximation": "OHLC proxy" in page and "TPO · OHLC range allocation" in page,
        "Order-flow proxies are identified as proxies": "Cumulative Delta Proxy" in page and "Tick Bid/Ask" in page and "Bid/Ask Tick Data" in page,
        "Footprint and imbalance are not faked without Level-2 data": "Footprint data unavailable" in page and "Bid/Ask imbalance unavailable" in page,
        "Economic calendar does not display hard-coded events": "خوراک رویدادهای دارای مجوز متصل نیست" in page and "رویدادهای نمونه یا زمان‌بندی تأییدنشده نمایش داده نمی‌شود." in page and "not scraped or republished" in page,
        "Strategy metrics are sourced from saved backtest runs": "selectedPerformanceRun" in page and "performanceMetrics?.total_return_pct" in page and "performanceMetrics?.max_drawdown_pct" in page,
        "The full selected dataset is passed to analytics": "bars={bars}" in workbench,
        "Save Layout persists user preferences locally": "quantumtrade.market-analysis.layout.v1" in page and "localStorage.setItem" in page,
        "Strategy details have a working dialog action": "setShowAllStrategies(true)" in page and 'role="dialog"' in page,
        "No random or screenshot-specific prices or calendar events are injected": "Math.random" not in page and all(value not in page for value in ("2,348.75", "2,351.80", "2,347.20", "2,345.20", "14:30", "CPI m/m", "FOMC Minutes", "Jobless Claims")),
        "Responsive quick navigation includes Market Analysis and ICT Analysis": 'label: "Market"' in sidebar and 'id: "market-analysis"' in sidebar and 'id: "ict-analysis", label: "ICT"' in sidebar,
    }

    failed = [label for label, passed in checks.items() if not passed]
    if failed:
        print("Market Analysis contracts: FAIL")
        for item in failed:
            print(f"- {item}")
        return 1
    print(f"Market Analysis contracts: PASS ({len(checks)} contracts)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
