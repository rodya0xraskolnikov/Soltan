# QuantumTrade Terminal UI Redesign

**Status:** Implemented frontend shell and dashboard composition  
**Primary instrument:** XAUUSD  
**Visual direction:** Dark, data-dense, chart-centric financial terminal  
**Reference:** `QuantumTrade XAUUSD Trading Dashboard.png` supplied with the redesign request

## 1. Design decisions

The application shell now follows the reference terminal's five-zone hierarchy:

1. Fixed left navigation rail, grouped by product capability.
2. Persistent market header for instrument, available price, source freshness, quote fields, London clock, regime availability, theme and user session.
3. Main chart-first workspace with a flexible chart column.
4. Right intelligence rail for calculated strategy markers, news availability and market-data context.
5. Microstructure capability cards below the chart, followed by the existing data, MT5, strategy, backtest and forward-test workflows.

The target desktop layout uses a 190px navigation rail, an adaptive market header, a flexible chart column and a 300–340px intelligence rail. At tablet widths, navigation collapses to icon-only mode and the intelligence rail moves below the chart. On mobile, the desktop navigation is replaced by a compact bottom navigation and all analytic panels become a single-column flow.

## 2. Design tokens

The global tokens in `apps/web/app/globals.css` define the shared visual language.

| Token | Dark | Light | Purpose |
|---|---|---|---|
| Background | `#070B12` | `#F3F6FA` | Application canvas |
| Sidebar | `#0B101A` | `#EDF2F8` | Navigation surface |
| Panel | `#0D1420` | `#FFFFFF` | Cards and work surfaces |
| Elevated panel | `#121C2A` | `#F7FAFD` | Nested surfaces |
| Border | `#1D2939` | `#CFD8E3` | Dividers and outlines |
| Primary text | `#E8EEF7` | `#162235` | Main labels |
| Secondary text | `#A3AEC0` | `#44556B` | Supporting text |
| Accent | `#2688FF` | `#1465C0` | Navigation and actions |
| Bullish | `#00C98B` | `#087B58` | Positive price / state |
| Bearish | `#FF4D5D` | `#C83243` | Negative price / state |
| ICT / FVG | `#A855F7` | `#7735B6` | Analytical overlays |
| Volume / data | `#29B8E8` | `#087FA8` | Data visualization |
| Warning | `#F59E0B` | `#9A5A00` | Data and connection warnings |

Typography uses the existing Vazirmatn variable font for Persian UI. Market prices and numerical values use tabular numeric formatting where appropriate. Focus rings, reduced-motion behavior and the skip-to-content link are part of the shell.

## 3. Frontend composition

The shell is divided into small presentational components under `apps/web/components/terminal/`:

- `TerminalSidebar.tsx`: grouped navigation, capability states and API / database / MT5 status.
- `TerminalMarketHeader.tsx`: quote-aware market strip, London clock, regime availability, persisted theme control and sign-out.
- `TerminalIntelligenceRail.tsx`: strategy signal markers, explicit news-ingestion status, market context and read-only account/execution state.
- `TerminalDataPanels.tsx`: data-conditional microstructure panels with draggable ordering, keyboard-accessible move controls and local layout persistence.
- `TerminalIcon.tsx`: local, typed SVG icon registry to avoid introducing an icon dependency for the shell.

`QuantWorkbench.tsx` remains the workflow orchestrator because it owns the existing Dataset, indicator, signal, strategy, backtest, MT5 and forward-test state. The redesign composes that behavior into the new workspace rather than rewriting domain actions in a second UI layer. This reduces duplicate state and avoids changing established API contracts.

`ThemeProvider` is mounted at the application root. The Lightweight Charts instance observes the root `data-theme` attribute and applies chart canvas, grid and scale colors when the theme changes. Existing chart resize controls are retained; the chart defaults to a more reference-aligned height and still accepts the original height/width resize callbacks.

## 4. Workspace controls

- The intelligence rail can be hidden to give the chart the full content width.
- The microstructure row can be hidden independently.
- Volume Profile, Footprint/Delta and Order Book cards can be reordered with drag-and-drop or their move-left / move-right buttons. The order is saved in browser local storage.
- Existing chart height/width resize controls and history navigation remain wired to the chart component.
- The mobile bottom navigation links to existing workflow anchors rather than routing to unimplemented pages.

## 5. Data integrity and capability boundaries

The UI deliberately distinguishes implemented features from planned or provider-dependent functionality.

| Capability | Current representation |
|---|---|
| Imported OHLC datasets / data quality | Existing API-backed workflow |
| Strategy definitions and signal calculation | Existing Quant engine-backed workflow; signal markers show only fields returned by the API |
| Backtesting and saved runs | Existing API-backed workflow |
| MT5 snapshot / read-only quote | Displayed only when returned by the MT5 agent and fresh enough |
| Forward test | Explicitly labeled simulation; it does not submit brokerage orders |
| Broker account balance, live positions, live orders | Unavailable in the current read-only agent contract |
| Live order execution | Disabled; no order-send call was added to the UI |
| Volume Profile / Market Profile | Data-dependent and disabled until a compatible source and calculation engine are enabled |
| Footprint / Delta / Absorption | Requires trade-level Bid/Ask and aggressor-side evidence; unavailable from OHLC alone |
| DOM / Order Book / Heatmap | Requires an L2/L3 or market-by-order provider; not inferred from candles |
| News ingestion / sentiment | Not ingested; the external economic calendar is kept separate |
| Market regime / calibrated signal confidence | Not presented as calculated until a verified engine and response contract exist |
| TradingView Advanced Charts | Requires the separately licensed official library; Lightweight Charts remains the available chart engine |

A marker shown in Smart Signals is sourced from the current API signal calculation response. The UI does not manufacture probability, confidence, stop loss, take profit, global spot volume, market depth or account equity. XAUUSD spot remains OTC; broker tick volume and exchange futures volume are not described as consolidated global spot volume.

## 6. Preserved workflows

The redesign keeps the existing behavior and sections for:

- Dataset selection, import, fixture and data-quality inspection.
- OHLC history paging and MT5 live quote overlay when available.
- Calculated indicator requests and existing drawing controls.
- Strategy configuration, validation, versions and saving.
- Signal calculation and chart markers.
- Backtest execution, metrics, equity curve, trade ledger and run history.
- MT5 snapshot status and the read-only host agent.
- Forward-test session creation, monitoring and stop controls.

No change was made to backend order execution semantics. The application remains a research and validation workbench, not a live brokerage terminal.

## 7. Verification performed

- `scripts/quality/check_typography.py` — PASS.
- `python -m unittest discover -s scripts/quality -p 'test_*.py'` — 19 tests PASS.
- TypeScript / TSX transpile parse across the web app source — no syntax diagnostics.

A full Next.js typecheck/build still needs the project's npm dependencies installed. In this environment, `npm ci` did not complete and the `openapi-typescript` executable was not available, so the generated OpenAPI contract and full Next build could not be validated here. This limitation is not represented as a successful build.
