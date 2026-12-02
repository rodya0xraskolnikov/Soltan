# Roadmap Phase 09 — Quant Core, Indicator Workbench & Closed-Bar Forward Test

**Date:** 2026-10-26  
**Base:** Phase 08 Chart Workbench  
**Status:** PARTIAL — backend features and unit/API tests pass; frontend build and target environment gates remain open.

## Scope

This phase extends the existing project without replacing its architecture: StrategySpec/Quant Core, deterministic internal indicators, chart markers and resizing, plus a persistent forward/paper simulation that advances only from new closed candles. Real MT5 order routing remains out of scope. No arbitrary code or Pine Script is executed.

## Delivered

### 1. StrategySpec and signal modules

- Extended the constrained Pydantic DSL with deterministic modules for `PRICE_ACTION`, `TREND_PULLBACK`, `VWAP_MEAN_REVERSION`, `ORB_BREAKOUT`, `MOMENTUM`, `LIQUIDITY_SWEEP`, `ICT_FVG_MSS`, `ICT_EQUAL_HIGHS_LOWS`, `ICT_ORDER_BLOCK`, `ICT_PREMIUM_DISCOUNT`, `PREVIOUS_PERIOD_BREAKOUT`, and `STRATEGY_MIX` in addition to `EMA_CROSSOVER`.
- Added validated leaf-component parameters and bounded mix settings using `ALL`, `ANY`, or `N_OF_M`.
- Added `EMA_TREND`, `RSI_RANGE`, `VWAP_SIDE`, `SESSION`, `KILL_ZONE`, `ATR_MIN`, and `ATR_MAX` signal filters.
- Session rules use explicit IANA time zones and daylight-saving behavior; the implemented Kill Zone windows are product-defined, documented windows rather than a claim of a universally accepted session definition.
- Strategy validator reports unsupported modules rather than letting UI selection imply unsupported execution.
- Equal High/Low scanning uses sorted comparisons instead of a quadratic all-pairs search.

### 2. Internal chart indicators

- Added server-side calculations for EMA/SMA, RSI, ATR, Session VWAP, MACD/MACD Signal and Bollinger Bands on stored closed bars.
- `GET /api/v1/market/indicators` preserves unavailable values as null and annotates volume dependency; VWAP is not inferred when positive volume is unavailable.
- Updated Lightweight Charts to render overlays and separate oscillator panes. Selected indicators are capped at 10 requested keys; BBands is one request key with three output series.
- Added resizable width (55–100% of the available panel) and height (320–1000px) with pointer dragging and keyboard adjustment.
- Added theoretical signal markers and historical/forward simulated trade entry-exit markers. A note distinguishes signals from ledger trades.

### 3. Historical backtest and forward test

- Advanced backtest `ENGINE_VERSION` to `0.2.0` with optional ATR-based SL/TP and conservative resolution of same-bar stop/target collision (stop wins); existing next-bar-open execution and explicit spread/slippage/commission assumptions remain.
- Added persistent `LiveBacktestSession`/`LiveBacktestTrade` records and additive Alembic migration `0004_live_forward_backtest`.
- Added create/list/get/ingest/stop/trades endpoints under `/api/v1/live-backtests`.
- Forward simulation checkpoints at the latest closed baseline bar. Past bars are warm-up only and do not create historical session trades. Every subsequent update requires the processed timestamp and exact content fingerprint to overlap in the next snapshot; missing overlap or a revised processed candle pauses the session for reconciliation.
- Added baseline freshness guard based on the latest closed-bar timestamp, not the import timestamp. M1 has a 30-minute minimum freshness window; other periods use the greater of 30 minutes or three timeframes. A timestamp >120 seconds in the future is rejected.
- Added MT5 `watch` loop. It uploads a new bounded snapshot only after detecting a new closed candle, and does not submit orders. Unexpected raw exception text is not written to the terminal log.

### 4. Contracts and documentation

- Updated OpenAPI and StrategySpec/ExecutionModel JSON Schema snapshots.
- Updated `docs/strategy-spec.md`, `docs/backtesting.md`, `docs/phase-status.md`, README and CHANGELOG.
- `/api/v1/status` lists every currently supported core strategy and advertises data-conditional/unavailable modules explicitly.

## Main API surface

- `GET /api/v1/market/indicators`
- `POST /api/v1/market/signals`
- `POST /api/v1/strategies/validate`
- `POST /api/v1/live-backtests`
- `GET /api/v1/live-backtests`
- `GET /api/v1/live-backtests/{session_id}`
- `POST /api/v1/live-backtests/{session_id}/ingest`
- `POST /api/v1/live-backtests/{session_id}/stop`
- `GET /api/v1/live-backtests/{session_id}/trades`

Write operations use owner/analyst authorization and audit trail. View permissions are enforced server-side; no order execution route is present.

## Validation executed

- `PYTHONPATH=services/api:services/mt5-agent pytest -q services/api/tests services/mt5-agent/tests` — **93 passed, 2 skipped**.
- Skipped tests are PostgreSQL integrations gated by `TEST_POSTGRES_URL`; they were not executed.
- `PYTHONPATH=services/api python scripts/export_contracts.py` and `PYTHONPATH=services/api:services/mt5-agent python scripts/export_contracts.py --check` — PASS.
- `python -m compileall -q services/api/app services/api/tests services/mt5-agent/mt5_agent services/mt5-agent/tests` — PASS.
- `python scripts/quality/check_typography.py` — PASS.
- SQLite migration cycle `upgrade head → downgrade 0003_append_only_audit_events → upgrade head` — PASS.
- Frontend source syntax-transpilation check via the globally installed TypeScript compiler — PASS (syntax only, not a full typecheck).

## Validation not executed / blockers

- Frontend `npm ci`, typecheck, lint and production build not verified. The frontend `package-lock.json` is absent and generating it with npm registry connectivity timed out in this environment.
- Browser E2E/responsive/accessibility tests not run.
- PostgreSQL integration, target Docker Compose, and actual DB backup/restore drill not run.
- Current MT5 terminal connection and broker feed are not verified by this build environment; user previously reported an imported 1000-bar M1 snapshot whose last candle was `2026-10-23T22:58:00Z`, so that snapshot is stale for a new forward session on 2026-10-26. The new API guard requires a fresh import.

## Deliberate non-goals / remaining limitations

- This is closed-bar forward/paper simulation, not tick-accurate replay, a broker fill, or live order execution. No `order_send` flow exists.
- Arbitrary TradingView Pine Script/community indicator runtime cannot be embedded in Lightweight Charts. Internal indicators are first-party deterministic formulas; they do not load TradingView's hosted price feed.
- Volume/Market Profile, Market Profile, Delta/Footprint, depth/heatmap, absorption and Options/GEX remain unavailable until actual permitted data, algorithm definitions and tests exist.
- OOS, Walk-Forward, parameter search, full regime detection, multi-timeframe orchestration, complete Risk Gate, news filters, worker queue and AI Strategy Lab remain future roadmap work.

## Recommended next acceptance gate

1. Apply Alembic migration `0004_live_forward_backtest` in the local PostgreSQL container after backing up the database.
2. On Windows, verify the broker’s exact symbol with `list-symbols`, run a dry run, then import a new current snapshot. Confirm the API refuses the previous stale snapshot as a forward baseline.
3. Start a forward session, run MT5 `watch`, confirm that only the next closed candles advance the session, and confirm trade markers match the saved simulation ledger.
4. On an npm-connected environment, generate and commit `apps/web/package-lock.json`, then run install, typecheck, lint, production build and browser E2E before accepting the release.
