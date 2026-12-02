# QuantumTrade — Architecture Recovery & Enterprise Implementation Blueprint

**Prepared:** 2026-11-05  
**Baseline inspected:** `quantumtrade-live-trading-build-fix.zip`  
**Product:** XAUUSD AI Trading Intelligence & Execution Platform  
**Decision status:** Approved for Phase 0 and Phase 1 implementation only (2026-11-05). Later phases remain gated.

---

## 0. Executive Decision

Recover the existing project as a **modular monolith with explicit domain boundaries and independently deployable adapters**, not as a premature microservice fleet. Preserve the working Next.js, FastAPI, SQLAlchemy/Alembic, PostgreSQL-compatible persistence, deterministic Quant Core, existing MT5 read-only agent, and Lightweight Charts integration. Refactor incrementally behind stable API contracts.

The platform will be built in distinct capability planes:

1. **Market Data Plane** — source adapters, normalization, quality, provenance, immutable history and real-time quote state.
2. **Research & Quant Plane** — indicators, Price Action, ICT, profiles, order flow, regime detection and MTF context.
3. **Strategy & Signal Plane** — declarative StrategySpec, deterministic strategy execution, ensemble/confluence and explainable signals.
4. **Risk Plane** — instrument-aware sizing, pre-trade checks, account/exposure limits and independent hard blocks.
5. **Execution Plane** — Paper first, then a separately approved MT5 execution bridge with idempotency and broker reconciliation.
6. **Product Plane** — Next.js workspaces, charting, strategy research, backtests, positions, news and AI analyst.
7. **Reliability Plane** — audit, event envelopes, health, metrics, backups, migrations and security gates.

**Non-negotiable default:** `ANALYSIS_ONLY`. Paper Trading is a separate simulated execution mode. Real order submission remains disabled until a new execution ADR, broker validation, risk gate, idempotency, reconciliation, kill-switch and controlled-live acceptance suite are approved.

---

## 1. Repository Recovery — Verified Baseline

### 1.1 What is present

The archive already contains a functioning initial codebase:

- `apps/web`: Next.js 16.4.2, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.3, Lightweight Charts 5.2.1.
- `services/api`: FastAPI 0.143.3, Pydantic 2.13.5, SQLAlchemy 2.0.54, Alembic 1.18.4; Python 3.13 target.
- `services/mt5-agent`: Windows-hosted, read-only MetaTrader 5 adapter.
- `packages/contracts`: versioned OpenAPI and JSON Schema snapshots.
- `services/api/app/domain`: market data parsing, indicators, strategy validation, signal generation, deterministic backtest and closed-bar forward simulation.
- `apps/web/components`: authenticated workbench, chart, dashboard, terminal and Live Trading workspace.
- Eight Alembic revisions (`0001`–`0008`) and existing API/MT5/quality tests.

### 1.2 Existing persistence entities

Current SQLAlchemy models cover:

- `datasets`, `market_bars`
- `backtest_runs`, `backtest_trades`, `backtest_equity_points`
- `users`, `auth_sessions`, `auth_login_attempts`, `audit_events`
- `live_backtest_sessions`, `live_backtest_trades`
- `mt5_live_quotes`
- `strategy_definitions`, `strategy_versions`

There are currently **no authoritative trading account, order, deal, broker position, execution-attempt, or risk-check tables**. The UI must not imply that these backend capabilities are available merely because a panel exists.

### 1.3 Verified tests in this inspection

Commands were run from the extracted archive:

```bash
PYTHONPATH=services/api python -m pytest -q services/api/tests
# 94 passed, 2 skipped (PostgreSQL integration requires TEST_POSTGRES_URL)

PYTHONPATH=services/mt5-agent python -m pytest -q services/mt5-agent/tests
# 21 passed

python -m pytest -q scripts/quality
# 21 passed

python -m compileall -q services/api/app services/api/tests services/mt5-agent/mt5_agent services/mt5-agent/tests
# passed

PYTHONPATH=services/api python scripts/export_contracts.py --check
# contracts up to date
```

Combined: **136 passed, 2 skipped** across the three suites above. These are not PostgreSQL, real-terminal, browser E2E, performance or production-readiness proof.

### 1.4 Recovery blockers and documentation drift

- The supplied ZIP has no `.git` directory; branch history, commit graph and upstream identity cannot be restored from this artifact. The code snapshot can be recovered, but not its Git history.
- `apps/web/package-lock.json` is present and non-empty. The root `package-lock.json` is only an 85-byte empty placeholder and there is no root `package.json`; it should be removed or deliberately formalized during Foundation work.
- `apps/web/package-lock.json` is present, non-empty and consistent with `apps/web/package.json`. `npm ci --no-audit --no-fund` was attempted from `apps/web` but package downloads failed with `EAI_AGAIN registry.npmjs.org`; any partial `node_modules` created by the failed attempt is not a valid installation. Full `tsc`, ESLint and Next production build therefore remain unverified.
- Docker is unavailable in this environment. Compose, PostgreSQL migrations and backup/restore have not been tested against a live PostgreSQL container.
- README, `docs/audit/phase0-current-audit.md`, and `docs/phase-status.md` contained older statements about missing lockfiles and older phase dates. They are reconciled as part of Phase 0/1.
- README refers to a GitHub Actions quality workflow, but `.github/workflows` was absent from the inspected ZIP; Phase 1 adds it.
- `services/api/app/api.py` is a large route module; `schemas.py` and `models.py` are broad shared files; `QuantWorkbench.tsx` and `globals.css` are large. These are controlled refactor targets, not reasons for a rewrite.

---

## 2. Requirements Analysis & Scope Boundaries

### 2.1 Core functional domains

| Domain | Responsibility | Authoritative output |
|---|---|---|
| Instrument Registry | Canonical symbols, broker aliases, contract metadata | Versioned instrument specification |
| Market Data | Quotes, ticks, bars, depth, source health | Normalized events with provenance |
| Data Quality | Freshness, ordering, gaps, duplicates, outliers | Quality report and ingestion decision |
| Charting | Candle/tick rendering, drawings, indicators, overlays | Visual projection only; never source of truth |
| Quant Analysis | Indicators, structure, ICT, Profile, Order Flow | Deterministic feature/event records |
| Regime | Trend/range/volatility/event/illiquid state | Regime + evidence + confidence metadata |
| Strategy | Strategy DSL, versions, parameters, filters | Versioned strategy evaluations |
| Signals | Candidate/confirmed/triggered/invalidated lifecycle | Explainable signal with evidence and expiry |
| Risk | Monetary risk, exposure, margin and safety policy | Allow / warn / block decision with reason codes |
| Backtest | Event-time simulation and reproducible reports | Immutable run, trades, metrics and assumptions |
| Paper Trading | Virtual orders and fills against live market events | Simulated account/positions with explicit label |
| Execution | Broker commands and reconciliation | Broker-acknowledged order/deal/position state |
| News/Macro | Licensed headlines, event calendar and macro series | Source-attributed event/research record |
| AI Analyst | Explanations and research over saved evidence | Cited/traceable narrative, never raw market facts |

### 2.2 Important distinctions

- XAUUSD spot is OTC and broker-specific. One broker's quote, tick volume or DOM is not a consolidated world-gold feed.
- GC/MGC are exchange-traded futures. They may be correlated context, but their prices, volumes, tick sizes, timestamps and contract lifecycle remain separate instruments.
- Broker tick volume, exchange trade volume, trade count, bid/ask classified volume and L2 resting depth are different measures; every chart layer must show its source and classification.
- Volume Profile from OHLCV allocation is `ESTIMATED`; it must not be labeled exchange trade-by-trade Volume Profile.
- Delta from actual aggressor-side trades and Delta inferred by Quote/Tick Rule must be separately identified.
- Market Depth/Heatmap only describes the reporting venue/provider and must not be labeled global liquidity.
- News sentiment and observed price/volatility reaction are different measurements.
- Historical backtest, closed-bar forward test, Paper Trading and broker execution are distinct environments and must have separate ledgers/status labels.

### 2.3 Ambiguities that do not block architecture, but do block production integrations

1. Exact MT5 broker, server, account currency and exact broker symbol (including suffix/prefix).
2. Contract size, tick size/value, lot minimum/maximum/step, stop/freeze levels, execution/filling modes and margin model for the target symbol.
3. Whether that broker exposes market depth for XAUUSD and the permitted retention/display of those updates.
4. Licensed source for exchange futures, market depth, economic calendar, financial news and options data.
5. Initial user model: this blueprint assumes **local-first single workspace with the existing owner/analyst/viewer RBAC**, not production multi-tenant SaaS.
6. Live execution is not authorized by this specification alone; it remains a separately gated later phase.

---

## 3. Target Architecture

### 3.1 High-level topology

```text
┌────────────────────────────── Product Plane ──────────────────────────────┐
│ Next.js App Router / React / TypeScript                                  │
│ Dashboard | Live Trading | Chart | Strategies | Signals | Backtests | AI  │
│ Feature state + typed API client + chart adapter + accessible UI          │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ HTTPS / SSE / WebSocket
┌───────────────────────────────▼───────────────────────────────────────────┐
│ FastAPI Modular Application                                                │
│ API Routers → Application Use Cases → Domain Services → Ports/Interfaces  │
│ Auth/RBAC | Data | Analysis | Strategies | Signals | Risk | Backtests      │
│ Orders/Execution (disabled until approved) | News | Operations             │
└──────────────┬──────────────────────┬──────────────────────┬───────────────┘
               │                      │                      │
       ┌───────▼────────┐    ┌────────▼────────┐    ┌────────▼────────┐
       │ PostgreSQL     │    │ Provider Ports  │    │ Worker Runtime  │
       │ Alembic        │    │ MT5 / Broker    │    │ Backtest /      │
       │ immutable runs │    │ CME / News /    │    │ imports / news  │
       │ audit + orders │    │ Calendar / L2   │    │ jobs (later)    │
       └────────────────┘    └────────┬────────┘    └─────────────────┘
                                     │ authenticated, bounded messages
                            ┌────────▼─────────┐
                            │ Windows MT5 Host │
                            │ Read-only Agent  │
                            │ (existing)       │
                            └──────────────────┘

Future, separately approved:
Windows MT5 Execution Agent → Broker trade server
(no order method in the current read-only agent)
```

### 3.2 Architecture style

- Start with a **modular monolith** for the API. Do not split into microservices without measured load, independent scaling, deployment or fault-isolation need.
- Keep MT5 Windows adapters as separate processes because MetaTrader terminal IPC is host-bound and should not be imported into the Linux API container.
- Introduce a Worker process when backtests, optimization, large imports or news ingestion become long-running. Until then, avoid premature Celery/Redis complexity.
- Define ports/interfaces now so provider and worker implementations can be swapped without changing domain logic.
- Use a PostgreSQL transactional outbox for durable business events when order/risk workflows are introduced. A small in-process event publisher is acceptable only for non-critical single-process fanout during the initial local build.

### 3.3 Application layers

1. **API layer:** routing, authentication, authorization, request/response schemas, rate limits and error mapping.
2. **Application layer:** use cases, transaction boundaries, orchestration and idempotency.
3. **Domain layer:** pure financial/quant rules, value objects, policy decisions and deterministic engines.
4. **Infrastructure layer:** SQLAlchemy repositories, MT5 adapters, market data clients, cache, queue and storage.
5. **Presentation layer:** Next.js components and chart projections; never performs authoritative position sizing or broker validation.

---

## 4. Technology Decisions

| Area | Decision | Reason / condition |
|---|---|---|
| Frontend | Keep Next.js 16.4.2, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.3 | Existing working base; validate full build before changing major versions |
| Frontend state | React state for local form/UI; TanStack Query only for server cache; Zustand only for cross-workspace ephemeral state if justified | Avoid state-library duplication |
| Forms/validation | Pydantic is server authority; introduce React Hook Form/Zod only where complex forms justify it | Never trust frontend-only validation |
| Chart | Keep Lightweight Charts 5.2.1 as default; build custom primitives/plugins behind a `ChartAdapter` | Existing integration, small/performance-oriented, Apache 2.0 with required attribution |
| Chart alternative | Run a POC for OpenAlgo Charts before any replacement | It currently reports Apache-2.0 and advanced drawings/alerts/replay; must test API parity, performance and maintenance fit |
| Backend | Keep Python 3.13, FastAPI, Pydantic 2, SQLAlchemy 2, Alembic | Already in repo and tests |
| Quant Core | Python domain services; Decimal for money/price-sensitive calculations; NumPy/Polars only for measured workloads | Correctness and reproducibility first |
| Database | PostgreSQL as primary; SQLite only for local unit tests | Current models/migrations support this direction |
| Time-series DB | Do not add TimescaleDB initially; use indexed/partitioned PostgreSQL after benchmark | Avoid new operational dependency before scale is demonstrated |
| Cache/eventing | No mandatory Redis in Phase 0/1; define interfaces; add Redis Streams/PubSub when multi-process fanout/queues require it | Current system is local-first and single API process |
| Background work | Add a Worker service after jobs become long-running; select Dramatiq/Celery only after retry/idempotency requirements are fixed | Backtests/optimization/news need background execution, but not a premature distributed platform |
| Object storage | Local filesystem for dev exports; S3-compatible storage when raw tick files/report artifacts justify it | Preserve immutable datasets without storing very large blobs in relational tables |
| Observability | Structured logs + request ID now; Prometheus/OpenTelemetry/Grafana when multiple processes/provider feeds are operational | Instrument before scaling |
| Deployment | Docker Compose for local Postgres/API/Web; Windows host process for MT5 Agent | Matches current repo and MT5 host constraints |

---

## 5. Proposed Monorepo Structure

Refactor progressively; do not move all files in one destructive change.

```text
quantumtrade/
├── apps/
│   └── web/
│       ├── app/
│       │   ├── (auth)/login/
│       │   ├── (terminal)/dashboard/
│       │   ├── (terminal)/live-trading/
│       │   ├── (terminal)/chart/
│       │   ├── (terminal)/strategies/
│       │   ├── (terminal)/signals/
│       │   ├── (terminal)/backtests/
│       │   └── settings/
│       ├── features/
│       │   ├── market-data/
│       │   ├── charting/
│       │   ├── analysis/
│       │   ├── strategies/
│       │   ├── signals/
│       │   ├── trading/          # UI only; API is source of truth
│       │   ├── risk/
│       │   ├── news/
│       │   └── account/
│       ├── components/
│       │   ├── shell/
│       │   ├── terminal/
│       │   └── shared/
│       ├── lib/
│       └── styles/
├── services/
│   ├── api/
│   │   ├── app/
│   │   │   ├── api/v1/routers/
│   │   │   ├── application/
│   │   │   │   ├── market_data/
│   │   │   │   ├── strategies/
│   │   │   │   ├── signals/
│   │   │   │   ├── backtests/
│   │   │   │   ├── risk/
│   │   │   │   └── trading/
│   │   │   ├── domain/
│   │   │   │   ├── instruments/
│   │   │   │   ├── market_data/
│   │   │   │   ├── indicators/
│   │   │   │   ├── price_action/
│   │   │   │   ├── ict/
│   │   │   │   ├── profiles/
│   │   │   │   ├── order_flow/
│   │   │   │   ├── regime/
│   │   │   │   ├── strategies/
│   │   │   │   ├── signals/
│   │   │   │   ├── risk/
│   │   │   │   └── backtesting/
│   │   │   ├── infrastructure/
│   │   │   │   ├── persistence/
│   │   │   │   ├── providers/
│   │   │   │   ├── event_bus/
│   │   │   │   └── storage/
│   │   │   └── config/
│   │   ├── migrations/
│   │   └── tests/
│   ├── mt5-agent/                # keep existing Windows read-only agent
│   ├── worker/                   # introduce only for durable async jobs
│   └── mt5-execution-agent/      # future, isolated, separately approved
├── packages/
│   └── contracts/
│       ├── openapi.v1.json
│       ├── schemas/
│       └── events/
├── data/
│   ├── fixtures/                 # synthetic QA only
│   └── samples/
├── docs/
│   ├── adr/
│   ├── architecture/
│   ├── phase-reports/
│   └── runbooks/
├── scripts/
│   ├── quality/
│   ├── db/
│   └── dev/
├── docker-compose.yml
└── .github/workflows/            # add during Foundation; absent in inspected ZIP
```

**Migration rule:** first extract one route/service family while maintaining existing endpoint URLs and OpenAPI behavior; then extract the next. No simultaneous rename of all packages or routes.

---

## 6. Data Provider & Acquisition Architecture

### 6.1 Provider contracts

Define explicit protocols and capability declarations:

```python
class MarketDataProvider(Protocol):
    capabilities: ProviderCapabilities
    async def list_instruments(self) -> list[ProviderInstrument]: ...
    async def get_quote(self, symbol: ProviderSymbol) -> ProviderQuote | None: ...
    async def get_bars(self, request: BarsRequest) -> BarsBatch: ...
    async def stream_quotes(self, request: QuoteSubscription) -> AsyncIterator[ProviderQuoteEvent]: ...
    async def get_market_depth(self, symbol: ProviderSymbol) -> MarketDepthSnapshot | None: ...

class NewsProvider(Protocol): ...
class EconomicCalendarProvider(Protocol): ...
class HistoricalDataProvider(Protocol): ...

# Kept separate from market-data read permissions.
class TradingExecutionProvider(Protocol): ...
```

Capabilities must be explicit: `QUOTE_L1`, `TICKS`, `OHLC`, `REAL_VOLUME`, `TICK_VOLUME`, `TRADES_WITH_AGGRESSOR`, `MARKET_DEPTH_L2`, `ACCOUNT_READ`, `ORDER_PREVIEW`, `ORDER_SUBMIT`, `ORDER_MODIFY`, `ORDER_CANCEL`, `POSITION_CLOSE`.

Do not assume every provider supports every capability.

### 6.2 Canonical data envelope

Each normalized observation/event should carry:

- `event_id`, `schema_version`, `event_type`
- `instrument_id`, `provider_id`, `provider_symbol`, `venue`
- `event_time_utc`, `received_at_utc`, optional `sequence`
- `data_classification`: `EXCHANGE_REPORTED`, `BROKER_REPORTED`, `PROVIDER_AGGREGATED`, `ALGORITHMICALLY_CLASSIFIED`, `ESTIMATED`, `SIMULATED`
- `quality_state`, `quality_flags`, `source_reliability`
- `payload`, `correlation_id`, `trace_id`

Use aware UTC timestamps everywhere in storage. Preserve provider/local timestamp and timezone metadata for audit. Deduplication must use stable provider event IDs where available; otherwise use a documented composite key and retain uncertainty.

### 6.3 Pipeline

```text
Provider Adapter
  → Raw Capture / bounded batch
  → Schema Validation
  → Symbol & Contract Normalization
  → UTC / Clock-Skew Normalization
  → Deduplication + Ordering
  → OHLC / Tick / Depth Quality Checks
  → Provenance Classification
  → Canonical Market Event
      ├─ immutable historical store
      ├─ latest quote / forming bar cache
      ├─ analytical consumers
      └─ authenticated client stream
```

Separate the immutable historical bars from the current forming candle and latest quote. Never rewrite closed history silently. Corrections must create an auditable revision/reconciliation event.

### 6.4 Initial provider policy

- **Spot XAUUSD:** MT5 broker feed is the first practical adapter already in the repo; broker identity, suffix and actual feed behavior still need live verification.
- **GC/MGC:** use a licensed CME data source when required; store them as independent instruments and never relabel their volume as spot volume.
- **Macro series:** FRED can be evaluated for public macro time series, with a registered API key, required attribution and per-series rights checks.
- **News/calendar:** choose a provider after rights, retention, redistribution, timestamp, revision and cost review. Do not scrape/repackage Forex Factory while its ingestion ADR remains license-blocked.
- **Depth:** MT5 may expose broker-specific market depth when the broker/terminal supports it; this must be detected by capability, not assumed.
- **Options/GEX:** remain disabled until a relevant gold-options source, contract mapping and license exist.

---

## 7. Real-Time & Event Architecture

### 7.1 Event envelope

```json
{
  "event_id": "uuid",
  "event_type": "PRICE_UPDATE",
  "schema_version": 1,
  "occurred_at": "UTC ISO-8601",
  "received_at": "UTC ISO-8601",
  "source": {"provider_id": "...", "venue": "..."},
  "instrument_id": "...",
  "sequence": 12345,
  "correlation_id": "...",
  "payload": {}
}
```

### 7.2 Delivery guarantees

- Market quote updates may be latest-value/coalesced for display; they are not a durable trading ledger.
- Order/risk/audit events must be durable, ordered by aggregate, and idempotently processed.
- Use an outbox pattern for state-changing commands; consumers record processed event IDs.
- Reconnect must return the last acknowledged sequence or trigger a full state reconciliation when gaps cannot be replayed.

### 7.3 Transport

- Keep existing authenticated SSE quote stream during compatibility work.
- Add a versioned WebSocket gateway for multiple topics (quotes, bar updates, signals, positions, order lifecycle) only after event schemas and authorization are stable.
- Browser stream disconnect or stale updates must visibly transition state; last-seen price must not remain labeled `LIVE`.
- Redis Streams/PubSub is a later implementation option for multi-process fanout; it is not a Phase 0/1 prerequisite.

---

## 8. Charting Architecture

### 8.1 Chart core

Keep Lightweight Charts as the default renderer in the first implementation. Add a `ChartAdapter` boundary so rendering engine changes do not leak into feature components:

- `setSeriesData`, `updateBar`, `setVisibleRange`, `setCrosshair`
- `addOverlay`, `removeOverlay`, `updateOverlay`
- `addDrawing`, `updateDrawing`, `deleteDrawing`
- `fitContent`, `screenshot`, `exportVisibleData`
- capability flags for replay, panes, custom primitives, synchronized charts

### 8.2 Overlay ownership

Analysis engines produce typed events/levels; chart components only project them to pixels/time/price coordinates. Drawing state is distinct from computed analytical overlays and both are distinct from broker positions/orders.

Every overlay carries `source`, `data_classification`, `algorithm_version`, `created_at`, `valid_from`, optional `invalidated_at`, `confidence/evidence`, and display settings.

### 8.3 Indicator registry

Each indicator definition declares:

- stable key and version
- input series (OHLC, volume class, tick/trade data)
- output series and pane/overlay type
- warm-up bars and null policy
- configurable validated parameters
- server calculation implementation
- update mode (closed bar / intrabar)
- numerical test fixtures and reference implementation

Pine Script or TradingView community scripts are not executable in Lightweight Charts. Reimplement only with explicit specification, test fixtures and license review.

### 8.4 Chart library comparison

Keep Lightweight Charts now. Build an isolated OpenAlgo Charts POC to compare drawing tools, alerts, replay, custom studies, performance, accessibility, migration effort and attribution before considering replacement. Do not introduce proprietary chart SDKs without a purchased/verified license.

---

## 9. Strategy, Signal & Regime Architecture

### 9.1 Declarative StrategySpec

Continue the existing versioned Pydantic `StrategySpec`; do not execute arbitrary user or AI-generated Python. Strategy definitions are immutable versions with canonical JSON hash and audit events.

Each strategy must declare:

- module/type and semantic version
- instrument scope and timeframes
- required data capabilities and data classifications
- warm-up/history requirements
- entry and exit rules
- invalidation logic
- stop/target method
- filters and session/timezone definition
- allowed regime(s)
- risk constraints
- parameters with type/range/default and validation
- backtest compatibility and known assumptions

### 9.2 Engine protocol

`StrategyEvaluator` is pure and deterministic for a fixed input window + spec + engine version. Add separate handlers for bars, ticks and depth only where required. Each strategy declares its input granularity; a bar-only strategy must not pretend it used footprint/depth confirmation.

### 9.3 MTF orchestration

Use completed H1 context → M15 setup → M1 trigger in a time-causal orchestrator. Each timeframe has a watermark/last completed timestamp. A faster timeframe cannot consume a future higher-timeframe bar. Conflicts are surfaced, not hidden in a single averaged score.

### 9.4 Signals

Signal lifecycle: `CANDIDATE → CONFIRMED → TRIGGERED → INVALIDATED | EXPIRED | CLOSED`.

Signal payload contains strategy/version, direction, timestamp, entry zone/price, stop, targets, RR, estimated risk, regime, data provenance, supporting/conflicting evidence, expiry, and invalidation condition. Probability must be labeled as calibrated probability only after out-of-sample calibration; otherwise show an uncalibrated score with explicit wording.

### 9.5 Ensemble

Ensemble logic must group correlated/overlapping evidence and avoid double-counting several indicators that derive from the same prices. Each sub-strategy result stays independently inspectable; meta-decision rules are deterministic and versioned.

---

## 10. Backtesting & Research Architecture

### 10.1 Authoritative event-driven engine

Use one event-driven execution model as the authority for realistic backtests and Paper Trading. A vectorized engine may be used for screening/parameter exploration, but any promoted result must be re-run through the authoritative engine.

Components:

- Data Handler / timestamp synchronizer
- Event Clock / replay engine
- Strategy Runtime
- Portfolio & Position Manager
- Order State Machine
- Execution Simulator
- Risk Engine
- Fee / Spread / Slippage / Swap / Margin models
- Performance Analyzer
- Report & provenance generator

### 10.2 Execution modeling

At minimum support Bid/Ask, spread, commission, swap/financing, tick size/value, volume step, slippage, latency, session gaps, stop/limit/market fills, partial fills, rejection and ambiguous same-bar stop/target collisions. Tick data is mandatory for claims that need intrabar event ordering; otherwise use a documented conservative rule.

### 10.3 Reproducibility

Every run stores immutable references to dataset hash, strategy hash/version, engine version, execution model, instrument spec version, fees, provider provenance and parameter set. Reports include in-sample/out-of-sample splits and leakage checks.

### 10.4 Async jobs

Backtests and optimization move to jobs with states `QUEUED`, `RUNNING`, `CANCELLING`, `SUCCEEDED`, `FAILED`, `CANCELLED`. Store progress, heartbeat, logs, output artifact and cancellation state. Do not keep large backtests in an HTTP request lifecycle.

---

## 11. Risk & Execution Architecture

### 11.1 Risk as an independent boundary

Strategy code cannot override risk policy. Pre-trade checks execute server-side and return a structured immutable decision:

- `ALLOW`, `WARN`, or `BLOCK`
- reason codes and policy version
- quote age and market-data quality
- instrument specification version
- requested vs rounded volume
- monetary risk and account-currency conversion evidence
- estimated margin and free margin (broker-derived where available)
- spread/slippage/news/session restrictions

Use `Decimal` for monetary calculations. Avoid a generic `distance × lot` shortcut; use validated contract specifications and broker-side calculation/checks where available.

### 11.2 Execution state machine

```text
DRAFT
  → VALIDATED
  → RISK_APPROVED
  → PREVIEWED
  → USER_CONFIRMED
  → SUBMITTED
  → ACKNOWLEDGED
  → PARTIALLY_FILLED → FILLED
  ├─ REJECTED
  ├─ CANCELLED
  ├─ EXPIRED
  └─ UNKNOWN → RECONCILIATION_REQUIRED
```

HTTP 200/202 is not proof of fill. Broker result and subsequent order/deal/position queries must determine final state.

### 11.3 Idempotency and reconciliation

Every command carries a client-generated idempotency key scoped to user/account. Repeating the same key and identical payload returns the prior command result; same key with changed payload is rejected. On timeout/unknown, query broker by stable identifier/comment/magic and reconcile before any retry.

### 11.4 Separate execution agent

Do not add trading methods to the current read-only agent. When Phase 20 is approved, introduce a distinct Windows Execution Agent with:

- minimal broker permissions and account allow-list
- signed/authenticated requests from API
- `order_check`/contract checks before `order_send`
- request IDs, magic number, idempotency and audit
- broker order/deal/position synchronization
- deny-by-default mode and remote kill switch
- no secrets or terminal passwords in the browser/API logs

### 11.5 Kill switch semantics

Separate controls:

1. Stop new submissions.
2. Cancel pending orders.
3. Close positions.

Closing positions is a separate high-impact operation with explicit summary and confirmation; it must not be bundled silently with disconnect behavior. Feed failure blocks new entries; it does not automatically liquidate positions unless a separately reviewed policy explicitly requires that action.

---

## 12. Initial Database Schema

Existing tables are retained and evolved through additive Alembic migrations. Proposed domains:

### Identity & security

`users`, `auth_sessions`, `auth_login_attempts`, `api_credentials` (encrypted/rotatable), `role_bindings`, `audit_events`.

### Reference & provider registry

`instruments`, `instrument_aliases`, `instrument_spec_versions`, `data_providers`, `provider_connections`, `provider_capabilities`.

### Market data

`datasets`, `market_bars`, `market_ticks` (partitioned by time/provider where justified), `market_quotes`, `market_depth_snapshots`, `market_depth_levels`, `data_ingestion_runs`, `data_quality_events`, `source_watermarks`.

### Analysis

`indicator_definitions`, `analysis_runs`, `market_structure_events`, `ict_events`, `volume_profile_snapshots`, `tpo_profile_snapshots`, `order_flow_events`, `market_regime_snapshots`.

### Strategies & signals

`strategy_definitions`, `strategy_versions`, `strategy_runs`, `signals`, `signal_evidence`, `signal_state_events`.

### Risk & trading (future gated migrations)

`risk_profiles`, `risk_limits`, `risk_checks`, `trading_accounts`, `account_snapshots`, `orders`, `order_events`, `execution_attempts`, `deals`, `positions`, `position_events`, `idempotency_keys`, `trade_journal_entries`.

### Backtesting & optimization

Keep `backtest_runs`, `backtest_trades`, `backtest_equity_points`, `live_backtest_sessions`, `live_backtest_trades`; add `backtest_jobs`, `walk_forward_runs`, `optimization_runs`, `optimization_trials`, `report_artifacts` when their features are implemented.

### News, macro & AI

`news_sources`, `news_articles` (store only fields/retention permitted by license), `economic_events`, `economic_event_revisions`, `news_analyses`, `macro_observations`, `ai_research_sessions`, `ai_analysis_records`.

### Data design rules

- all stored timestamps are timezone-aware UTC;
- prices/financial values use `NUMERIC`/Decimal with explicit scale;
- no missing volume becomes zero;
- raw provider payload retention follows contract and privacy/licensing terms;
- large tick/depth history is partitioned and retention-limited;
- every derived row references source data hash/watermark, algorithm version and classification;
- schema changes use additive migrations first; destructive migrations require a backup/rollback plan.

---

## 13. Initial API Contract

Keep current `/api/v1` paths compatible while splitting routers and expanding contracts. Proposed future surface:

| Group | Core endpoints |
|---|---|
| Operations/Auth | `GET /health`, `GET /ready`, `GET /status`, `/auth/*` |
| Instruments | `GET /instruments`, `GET /instruments/{id}/spec` |
| Market | `GET /market/quote`, `GET /market/bars`, `GET /market/ticks`, `GET /market/depth`, `GET /market/status` |
| Stream | `WS /stream/v1`, existing `GET /mt5/quotes/stream` during transition |
| Analysis | `GET /analysis/regime`, `/structure`, `/ict`, `/volume-profile`, `/market-profile`, `/order-flow`, `/footprint`, `/liquidity` |
| Strategies | `GET/POST /strategies`, `POST /strategies/validate`, version endpoints |
| Signals | `GET /signals`, `GET /signals/{id}`, `POST /signals/evaluate` |
| Risk | `POST /risk/pre-trade-check`, `GET/PUT /risk/profiles` |
| Backtests | `POST /backtests` (202 job), `GET /backtests/{id}`, report/trade/equity endpoints |
| Paper | `/paper/accounts`, `/paper/orders`, `/paper/positions`, `/paper/history` |
| Trading (future gated) | `/trading/accounts`, `/trading/orders/preview`, `POST /trading/orders`, cancel/modify/close routes |
| News | `/news`, `/news/sentiment`, `/news/calendar`, `/news/impact` |
| AI | `/ai/briefings`, `/ai/analyses`, `/ai/analyses/{id}` |

All write endpoints require authentication, role authorization, Pydantic validation, request IDs, rate limits where appropriate and audit events. Trading commands additionally require account-level execution mode, risk result and idempotency key.

---

## 14. Security, Reliability & Observability

### Already present

- session-cookie authentication and password hashing
- CSRF and origin checks
- roles `owner`, `analyst`, `viewer`
- login rate limiting
- audit events with append-only protections in the current migration implementation
- request IDs and safe validation error responses
- local-only Docker port binds

These are a foundation, not a completed security audit. Database superuser access can still bypass ordinary append-only protections; no claim of tamper-proof audit should be made.

### Required hardening

- secret rotation and encryption at rest for provider credentials
- explicit session invalidation and account lock policies
- dependency and container vulnerability scanning
- Content Security Policy and browser security review
- WebSocket authentication/authorization and origin checks
- per-account permission and execution mode controls
- redaction of credentials/tokens in logs and exceptions
- audit coverage for all sensitive writes
- backup/restore drills and retention policy
- readiness checks for schema head, database, provider and event pipeline
- Prometheus metrics: quote age, ingestion lag, rejected data, websocket lag, job duration, execution latency, provider errors
- OpenTelemetry traces linking request → risk → broker command → reconciliation

---

## 15. External Repository & Provider Review

Review performed against public project documentation/repository metadata on 2026-11-05. This is a technical shortlist, not legal advice or proof of production suitability.

| Candidate | Current finding | Decision |
|---|---|---|
| TradingView Lightweight Charts | Apache-2.0; TradingView attribution notice/link required | Keep as current chart core; preserve attribution |
| OpenAlgo Charts | Repository reports Apache-2.0; current docs expose drawings, indicators, alerts and replay; v2.6.9 documentation | POC only; compare with current chart adapter before migration |
| TapeDelta `kline-orderbook-chart` | Proprietary commercial license; valid key required for production | Do not embed without paid license and technical/legal review |
| `py-market-profile` | BSD license; expects timestamp/OHLCV DataFrame | Algorithm reference/prototype only; verify value-area methodology and tests against independent fixtures |
| `srl-python-indicators` | Apache-2.0; includes tick order-flow and TPO/volume-profile examples; repository metadata shows a small commit history | Research reference only; audit each formula and tick assumptions before reuse |
| `pandas-ta-classic` | MIT license; broad indicator set | Optional research/reference library; internal API remains authoritative and test-verified |
| `mamonet/orderbook-heatmap` | Example consumes Binance BTC/USDT L2 + aggregate-trade WebSockets | UI/algorithm reference only; not an XAUUSD provider or plug-and-play feed |
| Bookmap Python API | Bookmap add-on API that runs inside Bookmap | Use only if Bookmap runtime/product is part of the deployment; not a generic independent feed interface |
| VectorBT community | Apache-2.0 with Commons Clause/fair-code restriction | Do not embed as core commercial product without license exception; consider only for internal research after legal review |
| `backtesting.py` | AGPL-3.0 | Avoid embedding in proprietary backend without legal review; keep existing deterministic engine authoritative |

### Provider/legal notes

- MQL5 Python integration documents `symbol_info_tick`, `copy_rates_*`, `market_book_add/get`, account/order functions and `order_send`; availability depends on a running terminal and broker support. Its depth is broker/terminal-specific, not consolidated global XAUUSD depth.
- CME data distribution/download through APIs or subscriber feeds can require separate subscriber-feed licenses and fees. Obtain written rights before exposing CME history/feed to users or APIs.
- FRED requires a registered API key and its terms require attribution and attention to third-party series rights. It is a macro time-series source, not a complete real-time newswire/calendar.
- NewsAPI’s Developer plan is development/testing only; production/commercial usage requires an appropriate subscription. Third-party article content rights remain relevant.
- Trading Economics advertises a calendar API with actual/previous/forecast and historical data; pricing, retention, display and redistribution terms must be assessed before selection.

---

## 16. Phased Roadmap — Task-Level Plan

Phase 0 and Phase 1 are the immediate approval scope. Later phases remain gated by their own acceptance criteria.

### Phase 0 — Product Architecture & Repository Recovery

| Task | Work | Acceptance criteria |
|---|---|---|
| P0.1 Baseline capture | Identify exact archive/version, hash files, inventory package versions and migrations; create Git baseline once repository ownership/remote is confirmed | Reproducible baseline; no `.env`, DB or user secrets in source |
| P0.2 Scope map | Map all 38 master-spec sections to implemented/partial/not-started/data-gated | Each feature has status, owner, dependencies and evidence |
| P0.3 Domain map | Define aggregates, bounded contexts, interfaces and ownership | No UI or API module owns financial truth |
| P0.4 Provider matrix | Compare spot/futures/news/calendar/L2/options sources and licenses | Every source has permission, fields, latency, retention, cost and fallback notes |
| P0.5 Data contract | Standard event, quote, tick, bar, depth, instrument and provenance schemas | UTC, Decimal, source class and quality are mandatory where applicable |
| P0.6 Security threat model | Auth/session, provider secrets, browser, API, MT5 host and future execution | Threats, mitigations and acceptance tests documented |
| P0.7 System architecture | C4 context/container, data flow, order flow, DB schema and API map | ADRs and architecture docs reviewed |
| P0.8 Test strategy | Unit/integration/financial/reference/E2E/security/performance matrix | Required checks and release gates are automatable |

**Phase 0 deliverables:** `PRD.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `DATA_PIPELINE.md`, `QUANT_ENGINE_DESIGN.md`, `STRATEGY_SPECIFICATION.md`, `BACKTEST_ARCHITECTURE.md`, `MT5_INTEGRATION.md`, `CHARTING_ENGINE.md`, `SECURITY_SPECIFICATION.md`, `TESTING_STRATEGY.md`, `IMPLEMENTATION_ROADMAP.md`, plus ADR updates.

### Phase 1 — Infrastructure & Foundation

| Task | Work | Acceptance criteria |
|---|---|---|
| P1.1 Frontend reproducibility | `npm ci`, lock integrity, typecheck, lint, production build | All commands pass on a clean Node 22 environment; no generated lock drift |
| P1.2 API package quality | Pin/resolve Python dependencies; Ruff; mypy/pyright only if adopted; compileall | CI passes and Python 3.13 target is explicit |
| P1.3 API modularization | Split monolithic `api.py` by router/use case without changing public paths | OpenAPI diff is intentional; all existing API tests pass |
| P1.4 Contract pipeline | Generate OpenAPI and TS types in CI; fail on drift | `export_contracts.py --check` and TS contract compile pass |
| P1.5 PostgreSQL target | Start Compose Postgres, run migrations, CRUD/auth/data/backtest integration tests | `TEST_POSTGRES_URL` suite passes; SQLite remains unit-only |
| P1.6 CI restore | Add `.github/workflows/quality.yml` (currently absent) | PR checks: Python tests, Ruff, contracts, `npm ci`, typecheck, lint, build |
| P1.7 Runtime readiness | Health/ready checks, DB migration head, config validation, structured logs | Unready DB/schema fails startup/readiness safely |
| P1.8 Operations | backup/restore scripts, migration runbook, env validation | Restore drill against disposable Postgres succeeds |
| P1.9 Auth hardening baseline | test cookies, CSRF, role matrix, origin, rate limit, audit writes | browser/API security test matrix passes |
| P1.10 Architecture docs & phase gate | update README, status matrix, CHANGELOG and technical debt | Phase report has test evidence and no hidden blockers |

**Phase 1 acceptance:** clean install; Web typecheck/lint/build; API+MT5 test suites; PostgreSQL migration and integration tests; Compose health; auth/RBAC smoke test; generated API contracts match; no secrets or generated DB shipped.

### Later phases (sequence and gates)

| Phase | Primary objective | Must be true before acceptance |
|---|---|---|
| 2 | Data acquisition & provider quality | real broker feed validated, source metadata, ingestion recovery and UTC/quality tests |
| 3 | Chart engine hardening | drawing persistence, multi-timeframe, live quote, chart E2E and performance |
| 4 | Technical analysis | indicators/structure rules with numerical fixtures and no look-ahead |
| 5 | ICT engine | each concept formally defined, invalidation and historical tests |
| 6 | Market/Volume Profile | TPO vs traded volume separated; real vs estimated explicit |
| 7 | Order Flow/Footprint | tick/trade aggressor data source verified and correct classifications |
| 8 | Liquidity/Depth | broker/venue-specific L2 feed, snapshot/delta recovery and retention |
| 9 | Fundamental/News | licensed provider, event revisions, source citations and timezone tests |
| 10 | Regime detection | causal features, out-of-sample evaluation and calibration report |
| 11 | Strategy framework | formal DSL, MTF scheduler, versioning and deterministic run fixtures |
| 12 | Signal engine | lifecycle, evidence, expiry, calibration and conflict explanation |
| 13 | Risk engine | Decimal financial tests, contract metadata, pre-trade hard blocks |
| 14 | Backtest engine | event-driven fills, costs, gap/session/SLTP/partial fill semantics |
| 15 | Statistical validation | OOS, walk-forward, Monte Carlo, leakage and stability tests |
| 16 | Paper Trading | virtual account/orders/fills and live-feed disconnect behavior |
| 17 | MT5 account integration | read-only account/position/order sync verified on user broker |
| 18 | AI Analyst | grounded retrieval, cited data records, no fabricated market values |
| 19 | Production hardening | threat review, load, backup/restore, observability and recovery drills |
| 20 | Controlled Live Trading | separate execution ADR, opt-in, broker agent, risk gate, idempotency, reconciliation, kill switch and supervised acceptance |

---

## 17. Risk Register

| Risk | Severity | Mitigation / gate |
|---|---|---|
| Wrong or stale broker quote | Critical | freshness checks, clock-skew detection, disconnect state, block new orders |
| Incorrect contract specification / P&L | Critical | versioned broker specs, Decimal, broker-side order calc/check, reference fixtures |
| Duplicate live order after timeout | Critical | idempotency store, query-before-retry, reconciliation state machine |
| UI claims synthetic/demo data is live | Critical | explicit source-class and DEMO watermark, server-side provenance |
| Spot/futures data mixed | High | instrument identity, venue, provider and contract separation |
| Estimated volume represented as traded volume | High | immutable volume source enum and visible labels |
| L2/footprint missing or venue-specific | High | capability gates and disabled empty states |
| News/calendar copyright or redistribution | High | provider contract and retention/display review before ingestion |
| Backtest look-ahead / unrealistic fills | Critical | event-time engine, causal data access, tick-level tests, conservative ambiguous fills |
| Overfit optimization | High | OOS, walk-forward, parameter stability and trial accounting |
| AI fabricates evidence | High | AI reads saved immutable records only; citations/evidence IDs; schema validation |
| Dependency license conflict | High | SBOM/license scan and manual review before adoption |
| PostgreSQL/Compose untested | High | PostgreSQL CI service and restore drill |
| No Git history in ZIP | Medium | confirm upstream/remote or create new baseline; never invent history |
| Monolithic API/UI maintenance | Medium | incremental module extraction with contract regression tests |

---

## 18. Coding Standards & Definition of Done

- TypeScript strict mode; no silent `any`; component props and API types generated from contracts.
- Python type hints, small domain services and explicit dependency injection.
- Domain functions are pure where possible and have deterministic fixtures.
- Avoid business logic inside React components or FastAPI route functions.
- Use Decimal for financial values; chart conversion to JS number happens only at the rendering boundary.
- No strategy can bypass Risk Engine.
- Every external call has timeout, retry policy, circuit-breaker behavior where appropriate, safe error mapping and provider health state.
- Every data-dependent feature advertises required capabilities and classification.
- Every persistent write that changes a strategy, signal, account or order has actor, timestamp, request ID and audit record.
- Every phase has unit/integration/E2E tests appropriate to its acceptance; tests are reported as pass/skip/not-run without conflation.
- A UI mock, fixture, disabled button or API route alone is not feature completion.

---

## 19. Phase 0/1 Authorization and Acceptance Checkpoint

**Authorization:** The user approved implementation of **Phase 0 + Phase 1 only** on 2026-11-05. The implementation report is [`../phase-reports/PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md`](../phase-reports/PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md), and the live acceptance matrix is [`../phase-status.md`](../phase-status.md).

**Implementation status:** Phase 0 architecture/repository recovery deliverables and the substantial Phase 1 foundation work have been applied to the supplied source archive. Both phases remain `PARTIAL`, not accepted, until the blocked verification gates pass. In particular, npm registry access prevented clean Frontend install/typecheck/lint/build; Ruff could not be installed; Docker/PostgreSQL and hosted GitHub Actions were not run in the supplied environment. The source archive does not contain `.git`, so original history and upstream metadata cannot be reconstructed or committed from this copy.

No new Quant strategy family, order-flow algorithm, news provider, AI provider or live execution endpoint was implemented in Phase 0/1. Those belong to their own later phases after the foundation is accepted. **Phase 2 and all later implementation remain outside this authorization and require their own gate.**

---

## 20. External References Reviewed

- TradingView Lightweight Charts: https://github.com/tradingview/lightweight-charts (Apache-2.0; required attribution).
- Lightweight Charts documentation: https://tradingview.github.io/lightweight-charts/docs
- OpenAlgo Charts: https://github.com/marketcalls/openalgo-charts (Apache-2.0; candidate for POC).
- TapeDelta Kline Orderbook Chart: https://github.com/tapedelta/kline-orderbook-chart (proprietary commercial license).
- py-market-profile: https://github.com/bfolkens/py-market-profile (BSD).
- srl-python-indicators: https://github.com/srlcarlg/srl-python-indicators (Apache-2.0).
- pandas-ta-classic: https://github.com/xgboosted/pandas-ta-classic (MIT).
- VectorBT community license: https://github.com/polakowo/vectorbt (Apache-2.0 + Commons Clause / fair-code).
- backtesting.py: https://github.com/kernc/backtesting.py (AGPL-3.0).
- Bookmap Python API: https://github.com/BookmapAPI/python-api
- MQL5 Python integration: https://www.mql5.com/en/docs/python_metatrader5
- MQL5 `order_send`: https://www.mql5.com/en/docs/python_metatrader5/mt5ordersend_py
- MQL5 `market_book_get`: https://www.mql5.com/en/docs/python_metatrader5/mt5marketbookget_py
- CME market-data licensing: https://www.cmegroup.com/market-data/distributor/files/cme-group-data-licensing-policy-guidelines-historical-information-distribution.pdf
- FRED API documentation: https://fred.stlouisfed.org/docs/api/fred/
- FRED API terms: https://fred.stlouisfed.org/docs/api/terms_of_use.html
- NewsAPI terms: https://newsapi.org/terms and pricing/use limits: https://newsapi.org/pricing
- Trading Economics Calendar API: https://tradingeconomics.com/calendar/api

