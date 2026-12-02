# System Architecture — QuantumTrade

**وضعیت سند:** Target architecture approved; implementation is incremental  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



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
