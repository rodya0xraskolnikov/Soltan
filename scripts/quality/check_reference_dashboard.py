#!/usr/bin/env python3
"""Static acceptance checks for the screenshot-led QuantumTrade dashboard phase."""
from __future__ import annotations
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILES = {
    "workbench": ROOT / "apps/web/components/QuantWorkbench.tsx",
    "css": ROOT / "apps/web/app/globals.css",
    "sidebar": ROOT / "apps/web/components/terminal/TerminalSidebar.tsx",
    "header": ROOT / "apps/web/components/terminal/TerminalMarketHeader.tsx",
    "toolbar": ROOT / "apps/web/components/terminal/ReferenceChartToolbar.tsx",
    "chart": ROOT / "apps/web/components/MarketChart.tsx",
    "signals": ROOT / "apps/web/components/terminal/TerminalIntelligenceRail.tsx",
    "panels": ROOT / "apps/web/components/terminal/TerminalDataPanels.tsx",
    "positions": ROOT / "apps/web/components/terminal/TerminalPositionsPanel.tsx",
    "overlays": ROOT / "apps/web/components/terminal/ReferenceChartOverlays.tsx",
}

def main() -> int:
    source = {key: path.read_text(encoding="utf-8") for key, path in FILES.items()}
    checks = {
        "dashboard shell uses reference-only scope": 'className="app-frame reference-terminal"' in source["workbench"],
        "replay state is derived from replayIndex before render and shared by chart and signals": 'const isReplay = replayIndex !== null;' in source["workbench"] and 'isReplay={isReplay}' in source["workbench"] and 'signals={!isReplay && selectedDataset' in source["workbench"],
        "legacy research workspace is opt-in via a disabled-by-default feature flag": "NEXT_PUBLIC_ENABLE_RESEARCH_WORKSPACE === \"true\"" in source["workbench"] and "reference-deferred-workspace" in source["workbench"],
        "reference navigation inventory is present": all(f'label: "{label}"' in source["sidebar"] for label in ("Dashboard", "Live Trading", "Advanced Chart", "Market Analysis", "ICT Analysis", "Price Action", "Volume Profile", "Market Profile", "Order Flow", "Footprint", "Liquidity Heatmap", "News Intelligence", "Economic Calendar", "Market Sentiment", "Strategy Center", "Signal Center", "Backtesting", "Optimization", "Paper Trading", "MetaTrader 5", "Trade Journal", "Risk Management", "AI Analyst", "Settings")),
        "brand and symbol artwork are included": 'quantumtrade-reference-mark.png' in source["css"] and 'quantumtrade-reference-avatar.png' in source["css"],
        "market header exposes price, quote, session and regime": all(value in source["header"] for value in ("خرید (Bid)", "فروش (Ask)", "اسپرد", "رژیم بازار", "سشن")) and "terminal-price-triangle" in source["header"],
        "toolbar includes all reference actions": all(value in source["toolbar"] for value in ("Indicators", "Alert", "Replay", "Publish", "onFullscreen", "onDrawingAction")),
        "drawing actions are connected to chart engine": all(value in source["chart"] for value in ("horizontal", "trendline", "measure", "drawingHistoryRef", "drawingRedoRef")),
        "reference vertical drawing toolbar exposes functional advanced tools": all(value in source["chart"] for value in ("Parallel channel", "Price range", "Fibonacci retracement", "Text annotation", "Magnet snap", "Zoom in")) and source["chart"].count('className="chart-drawing-toolbar"') == 1,
        "reference toolbar uses eight SVG drawing actions": all(f'name="{icon}"' in source["toolbar"] for icon in ("undo", "pencil", "pen", "wave", "polyline", "brush", "lasso", "redo")),
        "reference grid ratios and measurements exist": all(value in source["css"] for value in ("grid-template-columns: minmax(0,1fr) 338px", "grid-template-rows: 497px 194px", "height: 702px", "grid-template-columns: 31fr 31fr 38fr")),
        "reference palette and typography are scoped to the trading terminal": all(value in source["css"] for value in ("--qt-bg-base: #050A18", "--qt-bg-panel: #0A1124", "--qt-blue: #1F6FFF", "--qt-green: #12D98B", "font: 700 30px/1 Inter", "font: 400 14px/1 Inter")),
        "volume profile levels are source-derived and estimate-labelled": all(value in source["signals"] + source["panels"] + source["workbench"] + source["overlays"] for value in ("VAH", "POC", "VAL", "estimated", "Trade-level data required")),
        "chart overlays derive FVG, order blocks, BOS and liquidity from OHLC": all(value in source["overlays"] for value in ('kind: "fvg"', "order-block", "StructureBreak", "findEqualLevel", "20-bar close breakout")),
        "unavailable account data is not fabricated": 'accountConnected={false}' in source["workbench"] and 'Balance' in source["positions"] and '—' in source["positions"],
        "unavailable news is explicit": "News feed not connected" in source["signals"] and "No sentiment percentage is inferred" in source["signals"],
        "responsive reference breakpoints exist": all(value in source["css"] for value in ("@media (max-width: 1440px)", "@media (max-width: 1280px)", "@media (max-width: 1024px)", "@media (max-width: 760px)")),
        "panel layout is persisted and reorderable": "quantumtrade-microstructure-layout-v2" in source["panels"] and "onDragStart" in source["panels"],
        "account footer displays placeholders only": 'reference-footer-pnl">—' in source["workbench"],
    }
    failed = [name for name, passed in checks.items() if not passed]
    if failed:
        print("Reference dashboard acceptance: FAIL")
        for name in failed:
            print(f"- {name}")
        return 1
    print(f"Reference dashboard acceptance: PASS ({len(checks)} contracts)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
