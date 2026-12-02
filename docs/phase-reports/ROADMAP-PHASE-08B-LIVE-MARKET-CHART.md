# Phase 08B — Market Live Feed, Chart Workbench and External Calendar

**Date:** 2026-10-31  
**Status:** PARTIAL / NOT RELEASE-ACCEPTED  
**Base:** User-supplied `xauusd-quant-intelligence-phase09-audited(2).zip`  
**Source of truth:** Master prompt and detailed 15-phase roadmap.

## Scope addressed

This phase addresses the user's requirement for a non-decorative chart at the top of the page, live MT5 chart updates, an optional TradingView Advanced Charts adapter, explicit Forex Factory calendar access, and stable history/live volume semantics.

## Implemented in source

### Chart and datafeed

- Moved the primary chart panel immediately below the page intro, before market statistics and supporting data panels.
- Retained the bundled Lightweight Charts workbench as the no-license fallback. It consumes authenticated application datasets, supports historical paging, OHLC candles, indicator overlays/panes, signals/trade markers, horizontal levels, trendline and measure drawing tools, and width/height resizing.
- Added an optional TradingView Advanced Charts adapter under `apps/web/components/TradingViewAdvancedChart.tsx`.
- Adapter implements historical range retrieval, TradingView `countBack` backfill, real-time bar subscription using the application's SSE stream, unsubscribe handling and strategy/trade marks.
- API `/api/v1/market/bars/range` returns a deterministic volume source resolved across the entire immutable dataset; a historical window cannot silently switch between Real Volume and Tick Volume.
- Datafeed exposes only the native timeframe of the selected dataset. It does not fabricate aggregation for other timeframes.
- Advanced Charts script files are intentionally not included. The optional chart displays an actionable error if the authorized library files are absent and the Quant Chart remains available.

### MT5 live feed

- Added the `Mt5LiveQuote` persisted record and migration `0007_mt5_live_quote_stream`; migration `0008_mt5_live_candle_volume` adds broker-reported current-bar volume/spread.
- Agent `watch` publishes bid/ask/last/spread and the broker-reported forming candle on the Quote cadence (default 1 second).
- Closed bar snapshots remain immutable and are refreshed separately (default 15-second check); the stream notifies the UI on snapshot rollover.
- API endpoints: `POST /api/v1/mt5/quotes`, `GET /api/v1/mt5/quotes/latest`, `GET /api/v1/mt5/quotes/stream`.
- SSE recomputes Quote freshness and emits `STALE` even if no new database write occurs. Database sessions are closed before stream events are sent.
- Snapshot notifications are scoped to exact symbol + timeframe.
- The UI receives forming OHLC plus actual MT5 Tick Volume/Real Volume fields. It does not estimate current-bar volume from browser price changes.

### Forex Factory

- Added a calendar panel below the primary chart. It attempts to display the official `https://www.forexfactory.com/calendar?embed=true` page directly and always provides a link to open the official calendar.
- There is no scraping, parsing, caching, proxying, storage or republication of Forex Factory content.
- Automated Forex Factory event ingestion is explicitly `DISABLED_LICENSE_REQUIRED`; the app does not use those values in Strategy/Risk filters.
- See ADR-009. The site's published notices prohibit copying/republication/redistribution of calendar schedules and FEED content without prior written consent. A third-party app should not infer machine-use permission from the calendar being publicly viewable.

## Important boundaries

- TradingView Advanced Charts are not equivalent to the tradingview.com website. Official documentation lists Pine Script, Strategy Tester, Bar Replay and certain server-side features as unsupported. The optional library files require separate official access and are not in the project archive.
- Even if Advanced Charts is enabled, the market data is the user's broker/MT5 feed, not TradingView's data.
- The current adapter uses UTC and exposes only the selected Dataset resolution. Exact broker session hours and multi-timeframe aggregation are not implemented in this phase.
- The Quant Chart contains an internal indicator set (EMA, SMA, RSI, ATR, Session VWAP, MACD, Bollinger); it does not execute arbitrary Pine Script or community code.
- Strategy engine currently includes EMA crossover, Price Action, Trend/Pullback, VWAP Mean Reversion, ORB, Momentum, Liquidity Sweep, selected ICT concepts, previous-period breakout and Strategy Mix. These are specified algorithmic definitions and not every discretionary interpretation of each strategy.
- Full H1 Context → M15 Setup → M1 Entry orchestration remains incomplete. Volume Profile/Market Profile/TPO, Delta/Footprint/Absorption, Market Depth/Heatmap and Options/GEX remain disabled until appropriate data and tests exist.
- Trade Entry/Exit marks are displayed. Trade-specific SL/TP lines and full multi-panel H1/M15/M1 synchronized chart are not complete.
- Historical backtest remains distinct from live forward/paper processing. Forward processing consumes newly closed MT5 bars; it does not send orders or provide tick-accurate fills.
- Live order execution is out of scope and absent.

## Validation performed

- Combined API + MT5 Agent suite: 115 passed, 2 skipped. Both skips are PostgreSQL integration tests requiring `TEST_POSTGRES_URL`; they are not counted as passing.
- OpenAPI/JSON Schema export and `--check`: PASS; Python `compileall`: PASS; Vazirmatn typography check: PASS; TypeScript transpile syntax check: 10 files, zero syntax diagnostics (not a full typecheck); Alembic SQLite chain upgrade to `0008` → downgrade to `0007` → upgrade to `0008`: PASS.
- Alembic upgrade/downgrade tests use SQLite. PostgreSQL integration tests require `TEST_POSTGRES_URL` and are not assumed to pass.
- Frontend `npm install` timed out against the npm registry. Full `tsc --noEmit`, ESLint, Next production build and browser E2E were not run. Ruff is not installed in the build environment. PostgreSQL integration and live Windows MT5 broker tests were not run.
- Real MT5 terminal and broker feed must be verified on the user's Windows host.

## Acceptance gates still open

1. User supplies authorized TradingView Advanced Charts library files, then browser verifies widget load, Datafeed history, realtime subscribe/unsubscribe, built-in indicators, drawing tools and markers.
2. Forex Factory written permission / authorized API access for in-app event ingestion and Strategy/Risk integration.
3. Full Multi-timeframe pipeline and synchronized H1/M15/M1 views.
4. Complete SL/TP chart lines, trade drilldown and advanced execution trace.
5. Data-conditional profile/order-flow/options modules with real licensed providers.
6. Full frontend lockfile install, TypeScript typecheck, lint, production build and browser E2E.
7. PostgreSQL integration, target Docker Compose, backup/restore drill, security scan and load testing.
