> **Historical report (2026-10-18).** This report describes an earlier foundation-hardening checkpoint. Current lockfile, CI, API-router and verification status is recorded in [`docs/phase-status.md`](../phase-status.md) and [`PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md`](PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md).

# Roadmap Phase 04 — Foundation Hardening

**Date:** 2026-10-18  
**Status:** PARTIAL — Foundation gate remains open

## Goal

Strengthen the reproducible application foundation without adding domain features before build, migration, and runtime gates are verifiable.

## Implemented

- `AUTO_CREATE_SCHEMA` now defaults to `false`; Alembic is the default schema-management authority.
- Application settings reject `AUTO_CREATE_SCHEMA=true` outside `APP_ENV=test` and reject wildcard CORS origins.
- `create_app` has an additional production guard against accidental `Base.metadata.create_all` startup.
- Added unit tests covering safe settings defaults, wildcard CORS rejection, schema-creation restrictions, and the guarantee that normal app startup does not create tables outside Alembic.
- CI now starts a temporary PostgreSQL 18 service and runs Alembic `upgrade → downgrade → upgrade` against both SQLite and PostgreSQL.
- Added a PostgreSQL integration smoke test that verifies readiness, imports a clearly labelled synthetic fixture, reads its bars back, and attempts cleanup. The test is skipped unless `TEST_POSTGRES_URL` is explicitly provided.
- CI and the web Dockerfile now require `apps/web/package-lock.json` and use `npm ci` instead of relying on non-deterministic dependency resolution. The image intentionally fails with an actionable message while the lockfile is missing.
- Added `scripts/dev/check_docker_registry.sh` for Git Bash diagnostics of the Docker Hub auth-token and registry endpoints. It does not mutate Docker resources or delete volumes.
- Updated README and operations notes to document the migration authority, local-only deployment limitation, lockfile gate, PostgreSQL CI, and Docker Hub diagnostics.

## Files Changed

- `services/api/app/config.py`
- `services/api/app/main.py`
- `services/api/tests/test_config.py`
- `services/api/tests/test_postgres_integration.py`
- `.env.example`
- `.github/workflows/quality.yml`
- `apps/web/Dockerfile`
- `scripts/dev/check_docker_registry.sh`
- `README.md`
- `docs/operations.md`
- `docs/phase-reports/ROADMAP-PHASE-04-FOUNDATION-HARDENING.md`

## Tests Executed

- `PYTHONPATH=services/api python -m pytest -q services/api/tests` — **PASS: 23 passed, 1 skipped** expected because this runtime has no `TEST_POSTGRES_URL`.
- `python scripts/quality/check_typography.py` — **PASS**.
- `PYTHONPATH=services/api python scripts/export_contracts.py --check` — **PASS**.
- Alembic SQLite cycle `upgrade head → downgrade base → upgrade head` — **PASS**.
- `python -m compileall -q services/api/app services/api/tests scripts` — **PASS**.
- `bash -n scripts/dev/check_docker_registry.sh` — **PASS**.
- `.github/workflows/quality.yml` syntax parsed with PyYAML — **PASS**.
- Ruff — **NOT RUN**; Ruff is not installed in the execution environment.
- Frontend `npm ci`, typecheck, lint, and production build — **NOT RUN/BLOCKED**; no `package-lock.json` exists and npm registry access timed out in this environment.
- Docker Compose and PostgreSQL integration test — **NOT RUN** locally; the Docker CLI/server is unavailable in this environment. CI configuration is added but must run on GitHub Actions to establish an actual PostgreSQL result.

## Acceptance Criteria

- [x] Alembic remains the only default schema-migration authority.
- [x] Unsafe schema auto-creation defaults are rejected by configuration tests.
- [x] Wildcard CORS origins are rejected.
- [x] PostgreSQL migration/integration gates are configured in CI.
- [x] Docker Hub connectivity diagnostic is available for Git Bash.
- [ ] npm lockfile generated and committed from a network-enabled machine.
- [ ] Frontend `npm ci`, typecheck, lint, and production build pass.
- [ ] PostgreSQL CI job runs successfully.
- [ ] Full Docker Compose startup and UI/API/database smoke test pass on the user's Windows/Docker Desktop environment.
- [ ] Authentication and authorization are implemented before any non-local deployment.

## Known Limitations

- The repository still has no `apps/web/package-lock.json`. The web CI job now fails explicitly and early until the lockfile is generated and committed. This is intentional; a green build without locked dependencies would overstate reproducibility.
- No authentication/session/RBAC was implemented in this phase. API deployment remains local-only.
- The current execution environment has no Docker executable and could not reach npm successfully, so no claim is made that the compose stack or web production build works end-to-end.
- `scripts/dev/check_docker_registry.sh` diagnoses endpoint reachability; it cannot repair VPN, proxy, DNS, firewall, or Docker Hub availability problems automatically.

## Next Phase

1. On the developer's network-enabled Windows machine, run `npm install` in `apps/web`, commit the generated `package-lock.json`, and verify `npm ci`, typecheck, lint, and build.
2. Run the Compose stack and verify migration/readiness plus a dataset-import and backtest smoke flow against PostgreSQL.
3. Keep the Phase 04 gate open until CI/PostgreSQL and clean-install/build checks pass.
4. Then proceed to authentication/authorization and operational hardening; do not add live trading.
