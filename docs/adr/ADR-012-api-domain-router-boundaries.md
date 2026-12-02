# ADR-012 — Domain-Bounded FastAPI Routers

- **Status:** Accepted
- **Date:** 2026-11-05
- **Scope:** Phase 1 Foundation

## Context

`services/api/app/api.py` had grown to approximately 1,794 lines and combined operations, market data, strategy, backtest and closed-bar forward-test routes. This made domain ownership, route-level tests and later service extraction harder to reason about.

## Decision

Keep the FastAPI application as a modular monolith. Compose independent `APIRouter` modules under the existing `/api/v1` router:

- `routes/operations.py`
- `routes/market_data.py`
- `routes/strategies.py`
- `routes/backtests.py`
- `routes/forward.py`

Keep cross-domain serialization, dataset persistence and forward-session helpers in `api_support.py`. Keep `api.py` as the small compatibility/composition facade exported to `main.py`. The public health/readiness router remains separate from authenticated API routes.

## Compatibility requirements

- Do not change public path strings, HTTP methods, request/response schemas, tags, authentication dependencies or role requirements during extraction.
- Keep `app.api.public_router`, `app.api.router`, `_latest_mt5_snapshot` and `_live_quote_response` import-compatible for current callers/tests.
- Require the OpenAPI snapshot check and full API test suite after any route move.

## Consequences

- New domain routes must be added to the corresponding router module, not back to `api.py`.
- Shared helper modules must not import route modules, preventing circular dependencies.
- Domain services remain independent of FastAPI; future extraction to workers/services happens behind application boundaries, not by splitting deployment prematurely.
- This decision does not introduce live execution or new business capabilities.
