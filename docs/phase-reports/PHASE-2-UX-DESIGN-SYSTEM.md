> **Historical environment report.** The valid `apps/web/package-lock.json` is now present and verified against `apps/web/package.json`. The current blocker is npm registry/network access for `npm ci`, not a missing lockfile. Current evidence is in [`docs/phase-status.md`](../phase-status.md) and [`PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md`](PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md).

# Phase 2 — UX and Design System

**Date:** 2026-10-27  
**Status:** `PARTIAL / BLOCKED_VALIDATION`  
**Scope:** Design tokens, shell interactions, dark/light parity, chart theme lifecycle, accessibility foundations. No trading logic or API contract was changed.

## Summary

The existing page used a dark-only palette and many hard-coded surface colors. This phase adds a shared light/dark theme contract, a stateful theme control, root-level theme ownership, in-place chart palette updates, and low-risk navigation/accessibility improvements. Existing product section titles and trading behavior were not changed.

## Implemented

- `apps/web/components/ThemeProvider.tsx`: single source of truth for the theme preference; persisted to local storage when available; graceful storage failure behavior.
- `apps/web/app/layout.tsx`: theme provider wired at the application root; viewport supports either color scheme.
- `apps/web/app/globals.css`: semantic tokens, light-theme mappings for shell/forms/charts/tables/auth/result surfaces, focus and skip-link styling, and mobile theme-control treatment.
- `apps/web/components/QuantWorkbench.tsx`: theme switch button, skip navigation, main-content focus target, and `aria-current` on current navigation item.
- `apps/web/components/MarketChart.tsx`: both chart instances respond to `data-theme` updates in place; observers are cleaned up on teardown.
- `scripts/quality/check_phase2_design_system.py` and `test_phase2_design_system.py`: static source-contract checks and regression tests.
- CI invokes the new checker and includes it in the quality-script unit test discovery.
- `docs/ux-and-design-system.md` is updated with tokens, UX contract, state semantics, and unverified acceptance requirements.

## Tests actually run

- `python scripts/quality/check_phase2_design_system.py`: **PASS**.
- `python -m unittest discover -s scripts/quality -p 'test_*.py' -v`: **19 passed** (latest run).
- Global TypeScript `transpileModule` syntax checks for the 4 modified TS/TSX files: **PASS (syntax-only)**. This is not a semantic typecheck.
- Global PostCSS parse of `apps/web/app/globals.css`: **PASS** (valid CSS syntax; rule count checked during validation).
- Design checker contrast math: **PASS** for `--text`, `--muted`, and `--muted-2` against `--bg` and `--panel` in Dark and Light themes (>= 4.5:1). This does not replace page-by-page browser contrast scans.
- Registry probe `npm ping --fetch-retries=0 --fetch-timeout=8000`: **BLOCKED**, `EAI_AGAIN registry.npmjs.org`.
- `npm install --package-lock-only --ignore-scripts --offline --no-audit --no-fund`: **BLOCKED**, required package metadata not present in the local npm cache.
- Docker / PostgreSQL command checks: **NOT AVAILABLE** in the current execution environment.
- Browser visual inspection: **NOT RUN**; the Next.js app could not be launched because the required package dependencies/lockfile are unavailable.
- Frontend TypeScript semantic typecheck, ESLint and production build: **NOT RUN** because frontend dependencies cannot be installed and no trustworthy lockfile exists. No lockfile was fabricated.

## Acceptance matrix

| Criterion | Status | Evidence / blocker |
|---|---|---|
| Semantic dark/light tokens declared | PASS (static) | `globals.css`, design checker |
| Primary/muted semantic token contrast >= 4.5:1 | PASS (static calculation) | `check_phase2_design_system.py`; not a full rendered-page contrast scan |
| Persistent theme preference | PASS (static) | `ThemeProvider.tsx`; runtime browser verification pending |
| Chart palette updates without recreation | PASS (static) | mutation observers update chart/series options and are cleaned up |
| Keyboard skip link and focus tokens | PASS (static) | CSS + semantic target in workbench |
| RTL and existing section titles preserved | PASS (source review) | no section-title edits in this phase |
| Responsive appearance at actual viewport sizes | NOT RUN | app not launchable without installed frontend dependencies |
| Contrast and screen-reader audit | NOT RUN | requires a running app and rendered states; token-level contrast math only was run |
| Typecheck / lint / production build | BLOCKED | npm registry DNS unavailable; no package lock |
| Phase 0 environment gates | BLOCKED | Docker/PostgreSQL unavailable; upstream `.git` baseline absent |

## Risks and limitations

- Static CSS/source tests do not prove that colors render with adequate contrast in all states.
- The light palette is applied via targeted component overrides over a legacy stylesheet; browser screenshots should be reviewed before further visual polish.
- Lightweight Charts runtime option compatibility has not been semantically typechecked in this environment.
- `Phase 0` remains `PARTIAL`, so the overall project is not cleared for release and later gates must not be marked PASS from these design tests.
- Live order submission remains out of scope and was not added.

## Next required action

Run the committed project on a network-enabled development machine and perform, in order: `npm install` to generate a truthful lockfile, `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build`; then run Docker Compose and PostgreSQL integration/migration tests. Once Phase 0 environment gates are closed, capture the phase-2 dark/light UI at 320/375/768/1280/1440px and complete keyboard/contrast review. Do not claim full Phase 2 acceptance until the evidence exists.
