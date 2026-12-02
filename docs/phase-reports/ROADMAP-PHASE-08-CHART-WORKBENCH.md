# Roadmap Phase 08 — Chart Workbench and Market Command Center

**Status:** PARTIAL  
**Date:** 2026-10-22  
**Base:** `xauusd-quant-intelligence-phase07-mt5-readonly.zip`  
**Scope:** Extend chart-data history access and UX without presenting stored snapshots as a live quote feed.

## Implemented

- Extended `GET /api/v1/market/bars` with UTC cursor pagination. `before` is strict (`timestamp_utc < before`), the first page returns the latest bars, and `has_more` / `next_before_utc` indicate whether older history remains.
- The endpoint reports dataset-wide `total_bars` from the immutable Dataset manifest separately from page `returned_bars`. Querying `limit + 1` bars determines `has_more` without a full table count for every page.
- Added tests that traverse a 25-bar fixture in three pages and prove chronological order, complete coverage, unique timestamps, a gap-free result and rejection of timezone-naive cursors.
- Added a bounded “بارگذاری تاریخچه قدیمی‌تر” control and automatic history prefetch when the user scrolls/zooms near the oldest loaded candle. The trigger is gated by user interaction and disabled during a request to prevent initial fit-to-content from fetching the entire dataset. The frontend merges pages keyed by UTC timestamp, sorts them, and uses the server cursor rather than offset-based pagination.
- Refactored `MarketChart` so chart creation/cleanup is separate from data updates. Initial data fits content; prepending old history calls `setData` and restores the visible logical range with the necessary index shift, avoiding the previous snap-to-latest behavior.
- If there is no still-valid selected dataset, the workbench prefers the latest stored MT5 snapshot when that dataset is in the fetched list. An explicit action opens the reported snapshot in the chart.
- Added a distinct `MT5 SNAPSHOT · CLOSED BARS` label and a clear “without live Quote” status. No live price or connectivity claim is introduced.
- Corrected the workbench's copyable MT5 instructions: they first show `list-symbols` and use `XAUUSD` as an example, with text requiring exact match to the terminal's list. An absent symbol suffix such as `m` must not be guessed.
- Updated OpenAPI contract snapshots, API conventions, MT5 setup guide, README, changelog, Phase 07 evidence and the source-of-truth phase status.

## Files changed

- `services/api/app/api.py`
- `services/api/app/schemas.py`
- `services/api/tests/test_api.py`
- `apps/web/components/QuantWorkbench.tsx`
- `apps/web/components/MarketChart.tsx`
- `apps/web/app/globals.css`
- `packages/contracts/openapi.v1.json`
- `docs/api-conventions.md`
- `docs/mt5-setup.md`
- `docs/phase-status.md`
- `docs/phase-reports/ROADMAP-PHASE-07-MT5-READONLY-AGENT.md`
- `README.md`, `CHANGELOG.md`

## Tests executed

- Command: `PYTHONPATH=services/api:services/mt5-agent pytest -q services/api/tests services/mt5-agent/tests`  
  Result: **70 passed, 2 skipped**.
- The two skipped cases are PostgreSQL integration tests requiring `TEST_POSTGRES_URL`; they are not counted as passing.
- Command: `PYTHONPATH=services/api python scripts/export_contracts.py` then `PYTHONPATH=services/api:services/mt5-agent python scripts/export_contracts.py --check`  
  Result: PASS.
- Command: `python scripts/quality/check_typography.py`  
  Result: PASS.
- Command: `python -m compileall -q services/api/app services/api/tests services/mt5-agent/mt5_agent services/mt5-agent/tests`  
  Result: PASS.
- Ruff: NOT RUN because Ruff is not installed in this environment.
- Frontend `npm ci`, typecheck, lint and production build: NOT RUN; no frontend lockfile is present and prior npm registry access failed.
- PostgreSQL integration and full browser E2E/accessibility checks: NOT RUN.

## Data and external dependencies

- The user has reported terminal health `CONNECTED` and symbol discovery showing visible `XAUUSD`.
- The earlier sync dry-run using `XAUUSDm` failed with `MT5_SYMBOL_NOT_FOUND`, as that exact symbol was absent from the connected terminal. This phase corrects the UI instructions; it does not assert that a successful `XAUUSD` dry-run or snapshot upload has happened.
- The chart continues to render stored dataset bars. The API still does not probe the MT5 terminal, persist a live Quote stream, or run incremental background sync.

## Acceptance criteria

- [x] Cursor-based server pagination has explicit strict boundary semantics.
- [x] Test proves pages can be traversed without duplicate timestamps or lost bars.
- [x] Timezone-naive cursor rejected.
- [x] Chart control and user-triggered lazy prefetch load history in bounded pages and deduplicate on timestamp.
- [x] Visible chart range is restored when old bars are prepended.
- [x] Latest stored MT5 snapshot can be explicitly selected for chart display and is labeled as a snapshot, not live quote.
- [x] MT5 setup instructions tell users to discover and use the exact broker symbol.
- [ ] Frontend typecheck/lint/build passes on an npm-network-enabled machine.
- [ ] PostgreSQL integration suite and target Compose smoke test pass.
- [ ] Browser E2E proves dataset selection and older-history flow in a running Next.js build.
- [ ] Corrected Windows MT5 `XAUUSD` dry-run and snapshot import are observed end-to-end.

## Known limitations

- History loading is paginated. Automatic prefetch is triggered after user interaction near the oldest loaded candle; this behavior still needs browser E2E verification.
- Cursor paging applies to the immutable dataset that was stored. It does not fetch additional bars from MT5 or extend a snapshot.
- No persisted live quote, SSE/WebSocket updates, real-time freshness probe, or continuous feed exists.
- No new indicators or Entry/SL/TP overlays are fabricated; overlays remain out of scope until calculated trades/signals exist.
- The frontend build gates remain open because the package lockfile has not been generated and installed dependencies have not been validated.

## Next step

Complete the local gates on the user's machine: run the corrected MT5 dry-run with `--symbol XAUUSD --broker-symbol XAUUSD`, submit a snapshot only after confirming the dry-run output, verify the dataset appears in the workbench and is auto-selected when appropriate, then run frontend typecheck/lint/build and PostgreSQL/Compose tests. After that, continue to the planned Quant Core/StrategySpec work rather than adding pretend live-feed behavior.
