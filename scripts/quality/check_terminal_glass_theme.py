from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
layout = (ROOT / "apps/web/app/layout.tsx").read_text(encoding="utf-8")
theme = (ROOT / "apps/web/components/terminal/TerminalGlassTheme.css").read_text(encoding="utf-8")
workbench = (ROOT / "apps/web/components/QuantWorkbench.tsx").read_text(encoding="utf-8")

pages = {
    "market-analysis": ("MarketAnalysisPage.tsx", "market-analysis-page", "ma-card"),
    "ict-analysis": ("ICTAnalysisPage.tsx", "ict-analysis-page", "ict-glass-card"),
    "price-action": ("PriceActionPage.tsx", "price-action-page", "pa-analytics-card"),
    "volume-profile": ("VolumeProfilePage.tsx", "vp-page", "vp-glass-card"),
    "footprint": ("FootprintPage.tsx", "fp-page", "fp-panel"),
    "liquidity-heatmap": ("LiquidityHeatmapPage.tsx", "lh-page", "lh-panel"),
    "news-intelligence": ("NewsIntelligencePage.tsx", "news-intelligence-page", "news-glass-panel"),
    "live-trading": ("LiveTradingWorkspace.tsx", "live-trading-workspace", "live-chart-card"),
}

assert 'import "../components/terminal/TerminalGlassTheme.css";' in layout
assert layout.index('TerminalGlassTheme.css') > max(layout.index(name) for name in [
    "FootprintPage.css", "LiquidityHeatmapPage.css", "NewsIntelligencePage.css"
])
assert "--qt-glass-blur: blur(18px) saturate(142%)" in theme
assert "--qt-gold: #E8C77C" in theme
assert "--qt-emerald: #36D49B" in theme

for route, (filename, root_class, panel_class) in pages.items():
    source = (ROOT / "apps/web/components/terminal" / filename).read_text(encoding="utf-8")
    assert root_class in source, f"{route}: expected root class missing from component"
    assert f'data-active-page="{route}"' in theme, f"{route}: CSS scope missing from shared theme"
    assert f'"{route}"' in workbench, f"{route}: route missing from Workbench"
    assert panel_class in theme, f"{route}: panel skin missing from shared theme"

assert ".reference-terminal .reference-page-content :is(input" in theme
assert "prefers-reduced-motion" in theme
print(f"PASS shared glass theme: {len(pages)} implemented workspaces, common form/control tokens, reduced motion and import order")
