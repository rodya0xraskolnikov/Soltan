## Unreleased — Executive Dashboard v7 (2026-12-09)

- Replaced the legacy Dashboard composition with a dedicated Executive Command Center while keeping the specialist workspaces and their navigation routes independent.
- Added the left intelligence rail (Market Regime, Data & Connections, AI Market Brief), four range-aware KPI cards, a full-width XAUUSD chart, a 1H/15M/1M bias matrix, dataset-derived key levels, evidence-linked strategy markers, News & Economic Risk, Strategy Monitor and a persistent system-health footer.
- Wired the page to existing Dataset, OHLC, volume profile, strategy marker, backtest, MT5 quote and system-status contracts. The MT5 forming candle now passes through the canonical decimal-string MarketBar serializer.
- Kept unsupported AI briefing, News, calendar, calibrated confidence, Order Flow and OOS expectancy unavailable unless source-backed values exist. The URL-gated reference preview is explicitly marked SAMPLE DATA · NOT LIVE.
- Added dashboard-scoped desktop/tablet/mobile geometry and a unified glass surface system; corrected a compact-desktop navigation background collision and duplicate legacy drawing-toolbar pseudo-icons.
- Added 30 Dashboard acceptance contracts and browser geometry probes at 1648×928, 1920×1080, 1376×768, 1024×768 and 390×844. The 1648 reference frame measured 302px left rail, 1113px center workspace, 180px right navigation and 42px system footer with no horizontal document overflow at tested viewports.
- Validation: 14/14 Python quality checkers passed; 15/15 Python test modules exited successfully; Price Action (15), Volume Profile (27), Footprint UI (17) and Liquidity Heatmap UI (27) smoke assertions passed; isolated ICT runtime smoke (12) passed with a temporary generated-schema placeholder. TSX syntax and PostCSS parsing passed.
- Full Next.js build, full project typecheck/lint and actual React screenshot comparison remain unverified: npm dependency installation timed out in this environment and the uploaded source archive does not include generated `apps/web/lib/api-schema.d.ts`. News Intelligence's optional preview-contract smoke also references a missing `docs/preview/news-intelligence-browser-preview.html` file and is unrelated to the Dashboard implementation.

## Unreleased — Footprint UI workstation (2026-11-20)
- Added the dedicated Footprint page to the existing terminal shell and wired the right-sidebar navigation route without duplicating the shared header or navigation.
- Added a specialized cluster workspace with Bid × Ask / Delta / Volume display modes, timeframe selection, selectable cells, DOM ladder, volume profile strip, per-candle Delta, CVD chart, and event filtering.
- Added display-layer toggles for diagonal and stacked imbalance, Candle POC, absorption, exhaustion, and unfinished auction, plus session and price-row aggregation controls.
- Added local CSV export for the demonstration fixture and responsive layouts.
- Added an explicit DEMO / Synthetic Fixture provenance label. No live order book, broker feed, exchange volume or confirmed microstructure detector was activated.
- Added the design reference and module implementation notes under `docs/design/`.
- Verification: TSX syntax transpilation PASS; Footprint UI contract smoke 17 assertions PASS; existing Workbench shell-flow checks 5 PASS; Price Action / Volume Profile / ICT engine smoke tests 15 / 27 / 12 assertions PASS. Full Next.js typecheck/build/lint were not completed because npm registry DNS/network failures prevented dependency installation.

## 2026-11-07 — Persian RTL Glass spacing and navigation refinement

- Reconciled the desktop shell geometry around one grid: 18px outer margins, a 208px right navigation rail, a 14px rail-to-content gutter, a 73px market header and a 74px brand tile.
- Removed the doubled right-side content padding so the main workspace ends at the intended 14px gutter instead of drifting an extra 18px away from the sidebar.
- Reset both physical margins at compact desktop breakpoints to prevent legacy LTR `margin-left` rules from surviving beside the new RTL rail offset.
- Unified Dashboard, Market Analysis and ICT Analysis card spacing and elevation using the shared 10–12px desktop rhythm and tighter 8px mobile rhythm.
- Applied consistent glass surfaces, thin illuminated borders, top-edge reflections, restrained backdrop blur and separate shell/panel/card/floating shadow levels across navigation, page chrome, data cards and popovers.
- Preserved opaque LTR chart plots, axis labels, drawing surfaces and internal chart controls. Kept ICT's chart-first workspace column order intentional while its adjacent information panels remain RTL.
- Added matching light-glass treatments for ICT page chrome and the mobile navigation, plus reduced-transparency fallbacks.
- Updated RTL layout regression checks for the actual geometry and added spacing/elevation-token coverage.

### Validation
- Repository quality suite: 40 passed, 37 subtests passed.
- `check_persian_rtl.py`: passed.
- `check_phase2_design_system.py`: passed (14 required contracts plus light-token and semantic-contrast contracts).
- CSS parser: 0 parse errors. Full browser screenshot validation and npm build/typecheck/lint were not completed in this environment.

## Unreleased — Market Analysis workspace
- Added a dedicated Market Analysis terminal page integrated with the existing QuantumTrade header and 24-item sidebar, using the 1536 × 1024 reference layout and the shared Dark Glass design tokens.
- Implemented five market KPIs, multi-timeframe OHLC mini charts, computed Market/Volume Profile with VAH/POC/VAL, measured three-candle FVG detection, key insights, directional order-flow proxies, timestamp-aligned correlation matrix, sentiment gauge, economic-calendar availability state, and dataset-scoped saved strategy analytics.
- Added functional analysis navigation, dataset selection in Workspace Settings, timeframe switching, Profile/VP/TPO and Delta/CVD/Footprint/Imbalance view controls, local Save Layout, and a saved-strategy details dialog.
- Preserved data integrity: no screenshot prices or event times are injected; footprint/imbalance remain unavailable without Bid/Ask or Level-2 data; OHLC-derived volume/order-flow values are labeled as proxies; economic events are not fabricated or scraped.
- Added 33 Market Analysis acceptance contracts and updated the design/implementation notes. Verification: isolated MarketAnalysis TypeScript check PASS; 30 Market Analysis contracts PASS; reference dashboard 19 PASS; typography PASS; design-system 14 PASS; frontend build contracts 16 PASS; repository quality suite 31 passed / 5 subtests passed. Full Next.js build and full-project npm typecheck/lint remain unverified until the exact npm dependencies are installed.

# Changelog

## Unreleased — Phase 0/1 architecture recovery and foundation (2026-11-05)

- Added the approved master architecture blueprint and 13 domain documents under `docs/architecture/`, plus a current source audit and a Phase 0/1 evidence report.
- Added ADR-012 for the FastAPI domain-router boundaries and split 33 API routes across operations, market data, strategies, backtests and forward-test routers while preserving the `/api/v1` public contract and generated OpenAPI/JSON Schema snapshots.
- Reduced `services/api/app/api.py` to a router-composition facade; shared request/persistence helpers live in `api_support.py` pending further ownership-based extraction.
- Added Node 22 and Python 3.13 runtime pins, aligned Frontend Node/npm engine requirements, retained the valid `apps/web/package-lock.json`, and removed the orphan root lockfile (no root package manifest/workspace exists).
- Added manifest and API-router boundary checkers/tests and a three-job GitHub Actions workflow for Python/PostgreSQL, Frontend and Compose smoke checks.
- Refreshed README, phase status, architecture links and the current audit with evidence and explicit blocked gates. Historical phase reports are labeled as historical/superseded where their old lockfile or CI claims are no longer current.
- Verification: API 94 passed/2 PostgreSQL skipped; MT5 Agent 21 passed; repository quality 29 passed/5 subtests; API contract snapshots unchanged; Python compileall and SQLite migration round-trip passed. Frontend install/build, Ruff, Docker/PostgreSQL runtime and hosted CI remain unverified due environment/network limitations.
- Kept MT5 read-only and `ANALYSIS_ONLY`; no live order execution, fabricated account values or provider-dependent market microstructure capability was activated.

## Unreleased — Live Trading workspace
- Fixed a frontend build blocker in `QuantWorkbench.refreshSystem`: the instrument-list request is now the fifth `Promise.all` member, and the duplicate `instrumentPayload` declaration has been removed. The optional endpoint fallback (`catch(() => [])`) is preserved.
- Added a regression contract that verifies `instrumentPayload` is declared once through the refresh tuple and that the instruments endpoint remains inside the parallel request batch.
- Added a dedicated Live Trading page using the shared QuantumTrade market header, sidebar, chart toolbar, Lightweight Charts engine and chart overlays.
- Added a risk-aware order ticket for Market, Limit, Stop, Stop Limit and OCO drafts, with Buy/Sell controls, volume presets, SL/TP fields, pending-order prices, deviation/expiration fields and order preview.
- Added draggable/keyboard-adjustable Entry, SL and TP plan lines for single-sided order types; OCO uses independent Buy Stop and Sell Stop legs.
- Added browser-local order draft restoration and browser-local trade journal notes, clearly labeled as unsynchronized.
- Added honest unavailable states for MT5 positions/account, execution history, equity curve and Level 2 market depth. Live order submission remains disabled by ADR-004; the final confirmation control cannot submit an order.
- Tightened quote freshness checks in both the market header and Live Trading ticket; stale, malformed, crossed, or replay quotes cannot unlock Market order preview.
- Updated sidebar health details to distinguish live quote transport, imported MT5 market snapshot, API and database states rather than treating a snapshot as a connected terminal.
- Added `docs/live-trading-ui-implementation.md` and 23 static acceptance contracts for layout integration, draft workflows, quote freshness, and execution safety.


## Unreleased — QuantumTrade terminal UI redesign
- Fixed the dashboard Replay runtime regression by deriving `isReplay` from `replayIndex` once and reusing it across the chart, toolbar and intelligence rail; added a static regression contract.

- Replaced the legacy right-hand navigation shell with a grouped left-side terminal navigation.
- Added a persistent market header with source-aware price, live-only Bid/Ask/Spread, session clock, theme control and sign-out.
- Reorganized the dashboard into a chart-first workspace with an optional intelligence rail and data-conditional microstructure panels.
- Added draggable/reorderable microstructure cards and controls to hide the intelligence rail or microstructure workspace.
- Mounted the persisted theme provider at the application root and synchronized Lightweight Charts with dark/light theme changes.
- Preserved existing Dataset, indicator, strategy, signal, backtest, MT5 snapshot and Forward Test workflows.
- Kept unavailable provider-dependent modules and live-order execution clearly disabled instead of rendering synthetic market or account data.
- Documented the redesign and verification boundaries in `docs/ui-redesign-quantumtrade.md`.

# Changelog

## Unreleased — Phase 9 Quant Core, Indicators & Forward Test (2026-10-27)

### Added
- Declarative StrategySpec modules for Price Action, Trend/Pullback, VWAP Mean Reversion, ORB, Momentum, Liquidity Sweep, limited ICT concepts, previous-period breakout, and `STRATEGY_MIX` (`ALL`, `ANY`, `N_OF_M`).
- Deterministic filter rules for EMA trend, RSI range, VWAP side, session/DST windows, kill zones and ATR thresholds.
- Internal EMA/SMA, RSI, ATR, Session VWAP, MACD and Bollinger Band calculations served from stored closed bars; chart indicators are overlays or separate panes.
- Historical signal markers mapped to next-bar-open assumptions, plus historical backtest trade entry/exit markers from the simulated trade ledger.
- Resizable chart width (55–100% of the panel) and height (320–1000px), corner/edge pointer dragging, keyboard resizing and independent indicator panes.
- Persistent closed-bar forward/paper sessions advanced by subsequent MT5 snapshots, with incremental overlap/fingerprint validation, simulated trade ledger, equity/drawdown, and explicit reconciliation state when history shifts.
- Windows MT5 `watch` mode to upload a bounded snapshot only after a new closed candle appears.
- Freshness and future-timestamp guard for Forward Test baseline; a recent import containing old bars is not treated as current market data.

### Changed
- Backtest v0.2.0 adds optional ATR stop/target and conservative same-bar SL-before-TP behavior; execution and quote/order status remain simulation-only.
- `/api/v1/status` now reports all supported core strategies and explicitly marks data-conditional modules and Pine Script runtime as unavailable/unsupported.
- Added immutable strategy library/version API, per-component Mix UI parameters, consistent-volume VWAP, explicit warm-up validation and threshold-crossing Momentum behavior. Updated StrategySpec/backtesting methodology, OpenAPI snapshot, and Phase 9 conformance audit.

### Validation
- Backend + MT5 agent after conformance audit: `107 passed, 2 skipped`. The two PostgreSQL tests require `TEST_POSTGRES_URL` and did not run.
- OpenAPI/JSON Schema export and consistency check: PASS.
- Python compile check and global Vazirmatn typography contract: PASS.
- Frontend clean install, typecheck, lint, production build, browser E2E and target PostgreSQL/Compose remain unverified because npm dependencies/lockfile are unavailable in this environment.

### Limits
- This is a closed-bar forward/paper simulation, not a live order system and not tick-accurate. `order_send` remains absent.
- Lightweight Charts renders indicator formulas implemented by this application; arbitrary TradingView Pine/community scripts are not executed.
- Volume/Market Profile, Delta/Footprint, Depth/Heatmap and Options/GEX remain disabled until valid permitted data and module-specific tests exist.
- Walk-Forward, full Out-of-Sample analysis, parameter sweep, broker-complete execution, news/event filters and complete risk gate remain open.

## Unreleased — 2026-10-22

### Added
- Windows-hosted, read-only MetaTrader 5 agent in `services/mt5-agent`.
- CLI commands for terminal health, symbol discovery, contract inspection, closed-candle dry-run and immutable snapshot submission.
- Authenticated MT5 snapshot API and latest-snapshot status endpoint, with strict role, CSRF, Origin, timestamp, OHLC and payload-size checks.
- Idempotent reuse for unchanged snapshots including matching source metadata.
- MT5 status/contract panel in the RTL workbench and ADR-006.
- Unit and API tests for closed bars, symbol metadata, stale quotes, URL safety, authentication and viewer write denial.

### Changed
- API and architecture/data documentation now describes the read-only snapshot workflow and explicitly separates snapshot availability from live terminal connectivity.
- CI installs the agent's declared dependencies and runs its tests and lint scope.
- Agent API URL validation rejects credentials, paths, query strings and fragments; remote API submission requires HTTPS.

### Known limitations
- Actual Windows terminal/broker connection has not been tested in the build environment.
- Sync currently submits bounded immutable snapshots; incremental persistence, retention, scheduling and persisted quotes are not implemented.
- PostgreSQL integration and target Docker Compose are unverified here.
- Frontend lockfile, typecheck, lint and production build are not verified because npm registry connectivity was unavailable.
- Live order execution is not implemented and is outside Release 1.
## Unreleased — Phase 8 Chart Workbench hardening

- Added cursor-based historical bar pagination (`before`, `has_more`, `next_before_utc`) with strict timestamp boundaries.
- Added API tests proving chronology, uniqueness, complete traversal and rejection of timezone-naive cursors.
- Added a manual history control and user-triggered lazy prefetch near the oldest loaded candle; pages are bounded and merged without duplicate timestamps.
- Updated Lightweight Charts data lifecycle to retain the visible logical range after prepending an older page.
- Prefer the latest stored MT5 snapshot as the initial chart dataset when no valid user selection exists, and provide an explicit action to open the snapshot in the chart.
- Replaced misleading `XAUUSDm` instructions with discovery-first symbol guidance; `--broker-symbol` must exactly match the terminal's `list-symbols` output.
- Regenerated the OpenAPI contract snapshot.

Validation: Backend + MT5 agent `70 passed, 2 skipped`; contract snapshot check and Vazirmatn quality check passed. PostgreSQL integration (2 tests) and frontend typecheck/lint/build remain unverified in this environment.

## Unreleased — Phase 09 prompt conformance audit (2026-10-27)

### Fixed after reviewing the user's supplied archive
- VWAP now selects one consistent volume field across the full calculation window and exposes the chosen source; it no longer mixes `real_volume` and `tick_volume` row by row. Strategies requiring VWAP fail explicitly when usable volume is absent.
- VWAP reset and session start are configurable; Bollinger Bands return a consistent upper/middle/lower series set.
- Momentum now fires on threshold crossings rather than repeatedly on each candle that remains beyond the threshold.
- Shared warm-up requirements include all active filters and Strategy Mix components. Historical runs and Forward/Paper sessions reject insufficient history instead of returning deceptively empty signals.
- Added normalized EMA/ATR Regime filter and full `ALL` / `ANY` / `N_OF_M` filter composition tests.
- Added Strategy Definition/Version APIs with canonical content hashes, creator/owner-scoped access and audit events. Migrations 0005/0006 add version tables and append-only triggers; automated SQLite migration tests verify UPDATE/DELETE prevention.
- Strategy Mix UI now has per-component parameters and restores these parameters when loading a stored version.
- Updated the prompt-conformance report and phase status with known gaps rather than marking the overall product complete.

### Validation
- Combined API + MT5 Agent tests: **107 passed, 2 skipped**. The two skips are PostgreSQL integration tests requiring `TEST_POSTGRES_URL`.
- Contract snapshot check, Python compileall and Vazirmatn typography check: PASS.
- TypeScript syntax transpile: 9 TS/TSX files, zero syntax diagnostics. This is not a full TypeScript typecheck.
- Frontend typecheck/lint/build, browser E2E, PostgreSQL migrations/integration and real Windows MT5 connectivity remain unverified.

## Unreleased — Phase 8B Live Market, Chart & Calendar Integration (2026-10-31)

### Added
- Read-only MT5 Quote/current-forming-bar publication from the Windows Agent (default 1s) and separate immutable closed-bar snapshot checks (default 15s).
- Persisted latest Quote/current OHLC/volume/spread per symbol/timeframe and authenticated SSE for browser chart updates.
- SSE freshness transition to `STALE`, exact symbol/timeframe snapshot rollover events, and session cleanup before sending SSE frames.
- New TradingView Advanced Charts Datafeed adapter (licensed chart files supplied by the user): history, `countBack` backfill, Quote subscription, unsubscribe and Backtest/Signal marks.
- Dataset-wide immutable `volume_source` in both historical bars APIs to prevent Real/Tick Volume unit switching while chart history is paged.
- Forex Factory official calendar panel with external-link fallback and explicit machine-ingestion license gate.
- ADR-009/010/011 for news rights, TradingView entitlement and MT5 live feed boundaries.

### Changed
- The primary chart is placed at the top of the market workbench, immediately after page introduction. Proportions, responsive breakpoints, control spacing and chart container sizing have been revised.
- Agent API client re-authenticates once on session expiry rather than leaving the long-running watch loop permanently unauthorized.
- Market status reports Forex Factory event ingestion as `DISABLED_LICENSE_REQUIRED` and TradingView Advanced Charts as `DISABLED_LICENSED_LIBRARY_REQUIRED` until prerequisites are satisfied.

### Known limits / not accepted
- Forex Factory calendar can be opened/attempted as an external page; scraping, copying, caching, rehosting and use of its event values by Strategy/Risk are disabled pending written rights.
- TradingView Advanced Charts source files are proprietary/entitlement-gated and are not included. Full tradingview.com parity is not available from the library; Pine Script, Strategy Tester and Bar Replay are unsupported.
- The application Quant Chart remains functional with internal indicators/drawings. Multi-timeframe H1/M15/M1 synchronization, broker-specific session templates, trade SL/TP lines, full profile/order-flow/options modules and full frontend/PostgreSQL/E2E release gates remain open.

### Validation performed for Phase 8B
- Combined API + MT5 Agent tests: **115 passed, 2 skipped**; both skips require `TEST_POSTGRES_URL` and are not counted as passing.
- OpenAPI/JSON Schema export and contract check: PASS.
- Python compileall: PASS; Vazirmatn typography contract: PASS.
- TypeScript syntax transpile: 10 TS/TSX files, zero syntax errors (not a semantic typecheck).
- Alembic SQLite: upgrade to `0008` → downgrade to `0007` → upgrade to `0008`: PASS.
- Frontend install/typecheck/lint/production build/browser E2E, target PostgreSQL, real Windows MT5 verification and Ruff: not executed or blocked; see `docs/phase-status.md` and `docs/phase-reports/PHASE08B_FULL_CONFORMANCE_AUDIT_FA.md`.


## Unreleased — Exact screenshot-matched XAUUSD terminal (2026-11-05)

### Changed
- Replaced the primary Dashboard page composition with the supplied 1536 × 1024 reference layout: 190 px sidebar, 80 px market header, 52 px chart toolbar, 340 px intelligence rail, approximately 504 px chart, 195 px analytics row, 96 px positions/account row, and 39 px bottom account strip.
- Rebuilt the visible terminal header, flat navigation, search/timeframe/indicator/alert/replay/drawing toolbar, chart overlays, Smart Signals / News rail, Volume Profile / Footprint / Order Book row, and Positions / Account Summary area.
- Added data-derived chart annotations for three-candle FVGs, Order Blocks created from the last opposite candle before a 20-bar breakout, 20-bar BOS candidates, and equal-high/equal-low liquidity candidates (ATR × 0.25 tolerance).
- Expanded the vertical chart tool strip with functional parallel-channel, price-range, Fibonacci, text annotation, OHLC magnet snap, measure, zoom, fit and clear controls; undo/redo now restores each drawing style and label.
- Added screenshot-derived brand and profile artwork.
- Connected toolbar interactions to the existing Dataset, indicator, replay, drawing, resize, fullscreen, and browser-local layout workflows. Added browser-persisted price alerts that trigger only on a crossing from a verified live quote, plus persisted analytics-panel layout state.
- Kept the earlier research workbench and non-reference modules out of the mounted primary dashboard while retaining their source and backend workflows for subsequent phases.
- Separated `StrategySpec-Input` and `StrategySpec-Output` frontend contracts to match the committed OpenAPI schema.

### Data-integrity boundaries
- Missing quotes, signal confidence, signal SL/TP, news, sentiment, Footprint, L2 depth, and MT5 account/position data are rendered as unavailable rather than represented by fabricated values.
- Candle-based Volume Profile is explicitly an OHLC range-allocation estimate.
- Live execution and non-reference modules remain paused.

### Validation
- Reference dashboard contract checks: 14 passed. Design-system, scope, and typography checks passed.
- Python quality tests: 20 passed. CSS parsing: 1,063 rules, zero parse errors.
- Changed TS/TSX files passed syntax parsing. Full frontend typecheck/lint/build and browser E2E are not verified because the npm dependency installation could not complete in this environment.


## Unreleased — 2026-11-05 reference visual reconciliation

- Reconciled the desktop workspace against the latest full specification: the 1536 × 1024 target now uses x=198 for the content start, a 972px left workspace, 338px right rail at x=1182, 497px chart row, 194px analytics row, and a 93px positions/account row at y=855.
- Updated the terminal to the supplied `#050A18 / #0A1124 / #0D1630` surface system, `#1A2744 / #16213B` dividers, the specified semantic colors, 14px navigation / toolbar text, and 30px market-price typography.
- Aligned chart canvas locale and font with the English/financial-number reference, updated candle and volume colors, and formatted the OHLC header into individually styled labels and values.
- Replaced shortcut glyphs with eight SVG drawing controls, adjusted the vertical drawing rail to the 52px reference width, and refined the compact account mini-panel.
- System Status no longer implies a measured 12ms latency; it shows the actual service-ready state and an unavailable latency value.
- Updated UI acceptance and typography checks to match this specification rather than the smaller previous visual scale.

### Validation for this pass
- Python quality suite: 20 passed.
- API: 94 passed, 2 PostgreSQL tests skipped without `TEST_POSTGRES_URL`.
- MT5 Agent: 21 passed.
- Dashboard acceptance: 19 contracts passed; Design System, Phase 1 scope and typography checks passed.
- TypeScript/TSX syntax: 22 files, zero parse diagnostics. CSS: 1,298 top-level rules, zero parse errors after excluding Tailwind's declaration-only `@theme` block from generic CSS parsing.
- Frontend `npm ci` timed out; full `tsc --noEmit`, ESLint, production build and browser pixel/E2E validation are not confirmed.


## 2026-11-06 — Frontend TypeScript, ESLint and build repair

- Replaced the unreachable hard-coded `false` legacy workspace branch with the disabled-by-default `NEXT_PUBLIC_ENABLE_RESEARCH_WORKSPACE` feature flag so TypeScript performs normal control-flow narrowing without weakening strict mode.
- Normalized optional Strategy Mix parameter records before enumeration and guarded optional component parameters.
- Added `toLiveMarketBar` to serialize MT5 numeric tick-volume, real-volume and spread values into the canonical decimal-string `BarResponse` contract.
- Typed the chart history ref callback as `() => void`.
- Migrated ESLint to Next.js's supported ESLint 9 flat configuration.
- Added the pinned community candle adapter dependency, its lock entries, and an explicit Turbopack app root.
- Added frontend build-contract regression checks and wired them into CI.
- Full npm install/typecheck/lint/build could not be executed in this offline environment; target-machine verification remains required.

## 2026-11-06 — Frontend build diagnostics repair follow-up

- Replaced the deferred research workspace's literal dead JSX branch with an explicit `NEXT_PUBLIC_ENABLE_RESEARCH_WORKSPACE` feature flag (default off), restoring strict TypeScript control-flow narrowing without weakening `strict` mode or deleting the retained research UI.
- Normalized optional Strategy Mix parameters before enumeration and guarded strategy-specific parameter access through narrowed local values.
- Added a canonical MT5 live-bar converter that serializes numeric volume/spread fields to the decimal-string API contract while preserving nulls.
- Explicitly typed the chart history callback ref to `() => void`.
- Replaced the ESLint 9 legacy compatibility config with Next's flat `core-web-vitals` and TypeScript configurations.
- Declared and pinned the unofficial community `@mathieuc/tradingview@4.1.1` adapter used by the candle routes.
- Derived `turbopack.root` from the location of `next.config.ts`, avoiding dependence on the shell working directory and accidental parent lockfiles.
- Added regression contracts for the dependency, lockfile, strict-typing guards, live-bar conversion, ESLint config and Turbopack root.
- Full `npm ci`, TypeScript typecheck, ESLint and production build remain unverified in this sandbox because `registry.npmjs.org` DNS resolution fails; the target-machine run is documented in the repair report.


## 2026-11-06 — Local build diagnostics repair

- Isolated API test configuration from developer `.env` files; API tests now collect with the documented command even when workstation settings enable schema auto-creation.
- Corrected Lightweight Charts v5 option/marker generic types and normalized live MT5 volume fields at the `MarketBar` boundary.
- Preserved optional OpenAPI response fields for Backtest list items and added explicit selected-dataset narrowing.
- Updated React effects to defer browser hydration and effect-triggered refresh state updates, and cleaned up the reported Next/React lint findings.
- Re-ran API (95 passed, 2 skipped), MT5 Agent (21 passed), and repository quality checks (30 passed, 5 subtests passed).
- Full local TypeScript/ESLint/Next build remains to be rerun on the developer machine because the build container cannot resolve the npm registry.

## 2026-11-06 — Phase 2 Data Acquisition (partial)

- Added a read-only MT5 historical tick capability and bounded CLI batch pull (max 5,000 records).
- Added authenticated idempotent tick ingestion, chronological retrieval and bounded tick-to-candle aggregation endpoints.
- Added append-only `market_ticks` migration with SQLite/PostgreSQL mutation guards, provider/time indexes, provenance and source-clock/order quality flags.
- Preserved terminal `volume`, `volume_real` and flags without inferring aggressor side or consolidated spot volume.
- Added ADR-013, updated API/data/database/MT5 documentation and a Phase 2 acceptance report.
- Remaining: real Windows terminal/broker verification, incremental watermark recovery, continuous tick streaming, licensed external providers and PostgreSQL CI.

## 2026-11-06 — ICT Analysis workspace

### Added
- Mounted a dedicated ICT Analysis page inside the existing QuantumTrade Workbench and activated the existing Sidebar navigation entry without replacing the global shell, market header, authentication or Dataset selection.
- Added the full reference workspace: ICT page tabs and asset/timeframe controls; chart drawing rail; XAUUSD candlestick chart; Market Structure / ICT Tools panel; Session & Kill Zones and seven concept switches; Market Structure, Liquidity, FVG & Order Blocks, Kill Zone Focus and ICT Confluence analytics; three-view Trade Ideas table; Notes & Journal.
- Added responsive desktop / tablet / mobile reflow and a scoped light-theme adaptation using the shared QuantumTrade glass / neon design tokens.

### Data integrity and behavior
- Derived swings, BOS/CHoCH, FVG, Order Block candidates, wick-through / close-back liquidity sweeps, ATR, EMA, VWAP and candidate setups from the selected Dataset's validated OHLC history.
- Prevented look-ahead in live structure / sweep detection by admitting only pivots confirmed by two subsequent candles; recompute range-distributed Volume Profile for the visible chart window after zoom.
- Built session and kill-zone views with IANA time-zone / DST handling and overlap-aware session aggregation. The Kill Zone Focus heatmap now groups candles into session-relative time buckets.
- Embedded styles in SVG exports and Notes chart snapshots; added browser-local per-Dataset notes/layout preferences, guarded SpeechRecognition lifecycle, and read-only note controls.
- Kept unavailable data explicit: no fabricated Level-2 depth, broker order flow, trade probability/confidence, event feed or account values. OHLC-distributed Volume Profile and range-based heatmaps are labeled estimates / proxies.

### Validation
- ICT Analysis static contracts: 35 passed.
- Reference dashboard: 19 passed; Market Analysis: 33 passed; Live Trading UI: 24 passed; Design System: 14 plus light-token / semantic contrast checks; frontend build contracts: 16 passed; frontend manifest: passed.
- Isolated TypeScript check for the changed ICT page/helper/icon passed.
- ICT calculation runtime fixture: 12/12 passed, covering chronological normalization, malformed OHLC rejection, BOS, CHoCH, bullish FVG, bullish OB, sell-side sweep, prefix stability (no look-ahead), volume source, profile volume conservation, zoom-window profile and absence of uncalibrated confidence.
- Full application typecheck / lint / production build remain unverified in this offline environment because `node_modules` are not installed and npm registry resolution is unavailable.


## 2026-11-06 — Persian RTL localization hardening

- Added global Persian localization for static and data-driven UI copy, including dynamic DOM content and native select options.
- Set the application shell, header, sidebar, forms, information panels, and tables to Persian RTL; moved the brand/navigation rail to the right.
- Kept chart plots, SVG/canvas content, price/time axes, drawing surfaces, and chart tools LTR and excluded from automatic text translation.
- Made DOM text/attribute localization idempotent under MutationObserver to prevent repeated translation of retained technical tokens such as Bid/Ask.
- Added a Persian RTL quality contract and documentation.

## 2026-11-07 — Price Action Intelligence workspace

### Added
- Integrated a dedicated Persian RTL Price Action workspace into the existing Workbench and Sidebar while reusing the shared authenticated shell, selected Dataset, market header and `MarketChart` engine.
- Added the Price Action navigation sections, overview metrics, chart toolbar, analysis rail, analytics cards, pattern catalog, local Pattern Builder, structural matching view and validation summary.
- Added a categorized candle / reversal / continuation / range / geometric / trend / breakout / market-behavior / Al Brooks catalog with search and pagination.
- Added EMA 9/21, SMA 50, RSI 14, ATR 14, Bollinger Bands, volume-gated VWAP and chart overlays for confirmed swing support / resistance.
- Added confirmed Swing High / Low markers to the shared chart without changing its LTR price/time axes or drawing surface.
- Added user-scoped browser storage for custom patterns, defensive storage validation, version snapshots and source Dataset / sample time metadata.
- Added Price Action workbench acceptance tests and retained the calculation runtime smoke test in CI.

### Data integrity and explicit limitations
- Swing points are only emitted after right-side confirmation. The marker is placed at the confirmation candle, not backdated to imply the pivot was known earlier.
- Example-based matching compares normalized close-price shape within the loaded historical Dataset and excludes the original sample interval. Similarity is structural resemblance only, not outcome probability or win rate.
- VWAP is only available when the selected Dataset has volume. Its label identifies that it uses the loaded range; it is not presented as an exchange-session VWAP.
- Draw-on-chart geometry extraction, arbitrary custom rule execution, Example-Based model learning, WebSocket live matching, persistent API/database Pattern storage, and a cost-aware OOS backtest are not yet connected in the existing backend. UI copy identifies these boundaries; no fabricated live matches or performance statistics are shown.

### Validation
- Python quality suite: 50 passed, 37 subtests passed.
- Reference Dashboard acceptance: 19 passed; Live Trading UI: 24 passed; ICT Analysis contracts: 36 passed; Persian RTL contract passed.
- ICT Analysis calculation smoke: 12 assertions passed; Price Action engine smoke: 15 assertions passed.
- TypeScript syntax transpilation for the changed TS/TSX modules passed; global CSS parser reported 3,011 top-level rules with zero parse errors.
- Full frontend dependency-backed typecheck / lint / production build and visual browser screenshot remain unverified in this offline environment.


## 2026-11-08 — Workbench shell flow correction

- Fixed a shared glass-finish rule that accidentally changed both the fixed brand tile and the fixed navigation rail to `position: relative`.
- The brand and sidebar therefore entered normal document flow; the sidebar's full navigation height pushed the market header and every tab's page content down the document.
- Limited `position: relative` to the market header only (for its top-edge highlight); restored the original fixed positioning of the brand and sidebar across desktop and compact breakpoints.
- Added `scripts/quality/test_workbench_shell_flow.py` and `npm run test:layout-flow` to prevent this regression.
- No chart rendering, market data, strategy, API, or page business logic was changed.

## Global Glass / Volume Profile reference polish

- Rebuilt the desktop shell measurements around an 18px left gutter, 208px right navigation rail, 14px rail-to-content gap, and aligned 72px brand/market-header surfaces.
- Replaced the market header's clipping flex row with a responsive RTL grid on desktop; actions and profile popovers are no longer cropped by `overflow: hidden`.
- Applied the supplied Volume Profile card language across shared dashboard, Live Trading, Market Analysis, ICT Analysis, and Price Action surfaces: gradient perimeter, illuminated top edge, layered elevation, controlled purple/blue halo, and consistent 13–16px radii.
- Increased the readability scale of the global navigation, market quotes, shared card headings, and key panel content while leaving chart labels, price/time axes, canvases, and drawing surfaces LTR and independently scaled.
- Added compact tablet and two-row mobile market-header layouts, matching light-theme surfaces, and reduced-motion/reduced-transparency fallbacks.
- Added a quality regression test for shell geometry, header clipping, shared glass surfaces, theme behavior, and chart-direction isolation.

## 2026-11-08 — Volume Profile reference alignment and shell polish

- Matched the supplied Volume Profile sample's layered violet/blue perimeter, restrained glow, dark glass depth, luminous header edge, and stronger typography across shared panels.
- Corrected desktop shell geometry and the market header's responsive grid so top-level content is not clipped at the viewport edge.
- Improved proportional spacing and card elevation across Dashboard, Live Trading, Market Analysis, ICT Analysis, and Price Action while preserving all chart surfaces as LTR.
- Validation: 61 quality tests, 37 subtests, all page/design/RTL/API contract checks, and 3,953 nested CSS rules passed; browser screenshot and full production build remain unverified.

## 2026-11-09 — Volume Profile Intelligence Workstation

- Added a first-class Persian RTL Volume Profile route to the existing QuantumTrade Workbench.
- Added a volume-at-price engine with consistent source selection, OHLC range allocation provenance, POC, contiguous Value Area, HVN/LVN, concentration and profile-shape classification.
- Added session, daily, weekly, monthly, fixed-range, visible-range, composite and anchored profile modes.
- Added independent TPO calculation with configurable time brackets; TPO POC remains separate from Volume POC.
- Added chart overlays, source-quality labels, profile controls, historical migration and comparison views, and lower analytics panels.
- Preserved chart rendering and axes in LTR inside the Persian RTL application shell.
- Added runtime and workbench integration quality tests.

### Data integrity limitations

- When the provider supplies only OHLC with real/tick volume, volume allocation across price bins is an estimate and is labelled accordingly.
- Buy/sell volume and delta are unavailable unless valid aggressor-side trade data is provided.
- This frontend integration does not add a Python/FastAPI streaming service, WebSocket events, or new PostgreSQL/TimescaleDB persistence tables; those remain backend work.

## 2026-12-09 — QuantumTrade 1376 × 768 reference alignment

- Added a dashboard-route-only compact desktop geometry matching the supplied 1376 × 768 terminal reference.
- Aligned the Persian navigation inventory and disabled the unimplemented Assets item.
- Removed the account panel's fixed illustrative equity sparkline; it now requires sourced account history or displays an unavailable state.
- Updated the reference dashboard static acceptance checks and added a layout/data-integrity implementation note.
- Static reference acceptance: 22 contracts passing. Dependency-backed build/type-check and browser screenshot were not completed because dependency installation timed out.

## QuantumTrade 1376 × 768 reference reconstruction — detailed pass (2026-12-09)

- Rebuilt the dashboard's no-Dataset presentation as an explicit `?uiPreview=reference` visual fixture, with a separate, non-live SVG chart and screenshot-matched preview values; loading a real Dataset disables the sample fixture.
- Added the full preview candlestick scene, Market Structure / Order Blocks / FVG / Liquidity / Volume Profile / VWAP chips, BOS and liquidity annotations, candle-aligned volume bars, right-side VAH/POC/VAL profile, and chart drawing rail.
- Refined the header geometry, static preview session, quote cards, price delta, left signal rows, news sentiment marker, lower analytical cards, positions strip and account sparkline.
- Kept live-mode integrity: Footprint and Order Book remain unavailable without tick/depth sources; account equity history remains source-gated; preview values are clearly labelled as non-live.
- Expanded the Dashboard acceptance suite to 29 contracts. All 13 quality checkers passed; Price Action, Volume Profile and Liquidity Heatmap smoke checks passed. Full dependency-backed Next.js typecheck/build and browser screenshot comparison remain unverified because npm registry access was unavailable.
