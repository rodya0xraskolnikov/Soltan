# Phase 2 — Data Acquisition

- **Date:** 2026-11-06
- **Status:** PARTIAL — bounded MT5 historical-tick vertical slice implemented and tested; production provider validation remains open.
- **Baseline:** Phase 0/1 recovery source plus the user's latest `quantumtrade-typecheck-lint-pytest-repair` project archive.
- **Scope guard:** Read-only market data only. No order execution, account synchronization, Level 2, CME/GC/MGC or external news-provider ingestion was enabled.

## 1. Objective

Implement the next usable Data Acquisition slice without representing MT5 broker-terminal observations as a consolidated spot-gold tape, inferred trade flow or exchange volume. Preserve the current CSV Dataset, MT5 snapshot and quote/SSE paths. Add bounded historical tick capture, validation, immutable persistence, retrieval and explicit tick-derived price aggregation.

## 2. Implemented features

### 2.1 Provider contract and Agent

- Added a read-only `ProviderDescriptor`, `MarketDataCapability` and `DataClassification` contract.
- Current MT5 descriptor declares symbol discovery, instrument specification, L1 quote, historical OHLC and historical ticks only. It is `BROKER_REPORTED` and `independently_verified=false`.
- Added Gateway support for MetaTrader `copy_ticks_from` and its `ALL`, `INFO` and `TRADE` selectors.
- Added `Mt5ReadOnlyConnector.ticks_from()` with timezone-aware UTC input, maximum 5,000 records, millisecond timestamp preservation, stable chronological ordering, crossed-market rejection, zero-price-as-missing normalization and raw volume/flags preservation.
- The Agent does not infer aggressor side and exposes no account or order-execution method.
- Added authenticated API client submission and the bounded CLI `ticks` command, including `--dry-run`.

### 2.2 API and persistence

- Added `MarketTick` model and Alembic migration `0009_mt5_market_ticks`.
- `market_ticks` stores provider, standard symbol, exact broker symbol, terminal version, canonical event hash, source/receipt timestamps, Bid/Ask/Last, raw volume fields, MT5 flags, provenance and quality flags.
- Added unique `(provider_id, symbol, event_hash)` idempotency constraint and time/provider/broker indexes.
- Added DB-level append-only guards: SQLite UPDATE/DELETE triggers; PostgreSQL UPDATE/DELETE/TRUNCATE triggers.
- Added authenticated `POST /api/v1/mt5/ticks` with a 5,000-record bound, dialect-native conflict handling and append-only audit event.
- Added authenticated `GET /api/v1/market/ticks` with bounded chronological query.
- Added authenticated `GET /api/v1/market/ticks/candles` with an enforced 20,000-tick source-query limit.

### 2.3 Quality, semantics and aggregation

- Canonical composite hash is stable across equivalent Decimal formatting and uses millisecond event time.
- Quality flags include missing Bid/Ask, unavailable Last, absent volume fields, source clock ahead and out-of-order event; DB constraints enforce positive prices, non-crossed quotes, at least one available price and SHA-256 hash length.
- Tick aggregation supports M1/M5/M15/M30/H1/H4/D1 and explicit `LAST`, `BID`, `ASK` or `MID` price basis.
- `MID` candles are `ESTIMATED`; other bases are `BROKER_REPORTED`.
- Aggregated candles include OHLC and valid-price tick count only. No traded volume is inferred from tick count or raw volume fields, and no aggressor side is generated.
- Updated the OpenAPI contract snapshot and added quality acceptance checks.

## 3. Files created

- `services/mt5-agent/mt5_agent/providers/__init__.py`
- `services/mt5-agent/mt5_agent/providers/contracts.py`
- `services/api/app/domain/tick_data.py`
- `services/api/app/domain/tick_aggregation.py`
- `services/api/migrations/versions/0009_mt5_market_ticks.py`
- `services/api/tests/test_tick_aggregation.py`
- `scripts/quality/check_data_acquisition.py`
- `scripts/quality/test_data_acquisition.py`
- `docs/adr/ADR-013-mt5-historical-tick-acquisition.md`
- `docs/phase-reports/PHASE-2-DATA-ACQUISITION-2026-11-06.md`

## 4. Files modified

- MT5 Agent: `models.py`, `gateway.py`, `connector.py`, `api_client.py`, `cli.py`, `pyproject.toml`, provider/connector/client/CLI tests.
- API: `models.py`, `schemas.py`, `audit.py`, `routes/market_data.py`, migration/tests including PostgreSQL append-only integration coverage.
- Contracts: `packages/contracts/openapi.v1.json` and JSON Schema snapshots refreshed from the running FastAPI OpenAPI/Pydantic definitions.
- Quality: route ownership expected set updated to 36 endpoints in five routers.
- Documentation: Data Pipeline, API Specification, Database Schema, MT5 Integration, Implementation Roadmap, MT5 setup guide, architecture index, phase status, root README and CHANGELOG.

## 5. Database changes

Migration `0009_mt5_market_ticks` follows `0008_mt5_live_candle_volume`. The migration creates `market_ticks`, the unique idempotency constraint, three query indexes and append-only triggers for SQLite/PostgreSQL.

Migration round-trip executed on a temporary SQLite database:

1. `alembic upgrade head`
2. `alembic downgrade 0008_mt5_live_candle_volume`
3. `alembic upgrade head`

**Result: PASS.** A migration-level test also inserted a row and confirmed SQLite rejected a crossed quote and malformed event hash, rejected UPDATE and DELETE, and retained the original valid row.

## 6. API changes

| Method | Endpoint | Behavior |
|---|---|---|
| POST | `/api/v1/mt5/ticks` | Authenticated owner/analyst ingest; max 5,000; idempotent; audited |
| GET | `/api/v1/market/ticks` | Authenticated chronological query; max 5,000 |
| GET | `/api/v1/market/ticks/candles` | Authenticated bounded tick aggregation; max 20,000 input ticks |

API version remains `/api/v1`. OpenAPI/JSON Schema snapshots were regenerated and `scripts/export_contracts.py --check` passes.

## 7. Tests executed and results

All API test files were run in separate invocations because the whole API suite exceeded this environment's single-command time budget. Results by group:

| Suite | Result |
|---|---:|
| API + Audit tests | 29 passed |
| Auth + Config + Market Data + Tick Aggregation | 38 passed |
| Backtest + CLI + Quant Phase 09 + Strategy Migration | 39 passed |
| **Backend API total** | **106 passed** |
| PostgreSQL integration tests | **3 skipped** — no `TEST_POSTGRES_URL` |
| MT5 Agent | **26 passed** |
| Repository quality | **31 passed, 5 subtests passed** |
| API router boundary | PASS — 36 routes in 5 routers |
| Phase 2 data-acquisition static acceptance | PASS |
| Python compileall | PASS |
| OpenAPI contract check | PASS |
| SQLite Alembic round-trip | PASS |
| Tick append-only migration test | PASS on SQLite |

## 8. External/environmental gates not verified

- No real Windows MT5 terminal or selected broker was available; `copy_ticks_from` was tested with deterministic gateway fakes, not a live broker session.
- PostgreSQL integration tests were skipped because `TEST_POSTGRES_URL` was not provided. PostgreSQL trigger DDL is in the migration and CI test but has not run in this environment.
- No Ruff executable is installed in the current environment; Python lint was not run.
- No npm/Next.js command was needed for the backend tick path; frontend browser/E2E behavior for the new API was not implemented or tested in this phase.
- No continuous historical tick poller, persistent watermark/recovery job, real-time tick stream, Redis fanout, retention/partition policy or external data provider was added.

## 9. Security and financial-data notes

- Agent remains read-only; no `order_send`, account operation or order route was introduced.
- MT5 ticks remain `BROKER_REPORTED`, not independently verified.
- Identical same-millisecond observations with identical data/flags may collapse under the documented composite hash; the hash is not a provider-native ID.
- `volume` and `volume_real` preserve terminal-reported meanings. They are not automatically treated as consolidated XAUUSD spot volume.
- `LAST` is the terminal's Last field and may be absent for OTC FX/CFD feeds. `MID` is a price midpoint, not a trade price.
- L2/DOM, Footprint, Delta, CVD and exchange-wide volume remain disabled without suitable data/venue capability.

## 10. Remaining tasks and next-phase dependencies

To close Phase 2, validate on a real Windows MT5 terminal and broker; capture a small bounded sample and check broker symbol/timezone/field semantics; run PostgreSQL CI including tick immutability and concurrent idempotent ingestion; and design incremental watermarks, backfill/reconnect semantics and retention before scheduling repeated pulls. Continuous tick streaming and generalized licensed providers should be separate tasks with explicit provider contracts and load tests.

Phase 3 should not treat the current tick store as a consolidated order-flow feed. Any order-flow module must first validate a venue/provider with trade quantity and aggressor-side semantics.
