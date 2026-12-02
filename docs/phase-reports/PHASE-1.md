> **Historical report (2026-10-27).** For the current recovered source baseline and the 2026-11-05 Phase 0/1 implementation, use [`docs/phase-status.md`](../phase-status.md) and [`PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md`](PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md). Statements in this historical report about the missing Frontend lockfile/workflow are superseded by the current audit.

# Phase 1 — Foundation (baseline implementation)

## Status

**PARTIAL**

## Implemented

- Next.js/React/TypeScript/Tailwind app scaffold، با UI Persian RTL.
- FastAPI، Pydantic، SQLAlchemy models، Alembic migration، standardized API errors و Snapshotهای نسخه‌بندی‌شدهٔ OpenAPI/JSON Schema؛ صفحهٔ مجوز و انتساب Lightweight Charts هم اضافه شد.
- Compose definition برای PostgreSQL/API/Web و basic health/readiness.
- Python tests و API/Market Data/Strategy/Backtest vertical slice.
- CI workflow پایه؛ به علت نبود lockfile و شبکه، web job هنوز در محیط توسعه تأیید نشده.

## Files Changed / important paths

- `apps/web/app`, `apps/web/components`, `apps/web/lib`
- `services/api/app`, `services/api/migrations`, `services/api/tests`
- `docker-compose.yml`, `.github/workflows/quality.yml`, `.env.example`

## Tests Executed

- Command: `PYTHONPATH=. pytest -q` from `services/api`.
- Result: **PASS — 17 passed**.
- `npm install`: **BLOCKED/FAIL** with `EAI_AGAIN registry.npmjs.org`.
- `alembic upgrade head → downgrade base → upgrade head` on temporary SQLite: **PASS**.
- TypeScript/TSX syntax transpile: **PASS — 8 files, 0 syntax diagnostics** (این typecheck کامل نیست).
- `npm run typecheck`, `npm run lint`, `npm run build`: **NOT RUN**, dependencies unavailable.
- Docker/Compose/migration in PostgreSQL: **NOT RUN**, Docker CLI unavailable.

## External dependencies

- npm registry, Docker runtime and PostgreSQL image are not available in the construction environment.
- No live data provider, MT5 terminal or AI API configured.

## Acceptance criteria

- [x] Backend endpoints, domain and test baseline.
- [x] OpenAPI/StrategySpec/ExecutionModel snapshot consistency check.
- [x] `.env.example`, API health/readiness and initial migration defined.
- [x] Secret placeholder rather than real credentials.
- [ ] Clean install/build from lockfile: not passed; lockfile absent due network.
- [ ] Authentication/session for any non-local deployment: not implemented.
- [x] SQLite Alembic upgrade/downgrade/upgrade: pass.
- [ ] PostgreSQL migration and Compose smoke test: not run.

## Known limitations

This phase must remain PARTIAL. Keep usage local only; do not expose the API publicly. Before declaring foundation complete, generate and commit `package-lock.json`, run frontend quality gates, run Alembic upgrade/downgrade against SQLite/PostgreSQL, and decide/implement an authentication boundary appropriate to deployment.

## Next Phase

Close Foundation gate before adding more feature breadth. Validate migrations on actual DB, resolve frontend compile issues in a network-enabled environment, generate TypeScript contract from OpenAPI, then harden API access.


## Update — 2026-10-18

### Implemented

- Pinned `@fontsource-variable/vazirmatn` to `5.3.0` and imported it from the Next.js root layout, so the font is bundled with the app instead of being fetched from Google Fonts at runtime.
- Centralized ordinary UI typography in `--font-ui` and Tailwind's `--font-sans`, removed Arial/Tahoma overrides from global UI CSS and the chart canvas options, and retained monospace only for code/technical hash text.
- Added Vazirmatn attribution and OFL-1.1 license references to the in-app `/open-source` page and `THIRD_PARTY_NOTICES.md`.
- Added `scripts/quality/check_typography.py` and a CI step checking the shared font token, chart font, pinned dependency and attribution.

### Tests executed during this update

- `PYTHONPATH=services/api python -m pytest -q services/api/tests`: **PASS — 17 passed**.
- `PYTHONPATH=services/api python scripts/export_contracts.py --check`: **PASS**.
- Alembic SQLite `upgrade head → downgrade base → upgrade head`: **PASS**.
- `python scripts/quality/check_typography.py`: **PASS**.
- `npm view @fontsource-variable/vazirmatn version`: **BLOCKED** by `EAI_AGAIN registry.npmjs.org`; `npm install --package-lock-only --offline`: **BLOCKED** because npm metadata is not cached.
- Frontend `typecheck`, `lint`, `build`, a lockfile, and Docker/PostgreSQL integration remain **NOT RUN/BLOCKED**; this update must not mark the Foundation gate complete.

### Remaining acceptance criteria

- [ ] Restore access to npm registry, install dependencies and commit the generated `package-lock.json`.
- [ ] Run frontend `typecheck`, `lint` and production `build`.
- [ ] Run the Compose stack and migration against PostgreSQL, then smoke-test health/readiness and the dataset-to-backtest UI path.
- [ ] Keep deployment local-only until authentication/authorization and security tests are implemented.


## Update — 2026-10-18 — Foundation hardening follow-up

For the separately numbered detailed roadmap, see `ROADMAP-PHASE-04-FOUNDATION-HARDENING.md`. That report supersedes the old test count for the latest source state and records the remaining npm lockfile/PostgreSQL/Compose gates.
