# QuantumTrade — Dashboard-only refinement

**Date:** 10 December 2026  
**Scope:** Executive Dashboard page only (`data-active-page="dashboard"`).

## What changed

### Typography and card styling
- Activated the existing `DashboardReferenceTheme.css` stylesheet by importing it after `TerminalGlassTheme.css` in the App Router layout. Its selectors are scoped to `.reference-terminal[data-active-page="dashboard"]`; the visual overrides do not target the other workspaces.
- Increased the visual hierarchy for Dashboard headings, KPI labels and values, chart metadata and layer controls, multi-timeframe values, market-level rows, signal cards, news and strategy rows, connection labels, the AI brief, and the system footer.
- Used dashboard-container-relative `cqh` sizing for the desktop typography so text scales with the Dashboard canvas rather than remaining at small fixed pixel sizes.
- Tuned the KPI card's internal padding, gaps, and line heights to keep the larger text inside the fixed reference-height card.
- Restored the Dashboard's layered glass material: clearer edge contrast, more legible translucent surfaces, and consistent border radius and shadow treatment.

### Resizable chart panel
The chart panel now has three resize grips:

1. **Bottom-center grip:** drag vertically to change chart height.
2. **Right-center grip:** drag horizontally to change chart width, from 68% to 100% of the central workspace.
3. **Bottom-right corner:** drag diagonally to change width and height together.

Additional controls:
- Double-click a grip to reset that dimension; double-click the corner to reset both.
- Keyboard resizing is supported when a grip is focused. Arrow keys adjust the supported dimension; `Home` restores the default and `End` moves to the maximum.
- Height is adjusted against the live grid-track measurements, so the chart follows the pointer more closely instead of treating a fractional `fr` value as if it were a pixel value.
- The chart panel stays centered when its width is reduced. The chart implementation already observes its container with `ResizeObserver`, so the plot can reflow as the panel changes size.

The initial height remains the reference layout. The adjustable grid ratio ranges from 180fr to 460fr (default 282fr); the adjustable width ranges from 68% to 100% (default 100%).

## Files changed

- `apps/web/app/layout.tsx` — loads the dashboard-scoped stylesheet after the shared terminal theme.
- `apps/web/components/terminal/DashboardReferenceTheme.css` — Dashboard typography, card material, and resize-grip styling.
- `apps/web/components/terminal/ExecutiveDashboard.tsx` — chart-resize state, pointer and keyboard controls, reset behavior, and measured grid resizing.
- `scripts/quality/check_reference_dashboard.py` — four additional Dashboard acceptance contracts.

No other page components, market-data logic, strategy calculations, API routes, database schemas, or trading functionality were changed.

## Validation

- `python scripts/quality/check_reference_dashboard.py` — **49 contracts passed**.
- `python -m pytest scripts/quality -q` — **69 passed, 37 subtests passed**.
- TypeScript/TSX syntax transpilation for `ExecutiveDashboard.tsx` and `layout.tsx` — **passed**.
- CSS parsing for `TerminalGlassTheme.css` and `DashboardReferenceTheme.css` — **no parser errors**.
- Chromium CSS/layout smoke test at 1672×941 — confirmed the initial Dashboard grid and KPI type scale, chart height and width changes, centered chart behavior, and that Dashboard-scoped styles do not activate for another `data-active-page` value.

**Build limitation:** a complete Next.js production build and full project typecheck were not run because the uploaded project did not include installed frontend dependencies (`node_modules`). The syntax checks and test suite are not a substitute for that full build.
