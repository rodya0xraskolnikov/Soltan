# Security & Reliability Specification

**وضعیت سند:** Baseline controls exist; deployment security and live execution hardening are incomplete  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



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
