# Security Model and Current Boundary

## Authentication and authorization in this revision

The API now uses server-side sessions with opaque, random session secrets in an `HttpOnly` cookie. Only a SHA-256 digest of the session secret is stored in PostgreSQL. Sessions expire after `AUTH_SESSION_TTL_HOURS` (default 12, allowed range 1-168) and can be revoked. The cookie is `SameSite=Lax`; it is `Secure` in `APP_ENV=production`.

The CSRF value is random, stored as a digest in the session row, and exposed as a non-`HttpOnly` cookie at `/` so the same-origin frontend can read it and send `X-CSRF-Token`. State-changing API requests require an exact allow-listed `Origin`, a matching cookie/header pair, and a token matching the current server-side session. Login also requires an allow-listed Origin. CORS uses explicit origins and credentials; wildcard origins are rejected.

Passwords are hashed using salted PBKDF2-HMAC-SHA256 (600,000 iterations) in a versioned encoded format and compared with constant-time comparison. Usernames are normalized to lowercase. The login endpoint applies a database-backed per-peer throttling window: eight failed attempts block that client for 15 minutes. The service deliberately does not trust `X-Forwarded-For`; if deployed behind a reverse proxy, trusted proxy handling must be explicitly configured at the ASGI/server layer and network access to the API must be limited to that proxy.

Roles:

- `owner`: can read and use mutation/compute endpoints.
- `analyst`: can read and use dataset import/demo, strategy validation and backtest creation.
- `viewer`: read-only access. The web interface disables the main write actions for this role, and the API separately enforces the role.

There is no public registration endpoint and no default account/password. Provision the first owner through the local operator CLI after running Alembic migrations:

```bash
PYTHONPATH=services/api alembic -c services/api/alembic.ini upgrade head
PYTHONPATH=services/api python -m app.cli create-user --username owner --role owner
```

The CLI prompts for a password without echoing it. Passwords must be at least 12 characters long. To rotate a password and revoke that user's active sessions:

```bash
PYTHONPATH=services/api python -m app.cli set-password --username owner
```

Inside Docker Compose, use `docker compose exec api python -m app.cli ...`; interactive TTY is required for the hidden password prompt. The API exposes `GET /api/v1/health` and `GET /api/v1/ready` without authentication for local health checking; all dataset, strategy, status and backtest routes require a session.

## Audit trail

Migration `0003_append_only_audit_events` creates `audit_events` and database-level immutability triggers for SQLite and PostgreSQL. The application records successful login/logout, failed and rate-limited login, rejected Origin/CSRF/role operations, operator account creation/password rotation, dataset import/demo load, StrategySpec validation, and completed backtests. The local operator CLI can read the latest sanitized events with `python -m app.cli audit-tail --limit 50`.

Actor identity and role are stored as snapshots rather than foreign keys to mutable user rows, so later account lifecycle changes do not rewrite past attribution. Detail fields are allow-listed; passwords, session secrets, CSRF tokens, cookies, raw CSV rows and request bodies are not written to audit events. The audit table has no public API endpoint. SQLite and PostgreSQL migration triggers reject UPDATE/DELETE; PostgreSQL also rejects TRUNCATE. These controls guard against accidental/application-level changes, not a database superuser who can disable triggers or modify the database files.

Audit output may contain usernames, resource IDs and timestamps. Protect database backups and CLI output. Retention, export/rotation and tamper-evident external log shipping require a separately approved policy before multi-user or public deployment.

## Remaining security work

This is a first security baseline, not a claim that the application is production-hardened. Still required:

- PostgreSQL-backed migration/integration test executed in CI and on the target host; frontend `npm ci`, typecheck, lint and production build also must pass.
- Session management UI, account deactivation/role management, and operational recovery procedures.
- Security test review for IDOR, rate-limit behavior under concurrent requests, CSRF/CORS deployment, request-size enforcement, file abuse and secret leakage.
- Dependency/security/license scan, a successful backup/restore drill on the target host, error tracking and operational incident/rollback runbook.
- Browser e2e checks for session/CSRF, formal audit retention policy, and trusted-proxy rate-limit configuration.
- Before any public exposure, configure HTTPS, secure origin allow-list, server/proxy boundaries, a strong DB credential, appropriate request limits and a dedicated deployment security review.

The app remains local research/backtesting only. Live order submission remains outside this release. Do not publish the API or treat CORS as an authentication substitute.

## AI trust boundary

Provider input, imported content, market data from external sources and LLM output must be treated as untrusted. LLM output must be validated against StrategySpec; it must never execute arbitrary code or invoke an order-send endpoint.
