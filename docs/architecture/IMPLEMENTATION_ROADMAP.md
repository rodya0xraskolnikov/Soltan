# Implementation Roadmap & Phase Gates

**وضعیت سند:** Phase 0/1 approved; later phases remain gated by evidence and acceptance  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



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


## Phase 2 — Data Acquisition implementation status (2026-11-06)

The bounded MT5 historical Tick vertical slice is partially implemented: read-only capability declaration, `copy_ticks_from` gateway/connector, bounded CLI, authenticated batch ingest, deduplication, immutable database storage, chronological query, price-basis aggregation and quality flags. See [Phase 2 report](../phase-reports/PHASE-2-DATA-ACQUISITION-2026-11-06.md). Remaining acceptance gates are real broker terminal verification, incremental watermarks/recovery, continuous tick transport, licensed external feeds and PostgreSQL CI.
