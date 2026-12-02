# Roadmap Phase 07 — MT5 Read-only Agent

**Status:** PARTIAL  
**Date:** 2026-10-22  
**Purpose:** Implement a bounded Windows-hosted reader for MetaTrader 5 that submits authenticated snapshots of closed market bars to the API without adding any order-execution capability.

## Implemented

- Added the independent package `services/mt5-agent` with a narrow `Mt5Gateway` protocol and lazy adapter for the official `MetaTrader5` package.
- Added a read-only connector for terminal health, safe symbol discovery, reported contract metadata, quote diagnostics, and OHLC history.
- Closed-bar history starts at MT5 position `1`; position `0` is the currently forming candle according to the MetaQuotes API documentation. Results are converted to UTC, sorted chronologically, and checked for duplicate timestamps, non-finite/non-positive prices, OHLC invariant violations and bounded record counts.
- Contract size, point, tick size/value, digits and currency metadata are preserved only if the terminal reports them; missing/zero fields remain unknown rather than being filled with defaults.
- Quote diagnostics use Bid/Ask sanity and a configurable stale threshold. Quote is diagnostic only and is not persisted as a live quote by the snapshot endpoint.
- Added CLI commands: `health`, `list-symbols`, `inspect-symbol` and `sync --dry-run` / snapshot sync.
- The API accepts a role-protected immutable snapshot through `POST /api/v1/mt5/snapshots`, reuses identical snapshots idempotently and reports latest snapshot information at `GET /api/v1/mt5/status`.
- Agent API submission uses the application's login session, `HttpOnly` session cookie and CSRF/Origin contract. Non-loopback HTTP is rejected by URL validation; remote API endpoints require HTTPS.
- Frontend shows the latest snapshot status and reported instrument specification without claiming a live connection. System status uses `NOT_PROBED_BY_API` for current terminal connectivity.
- Added unit tests using a fake gateway; malformed broker `digits` metadata and unsafe/ambiguous API URL shapes are rejected. Added API tests proving MT5 status needs a session and `viewer` cannot submit snapshots. These tests do not claim to test an actual MT5 terminal.
- Added ADR-006 and Windows/Git Bash setup documentation.

## Main files

- `services/mt5-agent/mt5_agent/{config,models,gateway,connector,api_client,cli,errors}.py`
- `services/mt5-agent/tests/test_connector.py`
- `services/mt5-agent/tests/test_config_and_client.py`
- `services/api/app/{api,schemas,config,audit}.py`
- `services/api/tests/test_api.py`
- `apps/web/components/QuantWorkbench.tsx`
- `apps/web/lib/types.ts`
- `apps/web/app/globals.css`
- `docs/mt5-setup.md`, `docs/adr/ADR-006-windows-mt5-readonly-agent.md`

## Tests executed

- Command: `PYTHONPATH=services/api:services/mt5-agent pytest -q services/api/tests services/mt5-agent/tests`
- Result: **68 passed, 2 skipped**.
- The skipped tests require `TEST_POSTGRES_URL` and were not run against a real PostgreSQL instance.
- Command: `PYTHONPATH=services/api python scripts/export_contracts.py --check` — PASS.
- Command: `python scripts/quality/check_typography.py` — PASS.
- Command: `python -m compileall -q services/api/app services/mt5-agent/mt5_agent services/api/tests services/mt5-agent/tests` — PASS.
- Command: SQLite Alembic `upgrade → downgrade base → upgrade` — PASS.
- Command: `bash -n scripts/dev/check_docker_registry.sh scripts/db/backup_postgres.sh scripts/db/restore_postgres.sh` — PASS.
- Targeted security tests: unauthenticated `GET /mt5/status` returns 401; `viewer` snapshot import returns 403; ambiguous API URLs with userinfo/path/query/fragment are rejected — PASS.
- Ruff — NOT RUN because the tool is not installed in the current environment; installing it from the package index also failed due to DNS/name-resolution failure.
- Frontend `npm ci`, typecheck, lint and build — NOT RUN; the npm lockfile is absent and registry access was previously unavailable.
- User-reported Windows terminal evidence (2026-10-22): `health` reports `CONNECTED`; `list-symbols --contains XAU` includes visible `XAUUSD`. A sync dry-run using `XAUUSDm` returned `MT5_SYMBOL_NOT_FOUND`; the corrected `XAUUSD` dry-run and successful snapshot submission are not yet evidenced. Contract/quote values remain unverified.
- PostgreSQL/Compose on the target Windows machine — NOT VERIFIED.

## Data/provenance boundaries

- The API stores snapshots as `USER_SUPPLIED` and labels provenance `USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED`. The agent-to-API transport is authenticated, but the API does not cryptographically attest that a snapshot came from a specific terminal/broker.
- `spread` from MT5 bars is expressed in broker points and is marked `spread_unit=BROKER_POINTS`. Do not treat it as a price-unit spread without converting using the corresponding reported point metadata.
- A successful snapshot only means that an immutable dataset was submitted. It does not mean the API can currently reach or monitor the MT5 terminal.
- Repeated syncs create new snapshots when content or instrument metadata changes. Incremental cursor tracking, retention, scheduled jobs, retries during mid-sync disconnect, and persistent quote storage remain out of scope for this slice.
- No order placement method is exposed. Live execution is excluded from Release 1.

## Acceptance criteria

- [x] Read-only gateway interface contains no order-placement method.
- [x] Connector excludes the forming candle and validates OHLC/time ordering.
- [x] Agent authenticates to API and submits with session/CSRF.
- [x] API requires `owner`/`analyst` for snapshot import and performs payload validation.
- [x] Identical snapshots are idempotently reused; changed contract metadata yields a new immutable snapshot.
- [x] UI labels snapshot availability separately from current terminal connectivity.
- [x] Unit/integration-test coverage exists for fake gateway and local database behavior.
- [x] User-reported terminal health and symbol discovery return a connected terminal and visible `XAUUSD`.
- [ ] Successful closed-bar dry-run and snapshot submission with exact broker symbol `XAUUSD`.
- [ ] Real broker contract spec and quote verified against terminal output.
- [ ] PostgreSQL integration suite and target Compose smoke test pass.
- [ ] Full Frontend typecheck/lint/build passes.
- [ ] Incremental sync/retention/job semantics designed and tested before recurring sync is scheduled.

## Next phase

Do not claim Phase 07 complete until the actual Windows/MT5 terminal test and PostgreSQL/Compose/Frontend release gates are recorded. Once those gates are closed, proceed to extend chart source/freshness/history behavior and then implement the remaining Quant Core. Keep all live execution endpoints absent.
