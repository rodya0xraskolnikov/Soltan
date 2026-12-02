# Frontend Build Repair — 2026-11-06

## Scope

Repair the build and validation failures reported after the Phase 0/1 foundation handoff. The work is scoped to Frontend typing, dependency declaration, lint configuration, Next.js/Turbopack root resolution, developer test setup, and regression coverage. Backend trading behavior and the read-only MT5 boundary were not changed.

## Root causes and repairs

| Reported issue | Root cause | Repair |
|---|---|---|
| `Object.entries(component.parameters)` may receive `undefined` | Strategy Mix component parameters are optional in the generated API contract | Normalize to `{}` before enumeration; use narrowed local parameter objects for strategy-specific fields. |
| Large set of `possibly null` diagnostics in `QuantWorkbench.tsx` | The deferred research workspace was wrapped in a literal `{false ? ...}` expression. TypeScript treats the branch as unreachable and does not perform normal control-flow narrowing inside it. | Replace the literal dead branch with `NEXT_PUBLIC_ENABLE_RESEARCH_WORKSPACE === "true"`, disabled by default in `.env.example`. The deferred UI remains out of the default product surface and can be restored intentionally later. Strict mode remains enabled. |
| `MarketBar` expects decimal strings but MT5 `current_bar` contains numeric volume/spread | The streaming Quote contract uses numeric counters while the canonical chart API contract uses decimal strings | Add `lib/market-data.ts` with `toLiveMarketBar`; it serializes numeric tick volume, real volume and spread and preserves nulls. Both Dashboard and Live Trading use it. |
| `MarketChart.tsx` history ref assignment mismatch | Inferred callback type was `() => undefined`, while the prop contract is `() => void` | Explicitly type the ref shape and its callback as `() => void`. |
| ESLint 9 fails while validating legacy config with circular React plugin objects | The project used `FlatCompat` to translate Next legacy shareable configs | Use the official Next.js flat config imports `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript` with `defineConfig` and `globalIgnores`, matching the documented TypeScript setup. Remove the now-unused direct `@eslint/eslintrc` dependency. |
| Next build cannot resolve `@mathieuc/tradingview/data` | API route source imported a package that was not declared in `package.json`/lockfile | Pin `@mathieuc/tradingview@4.1.1` and record its `ws` runtime dependency in the app lockfile. This is an unofficial community data adapter, not an official TradingView API or broker execution feed. |
| Next warns that a root `package-lock.json` may have selected the wrong root | A local/orphan root lockfile in the developer checkout can confuse automatic Turbopack root inference | Configure `turbopack.root` using `dirname(fileURLToPath(import.meta.url))`, so it resolves to the `apps/web` directory independent of the shell working directory. |
| `python -m pytest` reports `No module named pytest` | The project's API development dependency group had not been installed in the local virtual environment | README now explicitly installs `services/api/requirements-dev.txt` before running API/MT5 tests. The pinned pytest dependency already exists there. |

## Files changed

- `apps/web/components/QuantWorkbench.tsx`
- `apps/web/components/terminal/LiveTradingWorkspace.tsx`
- `apps/web/components/MarketChart.tsx`
- `apps/web/lib/market-data.ts` (new)
- `apps/web/eslint.config.mjs`
- `apps/web/next.config.ts`
- `apps/web/package.json`
- `apps/web/package-lock.json`
- `.env.example`
- `.github/workflows/quality.yml`
- `scripts/quality/check_frontend_build_contracts.py` (new)
- `scripts/quality/test_frontend_build_contracts.py` (new)
- `scripts/quality/check_reference_dashboard.py`
- `README.md`
- `CHANGELOG.md`

## Validation performed in this environment

- All repository static quality check scripts: **PASS**.
- Repository `unittest` suite: **30 tests PASS**.
- Frontend build-specific source/manifest checks: **10 contracts PASS**.
- Live Trading acceptance: **24 contracts PASS**.
- Reference Dashboard acceptance: **19 contracts PASS**.
- Design System acceptance: **14 required contracts plus contrast/token checks PASS**.
- TypeScript/TSX syntax parse: **25 files PASS** using the globally available TypeScript 5.8.3 parser.
- ESLint config JavaScript syntax: **PASS**.
- Frontend feature-gate narrowing was checked with a strict TypeScript control-flow regression fixture: **PASS**.
- Backend and MT5 Python source compile: **PASS**.

## Not claimed

The current repair sandbox could not reach `registry.npmjs.org` (DNS `EAI_AGAIN`) and contains no Frontend `node_modules`. Therefore the following target-environment gates have **not** been executed after the repair: `npm ci`, `npm run typecheck`, `npm run lint`, and `npm run build`. A syntax parse is not a substitute for strict TypeScript typechecking. Hosted GitHub Actions was not run from this sandbox. API/MT5 `pytest` suites were also not rerun here because this sandbox does not have the project's pytest dependencies installed.

## Target-machine verification

From the repository root in Git Bash:

```bash
cd apps/web
npm ci --no-audit --no-fund
npm run typecheck
npm run lint
npm run build
```

Then, from the repository root with the project's Python 3.13 virtual environment active:

```bash
python -m pip install -r services/api/requirements-dev.txt
python -m pip install -r services/mt5-agent/requirements.txt
PYTHONPATH=services/api python -m pytest -q services/api/tests
PYTHONPATH=services/mt5-agent python -m pytest -q services/mt5-agent/tests
```

The research workspace remains disabled unless `NEXT_PUBLIC_ENABLE_RESEARCH_WORKSPACE=true` is explicitly set. The default app surface and read-only MT5 safety boundary are unchanged.
