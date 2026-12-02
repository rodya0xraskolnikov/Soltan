# Quantitative Engine Design

**وضعیت سند:** Deterministic core exists for a bounded StrategySpec subset; broader quant engines are future work  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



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
