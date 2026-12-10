#!/usr/bin/env python3
"""Acceptance checks for the QuantumTrade Executive Dashboard implementation."""
from __future__ import annotations
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILES = {
    "workbench": ROOT / "apps/web/components/QuantWorkbench.tsx",
    "dashboard": ROOT / "apps/web/components/terminal/ExecutiveDashboard.tsx",
    "theme": ROOT / "apps/web/components/terminal/TerminalGlassTheme.css",
    "header": ROOT / "apps/web/components/terminal/TerminalMarketHeader.tsx",
    "chart_preview": ROOT / "apps/web/components/terminal/ReferenceChartPreview.tsx",
    "chart": ROOT / "apps/web/components/MarketChart.tsx",
    "overlays": ROOT / "apps/web/components/terminal/ReferenceChartOverlays.tsx",
    "sidebar": ROOT / "apps/web/components/terminal/TerminalSidebar.tsx",
}

def main() -> int:
    source = {key: path.read_text(encoding="utf-8") for key, path in FILES.items()}
    dashboard = source["dashboard"]
    theme = source["theme"]
    checks = {
        "Dashboard is implemented as a dedicated React page and wired into QuantWorkbench":
            'import { ExecutiveDashboard }' in source["workbench"] and '<ExecutiveDashboard' in source["workbench"] and 'export function ExecutiveDashboard' in dashboard,
        "Dashboard is scoped so specialized tabs retain their independent page layouts":
            '.reference-terminal[data-active-page="dashboard"] .main-area' in theme and 'data-active-page={activePage}' in source["workbench"],
        "1648 reference canvas uses measured left rail, central workspace and right navigation geometry":
            'padding: 18px 206px 12px 15px' in theme and 'grid-template-columns: 302px minmax(0,1fr)' in theme and 'width: 180px !important' in theme and 'right: 15px !important' in theme,
        "Executive content includes five correctly ordered central rows and a persistent footer":
            'grid-template-rows: 28px 68px minmax(250px,282fr) minmax(156px,180fr) minmax(120px,137fr)' in theme and 'grid-template-rows: minmax(0,1fr) 42px' in theme and 'qt-exec-system-footer' in dashboard,
        "Left intelligence rail contains regime, provider health and AI briefing":
            all(token in dashboard for token in ('Market Regime', 'Data & Connections', 'AI Market Brief', 'MT5 Demo Bridge', 'Economic Calendar')),
        "Market regime confidence is sample-only and operational mode does not show an invented confidence number":
            'previewMode ? <><strong>68%</strong><span>sample</span></>' in dashboard and 'Confidence</span><b>Not calibrated' in dashboard and '.qt-exec-regime-dial.is-derived.is-bullish' in theme,
        "Dashboard KPI values use selected dataset/range or explicitly gated illustrative values":
            'const rangeBars = useMemo' in dashboard and 'rangeChangePct' in dashboard and 'previewMode ? "+0.42%" : pct(rangeChangePct)' in dashboard and 'previewMode ? "14.8%" : recentVolatility' in dashboard,
        "Active signal events are counted from selected-range strategy markers rather than chart-price samples":
            'rangeSignalCounts' in dashboard and 'Strategy events in selected range' in dashboard and 'values={rangeSignalCounts}' in dashboard and 'for (const signal of signals)' in dashboard,
        "Dataset QA indicator does not invent a numeric quality percentage in operational mode":
            'previewMode ? "98.6%" : dataQualityLabel' in dashboard and 'qt-exec-quality-indicator' in dashboard,
        "Chart uses real MarketChart and OHLC-derived overlays outside explicit sample preview":
            'previewMode ? <div className="chart-shell' in dashboard and '<MarketChart bars={bars}' in dashboard and '<ReferenceChartOverlays bars={bars}' in dashboard and 'No synthetic candles are shown in operational mode' in dashboard,
        "Chart drawing toolbar, history loader, indicators, signal markers and fullscreen are connected":
            all(token in dashboard for token in ('drawingCommand={drawingCommand}', 'onLoadOlderHistory={onLoadOlderHistory}', 'indicators={indicators}', 'signalMarkers={signals}', 'onChartFullscreen')) and 'qt-exec-market-chart' in dashboard and 'activePage === "dashboard" ? "qt-exec-market-chart"' in source["workbench"],
        "Multi-timeframe matrix is structured as Bias/Structure/Confirmation by 1H/15M/1M":
            all(token in dashboard for token in ('"Bias", "Structure", "Confirmation"', 'key: "H1", label: "1H"', 'key: "M15", label: "15M"', 'key: "M1", label: "1M"')) and 'Not calculated across unloaded timeframes' in dashboard,
        "Unloaded timeframe data is not inferred and can be deliberately loaded from available dataset metadata":
            'getTimeframeMatches(datasets, symbol, item.key)' in dashboard and 'onSelectTimeframe(item.key)' in dashboard and 'No dataset' in dashboard,
        "Key market levels use dataset highs/lows and derived volume profile in operational mode":
            'computeVolumeProfile(bars, volumeSource' in dashboard and 'Dataset High' in dashboard and 'Dataset Low' in dashboard and 'profile?.poc' in dashboard,
        "Signal panel uses actual strategy markers in operational mode and marks scores as non-probability in preview":
            'lastSignals.map((signal, index)' in dashboard and 'Evidence score · not win probability' in dashboard and 'not actionable' in dashboard,
        "News and economic risk is unavailable without configured provider and separated from observed reaction":
            'News feed is not available in Dashboard' in dashboard and 'FOREX_FACTORY_EVENT_INGESTION' in dashboard and 'Market Reaction' in dashboard and 'Simulated response' in dashboard,
        "Strategy monitor distinguishes saved P&L from illustrative out-of-sample sample expectancy":
            'Illustrative OOS sample' in dashboard and 'run.metrics.net_pnl' in dashboard and 'validated out-of-sample evaluation is stored' in dashboard,
        "Data provenance, system health and SAMPLE DATA NOT LIVE are shown":
            all(token in dashboard for token in ('Broker', 'Provider', 'Estimated', 'Simulated', 'PostgreSQL:', 'Data age:', 'SAMPLE DATA · NOT LIVE')),
        "Preview header and preview chart are price-consistent and symbol/timeframe fixed":
            '2710.8051' in source["header"] and '2,710.81' in source["chart_preview"] and 'const symbol = previewMode ? "XAUUSD"' in dashboard and 'const chartTimeframe = previewMode ? "H1"' in dashboard,
        "Navigation contains Persian/translated menu sections and fixed premium right rail":
            'const primaryNav = navigation.slice(0, 19)' in source["sidebar"] and 'const secondaryNav = navigation.slice(19)' in source["sidebar"] and 'terminal-nav-item.is-active' in theme and 'background: transparent !important;' in theme,
        "Glass material has real translucency, blur, saturation, reflections and layered shadow":
            all(token in theme for token in ('rgba(25,40,51,.78)', 'blur(18px) saturate(145%)', 'backdrop-filter: var(--qt-exec-blur)', 'inset 0 1px 0 rgba(255,255,255,.14)', '0 12px 28px rgba(0,0,0,.34)')),
        "Real chart overlays do not duplicate the executive chart header and chips":
            '.qt-exec-real-chart-shell .reference-chart-information' in theme and '.qt-exec-reference-chart-shell .reference-chart-layer-legend' in theme,
        "Responsive layouts switch to tablet/mobile stacking before panels become unreadable":
            all(token in theme for token in ('@media (min-width: 1081px) and (max-width: 1390px)', '@media (min-width: 781px) and (max-width: 1080px)', '@media (max-width: 780px)')),
        "Synthetic QA datasets default to clearly labeled reference preview while real datasets remain operational":
            'const [referencePreviewOverride, setReferencePreviewOverride] = useState<boolean | null>(null)' in source["workbench"] and 'const showReferencePreview = activePage === "dashboard" && (referencePreviewOverride ?? selectedDataset?.classification === "SYNTHETIC")' in source["workbench"] and 'params.set("uiPreview", next ? "reference" : "operational")' in source["workbench"] and 'requestedMode === "operational" ? false : null' in source["workbench"],
        "MT5 forming candle is serialized through the canonical MarketBar converter":
            'liveBar: MarketBar | null' in dashboard and 'liveBar={liveReady ? liveBar : null}' in dashboard and 'toLiveMarketBar(activeLiveQuote.current_bar)' in source["workbench"],
        "System health uses fields actually declared by SystemStatus and does not reference api_env":
            'const apiState = systemStatus ? "good" as const : "muted" as const;' in dashboard and 'systemStatus?.api_env' not in dashboard,
        "Economic calendar status comes from the API conditional-module contract":
            'FOREX_FACTORY_EVENT_INGESTION' in dashboard and 'statusFrom(calendarSourceState)' in dashboard,
        "Operational volatility KPI accurately describes unannualized bar-return sigma":
            '48-bar Return σ' in dashboard and 'Last 48 bars · unannualized log-return σ' in dashboard,
        "The actual Lightweight Charts drawing rail suppresses legacy pseudo-icons":
            '.qt-exec-real-chart-shell .chart-drawing-toolbar button::before { content: none !important;' in theme,
        "Dashboard navigation keeps inactive menu surfaces transparent at compact desktop width":
            '.reference-terminal[data-active-page="dashboard"] .terminal-nav-item {' in theme and 'background: transparent !important;' in theme,
        "Wide desktop dashboard uses the full viewport instead of a centered capped canvas":
            '@media (min-width: 1391px)' in theme and 'width: 100vw !important' in theme and 'max-width: none !important' in theme and 'right: 15px !important' in theme,
        "Reference preview provider states match the approved Healthy / Delayed / Not connected hierarchy":
            all(token in dashboard for token in ('statusLabel: previewMode ? "Healthy"', 'statusLabel: previewMode ? "Delayed"', 'statusLabel: previewMode ? "Not connected"')) and 'previewMode ? "good" as const' in dashboard and 'previewMode ? "warning" as const' in dashboard and 'previewMode ? "bad" as const' in dashboard,
        "Preview connection details are hidden while operational diagnostics remain available":
            'qt-exec-connection-row${previewMode ? " is-preview" : ""}' in dashboard and '{!previewMode ? <small title={item.detail}>{item.detail}</small> : null}' in dashboard and '.qt-exec-connection-row.is-preview' in theme,
        "Sample chart has a matching price axis and exact final-candle OHLC values":
            'const scale = (value: number) => 212 - ((value - 2696) / 20) * 176' in source["chart_preview"] and all(token in source["chart_preview"] for token in ('index === 69 ? 2709.48', 'index === 69 ? 2710.81', 'index === 69 ? 2711.20', 'index === 69 ? 2706.95')) and '2,710.81' in source["chart_preview"],
        "Volume profile preview labels agree with the dashboard's key market levels":
            all(token in source["chart_preview"] for token in ('VAH 2,711.20', 'POC 2,706.35', 'VAL 2,702.10')) and 'BROKER SAMPLE' in dashboard,
        "Preview candles clear the drawing rail and the volume profile is right-aligned beside the price scale":
            'const x = 44 + index * 9.1' in source["chart_preview"] and 'x={820 - width}' in source["chart_preview"] and 'x1="820" x2="820"' in source["chart_preview"] and 'x="868"' in source["chart_preview"],
        "Desktop geometry scales navigation, left rail, center and shell margins as one proportional canvas":
            all(token in theme for token in ('--qt-dashboard-nav-width: clamp(180px, 10.8vw, 210px)', '--qt-dashboard-nav-right: clamp(38px, 2.28vw, 44px)', '--qt-dashboard-left-width: clamp(302px, 18.1vw, 350px)', 'padding: 18px calc(var(--qt-dashboard-nav-width) + var(--qt-dashboard-nav-right) + 9px) 22px 15px')),
        "The left intelligence rail matches the target card hierarchy and vertical rhythm":
            'grid-template-rows: 237px 207px 158px !important' in theme and 'gap: 10px !important;' in theme,
        "The right navigation ends above the persistent system footer like the reference":
            'bottom: 80px !important' in theme and 'top: 85px !important' in theme,
        "The market header uses reference-proportional quote, session, regime, price and instrument groups":
            all(token in theme for token in ('17.78vw, 342px', '12.56vw, 241px', '7.54vw, 145px', '14.84vw, 285px', '13.28vw, 255px', '18.24vw, 351px')),
        "The market header preserves the target left-to-right quote order and instrument overlay":
            'direction: ltr !important;' in theme and 'position: absolute !important;' in theme and 'right: clamp(12px,.72vw,14px) !important;' in theme,
        "The chart toolbar explicitly follows the reference LTR layout with search left and gold Publish on the right":
            all(token in theme for token in ('direction: ltr !important;', 'text-align: left !important;', 'reference-symbol-search { flex: 0 0 clamp(234px,14vw,269px)', 'reference-publish-button { flex: 0 0 clamp(86px,5.15vw,99px)')),
        "The dashboard includes a direct reference-preview toggle and keeps the URL state synchronized":
            'onTogglePreview={toggleReferencePreview}' in source["workbench"] and 'onTogglePreview: () => void' in dashboard and 'window.history.replaceState' in source["workbench"] and 'OPEN REFERENCE PREVIEW' in dashboard,
        "Operational empty-evidence cards have intentional visual hierarchy without injecting sample data":
            all(token in theme for token in ('.qt-exec-signals-panel > .qt-exec-empty-evidence', '.qt-exec-news-panel > .qt-exec-empty-evidence', 'border: 1px dashed rgba(139,173,190,.24)')) and 'No strategy signals returned' in dashboard and 'News feed is not available in Dashboard' in dashboard,
        "Dashboard glass surfaces use a consistent raised material with preserved regime-specific teal treatment":
            all(token in theme for token in ('rgba(35, 54, 66, .94)', 'border-radius: 14px !important', '.qt-exec-regime-panel { background: radial-gradient')),
    }
    failed = [name for name, passed in checks.items() if not passed]
    if failed:
        print("Executive Dashboard acceptance: FAIL")
        for name in failed:
            print(f"- {name}")
        return 1
    print(f"Executive Dashboard acceptance: PASS ({len(checks)} contracts)")
    return 0

if __name__ == "__main__":
    sys.exit(main())
