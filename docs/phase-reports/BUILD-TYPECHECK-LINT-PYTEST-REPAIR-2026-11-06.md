# Build, TypeScript, ESLint and Pytest Repair — 2026-11-06

## Scope

This repair responds to the local Windows/Git Bash diagnostics from the `quantumtrade-frontend-build-repair` baseline. It addresses the API test-collection failure caused by developer `.env` settings, the eight concrete TypeScript errors, and the React/Next ESLint findings reported after `npm ci`. No trading execution capability was added or enabled.

## Changes

### API test isolation

- Added `services/api/tests/conftest.py`; it runs before test-module imports and establishes `APP_ENV=test`, `AUTO_CREATE_SCHEMA=false`, an in-memory SQLite URL, and a test-only sentinel.
- `get_settings()` uses `Settings(_env_file=None)` when that sentinel is present, so a workstation `.env` cannot redirect tests to a developer or broker-connected database.
- Added a regression test proving that test configuration is independent of a developer `.env`.
- Production/development settings continue to load the configured `.env` normally.

### TypeScript corrections

- `MarketChart` now uses literal `LineWidth` values for the Lightweight Charts crosshair configuration and an explicit `ISeriesMarkersPluginApi<Time>` ref.
- Backtest list response types preserve optional nested response fields from the generated OpenAPI schema instead of strengthening them in the frontend.
- The Lightweight chart branch requires a narrowed `selectedDataset`.
- Forming MT5 bars use the shared `toLiveMarketBar()` boundary converter so provider numeric values are serialized to the canonical decimal-string `MarketBar` contract.
- Stale quote data is scoped to the dataset that produced it; switching datasets no longer risks showing the previous symbol's quote while the next feed connects.

### ESLint / React effects

- Internal navigation on the Open Source Notices page uses `next/link`.
- Browser-storage hydration and initial async refresh work are deferred until after the effect commit and are cancelled on unmount. This preserves SSR-safe defaults and avoids synchronous state updates in effect bodies.
- Chart command handling defers React state updates while keeping imperative Lightweight Charts operations in the effect.
- TradingView Advanced Chart datafeed options are explicitly typed and destructured; the reset callback is marked as intentionally unused.
- The chart cleanup captures the indicator series map before cleanup, and unused/unstable dependencies reported in the prior lint output were addressed.

## Verified tests in this working environment

- API: `95 passed, 2 skipped`; the two skips require `TEST_POSTGRES_URL`. The dotenv-isolation regression test is included and passes with the exact commands shown below.
- MT5 Agent: `21 passed`.
- Repository quality: `30 passed, 5 subtests passed`, including the frontend response/build contract checks.
- TypeScript/TSX syntax transpilation: `25 files parsed, 0 syntax diagnostics`.
- Lightweight Charts v5.2 API usage was checked against the official 5.2 documentation for `createSeriesMarkers` and `ISeriesMarkersPluginApi`.

## Not claimed

The execution environment could not complete `npm ci` because the npm registry was unreachable (DNS resolution failure for `registry.npmjs.org`). Therefore a full TypeScript typecheck, ESLint run and Next.js production build could not be executed after these edits here. The user's previous local run used Node `24.19.0` / npm `11.17.0`, while this repository currently pins Node 22 and npm 10 in `apps/web/package.json`; the engine warning is non-fatal but the pinned toolchain is the reproducible baseline. npm 11 also reported that the `unrs-resolver` install script was not approved. This should be reviewed in the local installation before relying on the optimized resolver.

The user also observed the npm deprecation notice for ESLint `9.39.1`. ESLint 9 reached end of support on 2026-08-06; ESLint 10 is current. `eslint-config-next` 16.4.x supports ESLint 10, but this offline environment could not regenerate and validate a complete npm lockfile for the major upgrade. The checked-in ESLint 9 dependency was therefore not silently changed or given a hand-edited lock entry. Upgrade `eslint` and regenerate `package-lock.json` together in a network-enabled environment as a separate dependency maintenance change.

## Developer commands

Use Node 22 and npm 10 as pinned by `.nvmrc` and `apps/web/package.json`. In Git Bash:

```bash
cd /e/Goals/Soltan
python -m pip install -r services/api/requirements-dev.txt
PYTHONPATH=services/api python -m pytest -q services/api/tests
PYTHONPATH=services/mt5-agent python -m pytest -q services/mt5-agent/tests

cd apps/web
npm ci --no-audit --no-fund
npm run typecheck
npm run lint
npm run build
```

The API test suite no longer needs a one-off `APP_ENV` command prefix; its bootstrap isolates tests automatically. Keep `AUTO_CREATE_SCHEMA=false` in the development `.env`; schema creation for tests is explicitly configured by isolated test applications.
