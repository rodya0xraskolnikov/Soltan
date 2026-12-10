# QuantumTrade — Executive Dashboard v7 Implementation Report

## Scope

The Dashboard in the supplied v6 source archive has been reworked into a dedicated Executive Command Center based on the approved Dashboard v2 concept and the master project specification. This is a source-code implementation, not only a design image or a CSS-only recolor.

## Implemented

### Page architecture
- Added `apps/web/components/terminal/ExecutiveDashboard.tsx` as a dedicated dashboard page component.
- Routed the Dashboard page in `QuantWorkbench.tsx` to the new component.
- Kept the other workspaces on their existing page components and routes; the new Dashboard does not replace the Live Trading workspace.
- Dashboard Fullscreen targets the executive market chart rather than the old chart container.

### Layout and hierarchy
- Three-region layout: intelligence rail, central workspace, persistent Persian navigation.
- Left rail: Market Regime, Data & Connections, AI Market Brief.
- Central heading and period selector: Today / 24H / 7D.
- Four KPI cards: XAUUSD Change, 48-bar Return σ, Active Signals, Data Quality.
- Main XAUUSD chart with toolbar rail, OHLC line, timeframe/layer chips, candlesticks, volume, market structure, ICT/price zones and integrated Volume Profile.
- Analytical row: Multi-Timeframe Bias, Key Market Levels, Signal Intelligence.
- Lower row: News & Economic Risk, Sentiment / Observed Market Reaction, Strategy Monitor.
- System footer: WebSocket, MT5, PostgreSQL, API, last update, data age and sample/live provenance badge.
- Persian RTL right navigation with primary and secondary groups.

### Visual system
- Dashboard surfaces use layered navy/teal translucent fills, backdrop blur and saturation, fine blue-gray borders, top-edge reflections and multi-layer shadows.
- Champagne gold is reserved for selection and primary actions; emerald/cyan/red retain financial meaning.
- Dashboard styles are scoped and do not impose the executive layout on other workspaces.
- The shared terminal theme remains in place for the eight implemented workspaces.
- Responsive rules cover desktop, compact desktop, tablet and mobile; no horizontal overflow was found in the representative layout probe at 1920, 1648, 1376, 1024 and 390 pixel widths.

### Data and safety behavior
- `?uiPreview=reference` is an explicit, opt-in reference preview. Sample values and illustrative signals are marked `SAMPLE DATA · NOT LIVE`.
- Selecting a Dataset does not silently disable the explicit reference-preview mode.
- In operational mode, KPI and chart values are derived from the selected Dataset, live quote and current system state where those sources exist.
- The 48-bar volatility metric is calculated from log returns and labeled as unannualized; it is not represented as annualized volatility.
- Active signal count is derived from stored signal markers within the selected date range.
- Multi-timeframe views use matching available Datasets; absent timeframe confirmation is shown as not evaluated rather than fabricated.
- Key levels and the Volume Profile are derived from available bars and their declared volume provenance.
- News, economic calendar, AI briefing, order-flow and OOS strategy evidence are not fabricated when the relevant live source/evaluation is unavailable. The UI exposes unavailable or sample states explicitly.
- The saved backtest monitor displays stored net P&L rather than mislabeling it as out-of-sample expectancy.
- System-status access uses the declared `SystemStatus` contract; no undeclared `api_env` property is referenced.
- MT5 forming-bar data is passed through the canonical MarketBar serializer.

## Layout probe

The CSS was loaded in Chromium with a representative Dashboard DOM matching the project class structure. This is a CSS/layout probe, not a complete Next.js/React application screenshot.

### 1648 × 928

| Element | x | y | width | height |
|---|---:|---:|---:|---:|
| Main page content | 15 | 130 | 1427 | 784 |
| Left intelligence rail | 15 | 130 | 302 | 734 |
| Central workspace | 329 | 130 | 1113 | 734 |
| Main chart | 329 | 242 | 1113 | 285.3 |
| Analytical row | 329 | 535.3 | 1113 | 182.1 |
| Bottom analysis row | 329 | 725.4 | 1113 | 138.6 |
| System footer | 15 | 872 | 1427 | 42 |
| Persian navigation | 1453 | 91 | 180 | 825 |

### 1376 × 768

| Element | x | y | width | height |
|---|---:|---:|---:|---:|
| Main page content | 12 | 117 | 1180 | 636 |
| Left intelligence rail | 12 | 117 | 270 | 592 |
| Central workspace | 290 | 117 | 902 | 592 |
| Main chart | 290 | 213 | 902 | 226.8 |
| Analytical row | 290 | 446.8 | 902 | 145 |
| Bottom analysis row | 290 | 598.8 | 902 | 110.2 |
| System footer | 12 | 717 | 1180 | 36 |
| Persian navigation | 1195 | 91 | 166 | 665 |

The 1376px compact desktop variant slightly reduces rail/navigation widths and compresses the analytical rows to preserve the hierarchy without horizontal overflow.

## Validation results

- 14/14 `scripts/quality/check_*.py` checks passed.
- 45 Python tests across `scripts/quality/test_*.py` passed.
- Executive Dashboard acceptance: 30 contracts passed.
- Phase 2 Design System: 16 required contracts plus light-token and semantic-contrast checks passed.
- Shared terminal glass theme: 8 implemented workspaces passed.
- TypeScript/TSX syntax transpilation: 5 changed TSX files passed.
- PostCSS parsing: `globals.css` (3811 top-level rules) and `TerminalGlassTheme.css` (374 top-level rules) passed.
- Price Action engine smoke: 15 assertions passed.
- Volume Profile engine smoke: 27 assertions passed.
- Footprint UI contract smoke: 17 assertions passed.
- Liquidity Heatmap UI contract smoke: 27/27 passed.
- ICT runtime smoke: 12 assertions passed using a temporary generated-schema declaration; the temporary declaration was removed after the test.

## Known blockers / not claimed as complete

1. Full `npm install`, Next.js build and full project TypeScript typecheck were not completed in this environment. Workspace installation timed out while accessing the npm registry. The archive does not contain the generated `apps/web/lib/api-schema.d.ts`; normal project scripts generate it with `openapi-typescript` after dependencies are installed.
2. The News Intelligence smoke reaches its UI assertions but fails its final artifact check because `docs/preview/news-intelligence-browser-preview.html` is absent from the supplied v6 archive. This is an existing missing preview artifact, not a Dashboard test failure.
3. The Chromium measurements above validate CSS and geometry against a representative DOM matching project classes. They do not establish a full React runtime screenshot comparison. A final browser screenshot of the running Next.js app remains necessary after dependencies are installed locally.

## Local run

From the repository root, using the project's declared Node 22 / npm 10 toolchain:

```bash
npm install --workspace=apps/web --include=dev
npm run contracts:generate --workspace=apps/web
npm run dev --workspace=apps/web
```

Open:

```text
http://localhost:3000/?uiPreview=reference
```

The preview query is intentionally explicit and sample data remains labeled as non-live.
