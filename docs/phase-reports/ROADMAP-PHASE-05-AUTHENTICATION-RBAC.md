# Roadmap Phase 05 — Authentication, Sessions and RBAC

**Date:** 2026-10-18  
**Status:** PARTIAL — backend auth tests pass; runtime/deployment gates remain open

## Goal

Introduce a secure baseline for local single-user/multi-role use without exposing user registration or any live-trading capability. Protect every data/strategy/backtest endpoint, keep liveness/readiness available, provide a first-owner provisioning path, and connect the browser workbench to the server-side session lifecycle.

## Implemented

- Added `users`, `auth_sessions` and `auth_login_attempts` SQLAlchemy models and Alembic revision `0002_authentication`.
- Added cookie-based server-side sessions. The browser receives a random opaque session secret; only its SHA-256 digest is stored in the database. Session IDs are random UUIDs and session expiry is configurable from 1 to 168 hours (default 12).
- Session cookie is `HttpOnly`, `SameSite=Lax`, scoped to `/api/v1`, and marked `Secure` when `APP_ENV=production`. CSRF token cookie is readable by the same-site web app at `/`, while only its digest is stored server-side.
- Enforced allow-listed `Origin`, cookie/header double-submit CSRF validation for state-changing requests, credentialed CORS with explicit origins, and no wildcard CORS.
- Added salted PBKDF2-HMAC-SHA256 password hashing with 600,000 iterations, versioned hash format, constant-time comparison, a generic invalid-credential response, and a dummy-hash verification path for unknown usernames.
- Added database-backed per-peer login throttling: eight failed attempts within a 15-minute window trigger a 15-minute cooldown. A regression test protects the cooldown from being shortened by a failure-window boundary, and concurrent creation of the rate-limit row uses a savepoint to avoid poisoning the database transaction.
- Added `Cache-Control: no-store`, `Pragma: no-cache`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer` to API responses. Caller-provided request IDs are restricted to ASCII-safe characters to prevent invalid header values. CSRF comparison handles non-ASCII input safely and rejects it instead of raising an unhandled error. Password length/whitespace policy is centralized and reused by account creation and password rotation.
- Added roles `owner`, `analyst`, and `viewer`. API-level role checks allow owner/analyst to import/load datasets, validate strategy specs and create backtests; viewer is read-only. Server authorization does not depend on UI visibility.
- Kept `GET /api/v1/health` and `GET /api/v1/ready` public; data, status, instrument, strategy and backtest endpoints now require a session.
- Added `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, and `POST /api/v1/auth/logout`; logout revokes the server-side session and clears the cookies.
- Added operator CLI commands to create an account and rotate a password. Passwords are prompted without terminal echo; the CLI never accepts passwords as command-line arguments. Password rotation revokes that user's active sessions. There is no public registration endpoint and no default account/password.
- Added a login screen and session bar, session restore on page load, browser credentials support and automatic `X-CSRF-Token` addition for unsafe API calls. Viewer write/compute buttons are disabled in the UI in addition to API enforcement.
- Declared the `SessionCookie` scheme in OpenAPI snapshots. Request validation errors no longer echo original input values; configuration validation errors omit rejected setting values to avoid leaking a database URL/password.
- Updated security/operations/API docs and added dedicated tests for session lifecycle, cookie attributes, CSRF, Origin, roles, rate limiting, password policy/rotation, OpenAPI security, and secret redaction.

## Files Changed

- `services/api/app/auth.py`
- `services/api/app/cli.py`
- `services/api/app/main.py` (response cache/security headers and ASCII request ID validation)
- `services/api/app/config.py`
- `services/api/app/api.py`
- `services/api/app/models.py`
- `services/api/migrations/versions/0002_authentication.py`
- `services/api/tests/auth_helpers.py`
- `services/api/tests/test_auth.py`
- `services/api/tests/test_cli.py`
- `services/api/tests/test_api.py`
- `services/api/tests/test_config.py`
- `services/api/tests/test_postgres_integration.py`
- `apps/web/components/AppAuthGate.tsx`
- `apps/web/components/QuantWorkbench.tsx`
- `apps/web/lib/api.ts`
- `apps/web/app/page.tsx`
- `apps/web/app/globals.css`
- `packages/contracts/openapi.v1.json`
- `.env.example`, `docker-compose.yml`, `README.md`
- `docs/security.md`, `docs/operations.md`, `docs/api-conventions.md`, `docs/audit/known-risks.md`

## Tests Executed

- `PYTHONPATH=services/api pytest -q services/api/tests` — **PASS: 41 passed, 1 skipped**. The one skipped test requires `TEST_POSTGRES_URL`; PostgreSQL is not available in this execution environment.
- Alembic SQLite `upgrade head → downgrade base → upgrade head` using an empty temporary database — **PASS**, including revision `0002_authentication`.
- `PYTHONPATH=services/api python scripts/export_contracts.py --check` — **PASS**.
- `python scripts/quality/check_typography.py` — **PASS**.
- `python -m compileall -q services/api scripts/export_contracts.py scripts/quality/check_typography.py` — **PASS**.
- `bash -n scripts/dev/check_docker_registry.sh` — **PASS**.
- TypeScript syntax transpilation for `AppAuthGate.tsx`, `QuantWorkbench.tsx`, `app/page.tsx`, and `lib/api.ts` using the globally installed TypeScript compiler — **PASS for syntax only**.
- `tsc --noEmit -p apps/web/tsconfig.json` — **BLOCKED/FAIL in this environment** because `next`, `react`, `@types/node`, and generated `apps/web/lib/api-schema.d.ts` are unavailable; dependency installation/lockfile has not completed. This is not recorded as a successful typecheck.
- Ruff — **NOT RUN**, because Ruff is not installed in the execution environment.
- Docker Compose/PostgreSQL end-to-end run — **NOT RUN** in this environment. The user's previously observed Docker Hub TLS timeout remains an external blocker.

## Acceptance Criteria

- [x] Every non-health/readiness API route requires an authenticated session.
- [x] State-changing browser requests require allow-listed Origin and valid CSRF token.
- [x] Viewer role cannot invoke protected mutation/compute endpoints.
- [x] Session secrets are not returned in JSON or stored in plaintext in the database.
- [x] Passwords are hashed, hidden during CLI entry, and never passed as CLI flags.
- [x] Login throttling and session revocation have automated tests.
- [x] Alembic migration cycle includes auth tables and passes on SQLite.
- [x] OpenAPI documents the cookie scheme for protected routes.
- [x] Input/configuration validation errors do not include original secret values.
- [x] API responses are non-cacheable and include basic content-type/referrer hardening headers.
- [x] Malformed non-ASCII CSRF/request-ID inputs fail safely without an unhandled error.
- [ ] PostgreSQL migration/integration runs successfully on the CI service and target host.
- [ ] Frontend `npm ci`, `typecheck`, `lint` and production build pass with a committed lockfile.
- [ ] Browser end-to-end tests verify cookie/CSRF/session behavior in an actual browser.
- [ ] Ruff and dependency/security scanning pass.
- [ ] Full Docker Compose startup and login → import → backtest browser flow pass on the user's Windows machine.

## Known Limitations

- This is a local-first authentication baseline, not a production security certification. Do not expose the API to the public internet yet.
- Session/CSRF behavior is designed for the same-site local deployment (`localhost:3000` frontend and `localhost:8000` API). A cross-site deployment requires a separately reviewed cookie/CSRF design or a same-origin reverse proxy.
- Role management and password rotation are operator-CLI only. No user-management UI, MFA, password recovery, or full auth audit trail exists yet.
- Rate limiting keys off the direct peer address and intentionally ignores `X-Forwarded-For`; reverse-proxy deployments require an explicit, trusted proxy configuration and network controls.
- Authentication audit events, IDOR review, detailed CSRF/browser tests, backup/restore drills and security scanning remain outstanding.
- A viewer can still interact with read-only UI filters/forms; server-side authorization remains the authoritative enforcement point.
- Frontend full typecheck/lint/build and PostgreSQL integration were not verified due dependency/network/runtime limitations.

## Next Phase

Do not proceed to MT5 or AI yet. First close Foundation gates on the user's machine: generate and commit `apps/web/package-lock.json`, run `npm ci`, typecheck, lint and build; resolve Docker Hub access, run Compose, confirm Alembic upgrade and PostgreSQL integration. Then complete the wider operational/security hardening checklist (audit trail, backup/restore, dependency review and browser security tests). After those gates, implement the read-only MT5 Agent.

## Historical status update (2026-10-22)

This report predates the subsequent Roadmap Phase 07 work. The Windows-hosted read-only MT5 Agent and immutable snapshot API have since been implemented partially; see `ROADMAP-PHASE-07-MT5-READONLY-AGENT.md` and `docs/phase-status.md`. Actual terminal/broker validation and outstanding Foundation gates remain open.
