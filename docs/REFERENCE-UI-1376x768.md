# QuantumTrade — 1376 × 768 Reference UI Reconstruction

## Purpose and entry point

The desktop Dashboard has a dedicated layout for the supplied 1376 × 768 QuantumTrade reference. The implementation uses the reference image already included at `apps/web/public/ui-preview.jpg` (1376 × 768) as the visual target. Dashboard-specific rules are scoped to `.reference-terminal[data-active-page="dashboard"]` and the compact desktop viewport band; the other analysis workspaces retain their own layouts.

Start the app from `apps/web` and open:

```text
http://localhost:3000/?uiPreview=reference
```

`uiPreview=reference` is an explicit visual-fixture mode. Example prices, Footprint/Order Book rows, sample signals and the equity sparkline are visibly marked as reference preview / not live. Selecting a real Dataset disables the preview fixtures and returns all modules to their source-gated operational behavior.

## Geometry contract

| Region | Target geometry |
|---|---:|
| Viewport | 1376 × 768 px |
| Outer horizontal margins | 20 px |
| Left intelligence rail | 245 px wide; 234 / 222 / 133 px cards; 11 px gaps |
| Central workspace | 918 px wide at the target viewport; 11 px gutters around it |
| Right Persian navigation | 151 px wide; 20 px right inset; top at y=91 px |
| Top market header | x=20 px, y=18 px, 50 px high |
| Chart toolbar | y=91 px, 43 px high; 23 px gap after market header |
| Dashboard content | y=144 px, 612 px high |
| Main chart | 302 px high |
| Analytical row | 154 px high; 1.03:1:1 columns (Volume Profile / Footprint / Order Book) |
| Bottom positions/account row | 133 px high; 2.05:1 columns |

The desktop shell uses three visual columns: the left intelligence rail, the central chart workspace, and the right Persian navigation. Chart price/time axes and numeric data remain LTR; navigation and Persian labels remain RTL.

## Component-by-component reconstruction

### 1. Global market header

- Left controls: notification bell with count, authenticated username/role and avatar.
- Quote strip: Bid `4,011.95`, Ask `4,012.63`, Spread `0.68` in preview mode.
- Session card: `London / NY · 14:32 UTC` in preview mode; live session/time is calculated in operational mode.
- Market regime: bullish Persian label with four ascending bars in preview mode; operational mode uses the computed market regime.
- Asset block: XAUUSD / طلای نقدی, price `4,012.29`, and `+12.40 (+0.51%)` preview performance.
- Separate geometric QuantumTrade wordmark is placed above the right navigation rail.

### 2. Chart toolbar

- Search input, nine timeframe choices, H1 selected by default, Indicators, Alert, Replay, undo/redo, drawing tools, layout/fullscreen controls and gold Publish action.
- Existing callbacks remain attached to the real chart controls; the 1376 px rules compress their sizing and spacing instead of replacing them with a static toolbar image.

### 3. Left intelligence rail

- Smart Signals: two reference cards with Buy / Buy-Watch states, Watch status, Entry, SL/TP and Confidence & R:R rows. Preview-only example values match the reference; real mode continues to use actual strategy outputs or unavailable states.
- News & Sentiment: compact feed preview, Economic Events row, sentiment gradient with a white marker at 63%, provider row and data-quality footer.
- System Status: Feed, MT5 Snapshot, API and Database rows. The preview can illustrate the reference's green bars; normal mode reflects actual service readiness.

### 4. Main chart

- Chart tool rail, XAUUSD · 1H · FX heading, OHLC/change line and analytical overlay chips.
- Preview-only SVG candlestick scene with 70 deterministic candles, low-contrast grid, bottom volume histogram, volume-at-price profile at the right, VAH/POC/VAL markers and current-price label.
- Overlays include translucent order-block/liquidity regions, a muted FVG zone, BOS annotations and BSL / BSL-SSL labels.
- The top-right badge remains `VP · EST`; a separate unobtrusive label identifies the preview as `REFERENCE PREVIEW · NOT LIVE`.
- When a Dataset is selected, the actual interactive MarketChart and calculated `ReferenceChartOverlays` are used instead of the fixture SVG.

### 5. Analytical cards

- Volume Profile: ten horizontal bins with a highlighted POC cluster, VAH/POC/VAL tags and the reference provenance caption.
- Footprint: four compact Bid × Ask rows, separate Delta heading and compact footer. Example numbers are preview-only.
- Order Book: five two-sided liquidity rows with proportional teal/red bars. Example depths are preview-only; operational mode still requires real Level-2 snapshots.
- Default module toggles match the reference: Volume Profile on, Footprint and Order Book off.

### 6. Positions and account summary

- Positions / Orders / Trade History / Journal tabs, Persian-English table headings, initially empty positions, and the compact footer strip.
- Account Summary shows Equity `4,012.29` and an illustrative sparkline in reference preview. Other account fields remain blank where the reference does not provide values.
- Operational mode only renders an equity line when at least two valid account-equity observations are supplied. It does not invent a performance curve.

### 7. Right Persian navigation

- Nineteen primary rows and five secondary rows, RTL text, thin outline icons and the gold active Dashboard row.
- Assets is disabled because the underlying Assets workspace is not implemented; other page routes continue to use their existing workspaces.

## Main source files

- `apps/web/components/QuantWorkbench.tsx` — URL-gated preview mode, dashboard composition and sample footer values.
- `apps/web/components/terminal/ReferenceChartPreview.tsx` — isolated preview chart SVG, candles, overlays and drawing rail.
- `apps/web/components/terminal/TerminalMarketHeader.tsx` — sample-only quote/session/regime values and source-aware operational values.
- `apps/web/components/terminal/TerminalIntelligenceRail.tsx` — signals, news, sentiment and system statuses.
- `apps/web/components/terminal/TerminalDataPanels.tsx` — Volume Profile, Footprint and Order Book panels.
- `apps/web/components/terminal/TerminalPositionsPanel.tsx` — positions table, account metrics and equity history.
- `apps/web/components/terminal/ReferenceChartOverlays.tsx` — chart overlay rendering and chart mark.
- `apps/web/components/terminal/TerminalSidebar.tsx` — exact 19+5 navigation grouping and brand.
- `apps/web/app/globals.css` — target viewport geometry, typography, colors, chart layers and compact component styling.
- `scripts/quality/check_reference_dashboard.py` — static acceptance contracts for the dashboard reconstruction.

## Data integrity boundaries

The preview values are a visual fixture, not market/account records. The chart's fixture candles and Footprint/Order Book rows must not be used for research, backtesting, signals or order decisions. In normal mode:

- Bid/Ask requires a fresh quote; chart candles require a selected Dataset.
- Volume Profile is calculated only from supported volume fields and retains its estimate/provenance label.
- Footprint requires trade-level bid/ask and aggressor-side information.
- Order Book requires actual market-depth snapshots.
- Signals require strategy-engine output; news/sentiment require a configured provider.
- Account equity and sparkline require synchronized account data.

## Validation completed

- All 13 `scripts/quality/check_*.py` scripts passed.
- `test_reference_dashboard.py` passed (29 contracts).
- `test_workbench_shell_flow.py` passed (5 tests).
- `test_volume_profile_glass_finish.py`, `test_volume_profile_workbench_integration.py` and `test_price_action_workbench.py` exited successfully.
- Price Action engine smoke passed (15 assertions), Volume Profile engine smoke passed (27 assertions), and Liquidity Heatmap UI contract smoke passed (27 assertions).
- TypeScript transpile/syntax checks passed for the 9 edited TS/TSX files. This is syntax validation, not full TypeScript type-checking.
- PostCSS parsed the updated global stylesheet without syntax errors.

## Verification still required

`npm ci` could not complete in the available environment because the npm registry could not be reached (`EAI_AGAIN`). Therefore the Next.js typecheck, production build, and real browser screenshot comparison were not run. The ICT runtime smoke requires the generated `apps/web/lib/api-schema.d.ts`; the News Intelligence UI smoke expects `docs/preview/news-intelligence-browser-preview.html`, both unavailable in the supplied project state. No pixel-perfect browser parity is claimed until the app is started and the rendered screenshot is checked at 1376 × 768.
