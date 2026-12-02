# Exact Reference Dashboard — XAUUSD Trading Terminal

**Date:** 2026-11-05  
**Reference:** User-provided 1536 × 1024 screenshot and `UI/UX Design Specification — Master Design Document`

## Scope of this phase

The dashboard route is now a single chart-centric trading terminal. The visual target is the supplied screenshot, not the earlier research-workbench layout. The screen is organized into the same five visible regions: left navigation, market header, chart toolbar, chart/intelligence workspace, and bottom trading/account workspace.

At the 1536 × 1024 reference viewport, the implementation targets these proportions:

| Region | Target |
|---|---:|
| Sidebar | 190 px wide |
| Brand / market header | 80 px high |
| Chart toolbar | 52 px high |
| Right intelligence rail | 338 px wide × 702 px high |
| Main chart | 497 px high |
| Bottom analytics row | 194 px high; 31 / 31 / 38 distribution |
| Positions and account row | 93 px high |
| Bottom account strip | 39 px high |

The chart column and right rail are responsive rather than fixed to a single screen width. Tablet and mobile breakpoints collapse the desktop composition without changing the desktop reference proportions.

## Visible dashboard components

- `TerminalSidebar`: the exact flat navigation sequence shown in the screenshot, plus the System Status block. The current Dashboard item is active. Other navigation entries remain in the visual navigation but their destinations are paused for this stage.
- `TerminalMarketHeader`: instrument, price, change, Bid, Ask, Spread, market session, regime, notifications, profile, theme switch, and sign out. Brand artwork and avatar crops are sourced from the user-provided reference image.
- `ReferenceChartToolbar`: dataset search, timeframe selection, indicator selection, locally persisted price alerts, historical replay, eight SVG drawing shortcuts, undo/redo, layout selector, fullscreen, and browser-local layout save. Multi-chart modes remain disabled for a later phase.
- `MarketChart`: existing Lightweight Charts engine, real Dataset bars, Inter-first chart typography, the specified #060C1C plot / #12203C grid / #12D98B and #FF3B5C candle palette, live quote path when the dataset is a synchronized MT5 snapshot, indicators, strategy signal markers, backtest/fill markers, history loading, chart resize, drawing tools, and replay. The vertical toolbar now includes select, trendline, horizontal level, three-point parallel channel, two-point price range, Fibonacci retracement, text-at-price annotation, OHLC magnet snap, price/time measure, zoom in/out, fit history, and clear drawings. The existing TradingView Advanced Charts integration remains optional and license-gated.
- `ReferenceChartOverlays`: OHLC information, visible layer legend, and a candle-volume-allocation profile with POC / VAH / VAL labels. When source bars support them, it also derives candidate FVG zones from the three-candle gap rule, Order Blocks from the last opposite candle before a 20-bar close breakout, BOS annotations from a 20-bar close breakout, and equal-high/equal-low liquidity candidates using an ATR × 0.25 tolerance. These are OHLC-derived annotations, not calibrated signals or independent proof of institutional activity.
- `TerminalIntelligenceRail`: Smart Signals and News & Sentiment. Actual strategy markers may be displayed; unavailable values are not substituted with demo signals. News and sentiment remain visibly unavailable until a licensed feed is configured.
- `TerminalDataPanels`: Volume Profile, Footprint, and Order Book, with collapsible and draggable cards. Volume Profile is explicitly identified as an OHLC-range allocation estimate. Footprint and Order Book stay in empty/disabled states until trade-level aggressor data and a depth provider are available.
- `TerminalPositionsPanel`: Positions / Orders / Trade History / Journal tabs and the compact four-column Balance / Equity / Margin / Free Margin mini-panel. The area is read-only until a verified MT5 account endpoint provides account and position data.

## Interactions implemented

- Dataset search selects a real dataset already known to the API. Timeframe selection selects a matching dataset; when no matching dataset exists, the user receives an explicit notice.
- Indicator toggles use the existing calculation API and update the chart when a response is available.
- Price alerts are stored in the current browser and trigger only when a verified live quote crosses the configured price after the alert has been armed. Historical Dataset closes do not trigger them. They are not server-side or cross-device alerts.
- Replay advances through the selected historical bars and can be paused or scrubbed.
- Horizontal line, trendline, three-point parallel channel, two-point price range, Fibonacci retracement, text-at-price annotation, OHLC magnet snap, measure, zoom, undo, redo, clear, and fit-content tools are connected to the chart engine. Drawings are currently in-memory for the active chart session; server-side drawing persistence is not claimed.
- Chart height and width can be resized. Bottom analytic cards can be dragged to reorder, toggled, and saved in browser storage.
- Fullscreen uses the browser Fullscreen API. Publish saves the current chart layout in local browser storage; it does not publish to a social feed or server.
- Positions tabs can be selected and refreshed, but order modification / execution remains unavailable because no verified live account execution endpoint is enabled.

## Deferred modules

Modules and research surfaces that were part of the prior workbench but are not present in the reference screen are not mounted in the primary dashboard composition during this phase. Their existing source files, API routes, strategy definitions, backtest workflows, risk logic, and documentation are retained for subsequent modification. The visible sidebar labels match the screenshot; destinations outside the Dashboard view report that the module is paused rather than opening an unfinished page.

## Data integrity and safety boundaries

- No example signal, confidence percentage, news headline, sentiment score, Bid/Ask quote, order-book row, MT5 balance, equity, margin, or position is fabricated. When the corresponding source is unavailable the UI shows a clear unavailable state.
- Dataset close prices are labeled as historical Dataset data, not live quotes. Bid / Ask / Spread are shown only when a connected quote is available.
- XAUUSD spot tick volume is not represented as consolidated global exchange volume. The chart/panel volume profile is explicitly labeled as an estimate where OHLC allocation is used.
- Footprint needs trade-level Bid/Ask or aggressor-side data. Order Book requires a real L2 / Market-by-Order provider. These panels remain staged until their prerequisites exist.
- News and calendar ingestion remain disabled until provider rights and credentials are configured.
- MT5 account state is not inferred from snapshot connectivity. Live order execution remains disabled.

## Validation

- `scripts/quality/check_reference_dashboard.py`: 19 reference-layout/component contracts pass.
- `scripts/quality/check_phase2_design_system.py`: pass.
- `scripts/quality/check_phase1_scope.py`: pass.
- `scripts/quality/check_typography.py`: pass.
- Python quality test suite: 20 passed. API: 94 passed and 2 PostgreSQL integration tests skipped (no `TEST_POSTGRES_URL`). MT5 Agent: 21 passed.
- CSS parsed using `tinycss2`: 1,298 top-level rules, zero parse errors when Tailwind’s declaration-only `@theme` block is excluded from generic CSS rule parsing.
- TypeScript syntax parsed for 22 TS/TSX files: zero syntax diagnostics. This is a syntax pass, not a semantic typecheck.
- The API-generated strategy type aliases were separated into Input and Output types to match the committed OpenAPI contract. The desktop reference geometry is 190px sidebar; 225px brand header cell; 80px market header; 52px chart toolbar; content at x=198; chart/drawing column width 972px with a 52px tool strip and 920px plot/price-axis area; right rail at x=1182, 338px wide; 497px chart / 194px analytics rows; positions at y=855 with 93px height; 39px footer at y=985.
- API tests: 94 passed, 2 PostgreSQL integration tests skipped because `TEST_POSTGRES_URL` is not configured; MT5 Agent tests: 21 passed.
- Full Next.js typecheck, ESLint, and production build are **not confirmed** in this environment because `npm ci` did not complete before the environment timeout (the partial `node_modules` directory was removed from the delivery archive). PostgreSQL integration and browser E2E remain environment-dependent and are not claimed as passed.
