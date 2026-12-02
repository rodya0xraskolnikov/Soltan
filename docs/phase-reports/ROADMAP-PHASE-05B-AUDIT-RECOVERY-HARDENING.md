# Iteration 05B — Audit Trail, Schema Readiness and Recovery Guardrails

**Date:** 2026-10-18  
**Status:** PARTIAL — implementation and SQLite verification pass; PostgreSQL/Compose operations remain unverified.

## Goal

Address the most important operational gaps left after the authentication/RBAC baseline without jumping to MT5 or AI while Foundation gates remain open. Add auditable security/domain events, make schema readiness meaningful, and provide conservative PostgreSQL backup/restore tooling.

## Implemented

- Added `AuditEvent` and migration `0003_append_only_audit_events`.
- Added database-level audit immutability triggers: SQLite rejects UPDATE/DELETE; PostgreSQL rejects UPDATE/DELETE/TRUNCATE. Actor identity is snapshotted rather than tied through a foreign key to mutable user rows.
- Added a narrow event-type allowlist and a detail-key allowlist. Request payloads, raw CSV rows, password fields, session secrets and CSRF tokens are not passed to the audit event detail object.
- Audit events are staged in the same SQLAlchemy transaction as key operations: login success/failure/rate limiting, logout, rejected Origin/CSRF/role actions, CLI user creation/password rotation, dataset import/demo load, strategy validation and completed backtests.
- Added read-only CLI command `audit-tail --limit N` with bounds of 1–500. No public audit API endpoint was added.
- `/api/v1/ready` now checks database connectivity and compares the current Alembic revision with the single revision head shipped in this application build when schema auto-creation is not being used for isolated tests. Missing or mismatched schema yields HTTP 503 with a safe error code.
- Added `scripts/db/backup_postgres.sh`: custom-format `pg_dump`, archive readability check, temporary-file handling and SHA-256 sidecar.
- Added `scripts/db/restore_postgres.sh`: explicit `CONFIRM_RESTORE=YES`, archive/checksum validation, restricted target database name, and empty-target checks for user relations, routines/types and extra schemas. It does not drop or clean objects from a non-empty target.
- Added SQLite migration/immutability tests and PostgreSQL CI tests for UPDATE/DELETE/TRUNCATE enforcement.
- Added syntax validation for maintenance scripts in CI, updated operations/security docs, `.gitignore`, README and phase status.

## Important design limits

- Append-only triggers protect against application mistakes and ordinary SQL mutations, not a database superuser who disables triggers or changes storage.
- Backup/restore scripts have not been run against the user's live Docker Compose instance. Static safety checks are not a completed recovery drill.
- Audit retention, rotation, external tamper-evident shipping and a UI for audit review still need policy and implementation.
- `/ready` checks one Alembic head; the project intentionally expects a single-head migration history.

## Files changed

- `services/api/app/audit.py`
- `services/api/app/models.py`
- `services/api/app/auth.py`
- `services/api/app/api.py`
- `services/api/app/main.py`
- `services/api/app/cli.py`
- `services/api/migrations/versions/0003_append_only_audit_events.py`
- `services/api/alembic.ini`
- `services/api/tests/test_audit.py`
- `services/api/tests/test_api.py`
- `services/api/tests/test_auth.py`
- `services/api/tests/test_cli.py`
- `services/api/tests/test_postgres_integration.py`
- `scripts/db/backup_postgres.sh`
- `scripts/db/restore_postgres.sh`
- `.github/workflows/quality.yml`
- `.gitignore`, `README.md`, `docs/security.md`, `docs/operations.md`, `docs/phase-status.md`

## Tests executed

- `PYTHONPATH=services/api pytest -q services/api/tests` — **PASS: 46 passed, 2 skipped**. Both skips are PostgreSQL integration tests requiring `TEST_POSTGRES_URL`.
- `PYTHONPATH=services/api python scripts/export_contracts.py --check` — **PASS**.
- `python scripts/quality/check_typography.py` — **PASS**.
- `python -m compileall -q services/api scripts/export_contracts.py scripts/quality/check_typography.py` — **PASS**.
- `bash -n scripts/dev/check_docker_registry.sh scripts/db/backup_postgres.sh scripts/db/restore_postgres.sh` — **PASS**.
- Alembic SQLite `upgrade head → downgrade base → upgrade head` through `0003_append_only_audit_events` — **PASS**.
- Restore guard without explicit confirmation — **PASS by expected refusal** (exit code 2 before accessing Docker).
- Ruff — **NOT RUN** (`ruff` executable is not installed in this environment).
- PostgreSQL trigger tests — **NOT RUN locally** (skipped without `TEST_POSTGRES_URL`); tests are configured for the PostgreSQL CI service.
- Actual Docker Compose backup/restore drill — **NOT RUN**; no Docker binary is available in this execution environment and the user's earlier Docker Hub TLS timeout remains an external blocker.
- Frontend `npm ci`, typecheck, lint and production build — **NOT RUN** because the npm lockfile/registry gate remains open.

## Acceptance

- [x] Key auth/security/domain operations generate sanitized audit events.
- [x] Unsafe audit detail keys are discarded; test verifies a failed-login password is not recorded.
- [x] SQLite migration triggers prevent UPDATE/DELETE of audit records.
- [x] Readiness rejects a missing migration schema and accepts the migrated head.
- [x] Backup/restore scripts have explicit guardrails, archive/checksum checks and pass Bash syntax checks.
- [ ] PostgreSQL migration and all three immutability triggers run successfully in CI/target environment.
- [ ] Successful Compose backup and restore into a dedicated empty database is observed and documented.
- [ ] Ruff/dependency/security scans and frontend quality gates pass.
- [ ] Browser end-to-end auth/CSRF and release/staging checks pass.

## Next phase

Do not start the MT5 Agent until the Foundation gates have been closed on the user's Windows host: generate/commit the real npm lockfile, pass frontend typecheck/lint/build, resolve Docker Hub access, run Compose and confirm the current Alembic head and PostgreSQL integration. Then complete any remaining data-quality gaps and implement the read-only MT5 Agent with a real terminal test or explicit `NOT_CONFIGURED` status.

## Historical status update (2026-10-22)

This report predates the subsequent Roadmap Phase 07 work. The Windows-hosted read-only MT5 Agent, snapshot API and latest-snapshot UI have since been implemented partially; see `ROADMAP-PHASE-07-MT5-READONLY-AGENT.md` and `docs/phase-status.md` for the current status. The Windows terminal/broker, PostgreSQL/Compose target and Frontend release gates remain unverified.
