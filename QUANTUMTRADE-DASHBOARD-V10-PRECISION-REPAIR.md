# QuantumTrade Dashboard — Reference Precision Repair v10

## Purpose
This revision corrects the Executive Dashboard against the approved QuantumTrade reference composition. The key issue visible in the user's 1919×933 screenshot was not merely card styling: the dashboard canvas was allowed to occupy a much wider aspect ratio than the 1672×941 (16:9) design reference. This distorted the visual proportions, spread the header groups, widened the chart and cards, and made the interface feel smaller and less dense.

## Main change: reference-ratio canvas
For desktop dashboard viewports wider than 1440px, the dashboard canvas is now constrained by:

```css
width: min(100vw, 177.8dvh);
```

The canvas is centered and remains 16:9. This intentionally creates equal dark side gutters on an ultra-wide display when the viewport is wider than the approved design ratio. It is not unused layout space: it preserves the reference geometry and prevents the central chart, cards, and navigation from stretching horizontally.

Examples:
- At 1672×941: the canvas fills the viewport width (approximately 16:9).
- At 1919×933: the canvas is approximately 1659px wide and centered, leaving approximately 130px on each side.
- At 1920×1080: the canvas fills the viewport.

## Reference geometry
At the reference frame (1672×941), the intended major anchors are:

| Region | X | Y | Width | Height |
|---|---:|---:|---:|---:|
| Left intelligence rail | 15 | 132 | 302 | 729 |
| Central workspace | 329 | 132 | 1113 | 729 |
| Main chart (approx.) | 329 | 240 | 1113 | 285 |
| Analytical row (approx.) | 329 | 533 | 1113 | 182 |
| News/strategy row (approx.) | 329 | 723 | 1113 | 138 |
| Right navigation | 1454 | 91 | 180 | 771 |
| Footer | 15 | 875 | 1619 | 42 |

The dashboard's center rows use explicit weighted tracks for heading, KPI strip, chart, analytical panels, and news/strategy panels. The left rail uses fixed reference heights for Market Regime, Data & Connections, and AI Market Brief. The right navigation and brand are anchored to the same centered canvas, not to the physical ultra-wide viewport.

## Visual corrections
- Reworked the dashboard-specific desktop shell and header sequence so the profile, Bid/Ask/Spread, session, regime, current price, instrument identity, and brand do not collide or drift when the viewport is ultra-wide.
- Kept the chart toolbar LTR and protected technical terminology from the Persian localization bridge.
- Strengthened glass material with translucent layered navy/teal fills, backdrop blur/saturation, cool fine borders, internal top-edge reflections, and controlled shadows.
- Preserved distinct tinting for regime, KPI, chart, analytical cards, and account/system surfaces rather than flattening all panels into a single color.
- Kept lower analytical tables compact enough to show the intended levels, event rows, and strategy rows.
- Kept reference preview separate from operational data. No sample price, market signal, event, connection status, or OOS metric is represented as live data.
- When dashboard display mode is AUTO, no selected source-backed Dataset or a SYNTHETIC fixture uses the labeled reference preview. An explicit operational mode remains available for real Dataset inspection.

## Files touched in this revision
- `apps/web/components/terminal/TerminalGlassTheme.css`
- `apps/web/components/terminal/ExecutiveDashboard.tsx`
- `apps/web/components/terminal/TerminalMarketHeader.tsx`
- `apps/web/components/terminal/ReferenceChartToolbar.tsx`
- `apps/web/components/QuantWorkbench.tsx`

## Validation performed
- 14 project quality-check scripts: PASS.
- Python quality suite: 69 passed, 37 subtests passed.
- Four changed TSX files transpile for syntax with zero TypeScript syntax diagnostics.
- `TerminalGlassTheme.css`: 612 top-level CSS rules parsed, zero CSS parser errors.
- CSS geometry probe was run in Chromium using the real terminal stylesheet and a representative DOM matching the dashboard component classes. This validates CSS layout calculations and computed rectangles; it is **not** a full React/Next.js browser screenshot.

## Not verified
- A full Next.js production build or live React screenshot comparison has not been completed in this environment because the workspace npm dependencies are not installed in this working copy.
- Browser measurements from the DOM probe must not be interpreted as a final pixel-difference score for the live React application.
- The final proof of visual parity remains a screenshot from the user's actual running app at 1672×941 or 1919×933.

## Run locally
From the repository root, with the project's supported Node/npm versions and dependencies installed:

```bash
npm install --workspace=apps/web --include=dev
npm run contracts:generate --workspace=apps/web
npm run dev --workspace=apps/web
```

Preview mode:

```text
http://localhost:3000/?uiPreview=reference
```

Operational mode:

```text
http://localhost:3000/?uiPreview=operational
```

If the dev server already reports a running instance, use that existing URL rather than starting a second Next.js dev server against the same `.next` directory.
