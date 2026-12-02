# Current Repository Audit — Phase 0/1 Recovery

**Audit date:** 2026-11-05  
**Source artifact:** `quantumtrade-live-trading-build-fix.zip`  
**Source SHA-256:** `d3efe96c4471b8ea4ff8025e21e7fe4aeaf4e437aff244720006d117e906afca`  
**Status:** `PARTIAL` — architecture and code recovery are complete for this archive; environment-dependent foundation gates remain open.

## 1. Scope and evidence rules

The audit inspected the exact source archive above, its Next.js, FastAPI, MT5 Agent, Alembic, OpenAPI, documentation and quality-test trees. The archive contains no `.git` directory. Therefore this audit cannot recover upstream remotes, branch history, previous commits, unarchived local modifications or the user's original working-tree baseline. No Git history has been invented.

A source file or UI element is not treated as evidence that an external integration or production capability is operational. Results are recorded as `PASS`, `SKIPPED`, `BLOCKED` or `NOT RUN`; these states are not interchangeable.

## 2. Verified repository baseline

| Area | Verified state |
|---|---|
| Frontend | Next.js 16.4.2, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.3, Lightweight Charts 5.2.1 |
| Frontend dependency lock | `apps/web/package-lock.json` exists, is non-empty, and matches package name/version/dependency roots. `npm ci` was attempted but package downloads failed with `EAI_AGAIN`; a partial `node_modules` folder is not considered a successful install. |
| Runtime pinning | `.nvmrc` pins Node 22; frontend engines require Node 22 and npm 10; `.python-version` pins Python 3.13. |
| Backend | FastAPI, Pydantic, SQLAlchemy and Alembic; current source targets Python 3.13. |
| API structure | 33 HTTP routes are split across 5 domain routers: operations, market data, strategies, backtests and forward testing. `api.py` is a small composition facade; serialization/persistence helpers are isolated in `api_support.py`. |
| Database | Eight Alembic revisions (`0001`–`0008`); SQLite migration round-trip passed. PostgreSQL-specific integration tests require `TEST_POSTGRES_URL`. |
| MT5 | Windows-hosted read-only agent; no live order submission path. Real terminal/broker validation was not performed in this environment. |
| Contracts | Versioned OpenAPI and JSON Schema snapshots; `export_contracts.py --check` passes after route extraction. |
| CI | A GitHub Actions workflow now defines Python/PostgreSQL, frontend, and Docker Compose smoke jobs. YAML parsing passed locally; GitHub-hosted execution has not yet run. |
| Git | Git CLI exists, but source archive has no `.git` and no remote identity/history. Upstream history is unrecoverable from the artifact alone. |

The 85-byte root `package-lock.json` named `Soltan` was an orphan: there is no root `package.json` or root Node workspace. It was removed. The valid application lockfile remains at `apps/web/package-lock.json`.

## 3. API modularization

The previous `services/api/app/api.py` had approximately 1,794 lines and mixed unrelated route groups. It has been reduced to a 23-line router-composition facade. The 33 routes are now owned by:

- `routes/operations.py` — 3 routes
- `routes/market_data.py` — 13 routes
- `routes/strategies.py` — 5 routes
- `routes/backtests.py` — 5 routes
- `routes/forward.py` — 7 routes

Shared serialization, persistence, and forward-session helpers live in `api_support.py`. Public URL paths, API version prefix, authentication dependencies, request schemas and response schemas were preserved. API tests and the generated contract snapshot check passed after the extraction.

## 4. Tests executed in this recovery

| Command / check | Result | Notes |
|---|---|---|
| `PYTHONPATH=services/api python -m pytest -q services/api/tests` | **94 passed, 2 skipped** | Both skips are PostgreSQL integration tests without `TEST_POSTGRES_URL`. |
| `PYTHONPATH=services/mt5-agent python -m pytest -q services/mt5-agent/tests` | **21 passed** | Uses fake gateways; not a real Windows terminal/broker test. |
| `python -m pytest -q scripts/quality` | **29 passed, 5 subtests passed** | Includes phase scope, design, dashboard, Live Trading, lockfile manifest and API router boundary checks. |
| `PYTHONPATH=services/api python scripts/export_contracts.py --check` | **PASS** | OpenAPI/JSON Schema snapshots remain current after router extraction. |
| `python -m compileall -q ...` | **PASS** | API, Agent, tests and scripts compiled. |
| SQLite Alembic `upgrade head → downgrade 0003 → upgrade head` | **PASS** | Fresh temporary SQLite database; this is not a PostgreSQL test. |
| Frontend manifest checker | **PASS** | package/lock metadata and Node/Python version declarations are aligned. |
| Phase scope / compose env / typography / dashboard / Live Trading checkers | **PASS** | See the Phase 0/1 report for exact commands. |
| GitHub Actions YAML parse | **PASS** | 3 jobs parsed: Python/PostgreSQL, frontend, Compose smoke. This does not prove the hosted workflow succeeds. |
| `npm ci --no-audit --no-fund` | **BLOCKED** | `EAI_AGAIN registry.npmjs.org`; a partial `node_modules` folder was removed before packaging. |
| Frontend TypeScript / ESLint / Next build | **NOT RUN** | Dependencies could not be installed. |
| Ruff | **BLOCKED** | Ruff was not installed; pip index access failed due DNS resolution. |
| PostgreSQL integration | **SKIPPED / NOT VERIFIED** | No Docker CLI, local PostgreSQL server or `TEST_POSTGRES_URL` in this environment. |
| Docker Compose smoke | **NOT RUN** | Docker CLI is unavailable locally; workflow is configured for GitHub Actions. |
| Real MT5 terminal/broker validation | **NOT RUN** | No terminal/broker session was available. |

## 5. Current blockers

1. Run the new GitHub Actions workflow and resolve any real failures it reports.
2. Restore npm registry connectivity and run `npm ci`, `npm run typecheck`, `npm run lint`, and `npm run build` on Node 22.
3. Run the PostgreSQL service job and Compose smoke job in a Docker-capable environment.
4. Install Ruff from a reachable package index and execute the configured Python lint scope; do not mark Ruff as passed based on `compileall`.
5. Confirm whether the original local repository/remote exists elsewhere. If it does, reconcile this recovered archive against that source before merging; do not overwrite unarchived local changes.
6. Perform real MT5 terminal/broker validation only in a controlled read-only session.

## 6. Safety boundary retained

Live order submission remains disabled. No `order_send`, broker order/position ledger, or live execution route was added. Paper simulation, closed-bar forward testing, snapshot availability and a real quote are separate states. Data-dependent Order Flow, Footprint, Depth/Heatmap, News ingestion and Options/GEX remain disabled until permitted, verified providers and module-specific tests exist.

## 7. Decision

Phase 0 architecture recovery and documentation are delivered for the supplied source archive. Phase 1 implementation has substantial completed work—version alignment, domain route separation, CI definition, database migration test and automated quality contracts—but **the Foundation gate remains PARTIAL** until npm, Ruff, PostgreSQL, Compose and hosted CI results are available.
