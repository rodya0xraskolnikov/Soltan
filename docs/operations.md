# Operations Runbook

## Startup

- Local: activate the Python virtual environment, run Alembic migrations, start API and web.
- Docker target: `docker compose up --build -d`; the API container runs `alembic upgrade head` before Uvicorn. This startup path still needs to be verified on the target Windows/Docker Desktop host.
- `GET /api/v1/health` is liveness; `GET /api/v1/ready` checks database reachability and, when schema is managed by Alembic, confirms the current revision matches the single migration head shipped with this app build.
- Create the first owner through the interactive CLI only after migrations succeed: `docker compose exec api python -m app.cli create-user --username owner --role owner`.

## Database migrations

- Alembic is the single schema-migration authority. `AUTO_CREATE_SCHEMA` defaults to `false` and may be enabled only for isolated tests.
- Audit immutability is added by migration `0003_append_only_audit_events`; do not rely on `Base.metadata.create_all()` to install database triggers in an operational environment.
- Migration downgrade is destructive to data introduced by the downgraded revision. Prefer forward repair migrations for deployed databases; test downgrade only on disposable environments.

## PostgreSQL backup

Run from any Git Bash directory in the repository:

```bash
bash scripts/db/backup_postgres.sh
```

An optional output directory may be supplied. By default the script writes to `.local/backups/`, creates a PostgreSQL custom-format archive with `pg_dump`, validates the archive with `pg_restore --list`, calculates SHA-256, uses a temporary file and renames only after validation. `.local/` is git-ignored. Copy completed backups to a separate encrypted/controlled location; a backup on the same disk/host is not disaster recovery.

## PostgreSQL restore — destructive operation

**Never restore into the active application database.** Create a dedicated, empty target database first and verify the backup file and its checksum. The restore script refuses to run unless explicitly confirmed and the target has no user relations/views/sequences, custom routines/types or extra schemas.

```bash
CONFIRM_RESTORE=YES bash scripts/db/restore_postgres.sh .local/backups/your-backup.dump quant_restore_test
```

On Git Bash, export the confirmation variable only for this single command. The target database `quant_restore_test` must already exist in the Compose PostgreSQL instance and must be empty. The script validates the archive, checks the optional `.sha256` sidecar, restores without changing object ownership or privileges, and reports the restored Alembic revision. Do not use this against production until a staging restore drill has been completed and documented.

Example to create a dedicated restore database in the Compose service (uses the configured DB superuser):

```bash
docker compose exec postgres sh -ec 'createdb -U "$POSTGRES_USER" quant_restore_test'
```

If the database already exists, do not drop it merely to bypass the safety check. Inspect it first and choose a new dedicated target if necessary. After verifying the restored schema/data, the test database can be removed by an administrator; audit-event immutability applies inside each database.

## Audit trail

Recent sanitized events are read-only through the local operator CLI:

```bash
docker compose exec api python -m app.cli audit-tail --limit 50
```

Supported audit events include login success/failure/rate limiting, logout, operator user creation/password rotation, dataset import/demo load, strategy validation and completed backtest. The audit table is append-only at the database-trigger level for normal application and SQL operations. The control does not protect against a database superuser disabling the triggers; database-admin access and backups remain sensitive.

## Failure triage

- API unavailable: inspect `docker compose ps` and logs, then check `/api/v1/health`.
- `/api/v1/ready` fails: verify `DATABASE_URL`, PostgreSQL health and `alembic_version`.
- Registry TLS timeout: use `bash scripts/dev/check_docker_registry.sh`; do not delete database volumes to fix a network failure.
- CSV import rejected: inspect encoding, timezone, OHLC invariants, source label and `is_closed`.
- No backtest bars: only bars with `is_closed=true` are used by the current engine.
- Frontend build fails: ensure a real `apps/web/package-lock.json` is committed, then run `npm ci` on a network-enabled environment before `npm run typecheck`, `npm run lint` and `npm run build`.
- Backup/restore fails: retain the original dump, inspect the first failing command/output, and do not retry against a non-empty database.

## Quality gates

- CI runs SQLite migration upgrade/downgrade/upgrade and Postgres migration smoke using a disposable service.
- Backend tests include audit sanitization and SQLite trigger enforcement; PostgreSQL integration includes trigger tests when `TEST_POSTGRES_URL` is set.
- CI requires `apps/web/package-lock.json`, uses `npm ci`, and then runs typecheck/lint/build. In the current source, the lockfile is not yet committed, so this gate remains open.
- Backup/restore scripts have syntax and static safety checks; a real Compose backup/restore drill on the target host is still required.

## Secrets and recovery

`.env`, database dumps, checksums and audit output may reveal operational details. Keep `.env` out of Git, use an independent protected backup location, restrict access and establish retention before multi-user or public deployment. SQLite `.local/dev.db` is ignored by Git and must not be treated as a substitute for a PostgreSQL recovery plan.

## Account operations

- Create user: `docker compose exec api python -m app.cli create-user --username analyst01 --role analyst`
- Rotate password and revoke active sessions: `docker compose exec api python -m app.cli set-password --username owner`
- View latest audit: `docker compose exec api python -m app.cli audit-tail --limit 50`

Passwords are prompted without echo and are never accepted as command-line arguments. Browser session/CSRF cookies are designed for same-site localhost deployment. Cross-site deployment, trusted reverse proxies, MFA, account deactivation UI, audit export/retention, external log shipping and production-grade recovery require separate review before public exposure.
