# QuantumTrade Dashboard — Reference Comparison & Repair v8.1

## Scope
This release repairs the Executive Dashboard against the supplied reference image (`QuantumTrade Gold Trading Dashboard`) and the browser screenshot supplied as `Screenshot 2026-12-09 220716`.

The work is scoped to the Dashboard shell and its display-mode selection. Existing specialist workspaces and their analytical logic are preserved.

## What was visibly wrong in the supplied browser screenshot

1. **Wrong visual mode was shown by default.** The screenshot was rendering the operational analytics mode against a `SYNTHETIC` one-minute QA dataset. This produced a thin M1 chart and generic QA metrics rather than the approved Executive Dashboard composition (H1 chart, market-regime panel, signals, key levels, news-risk and strategy-monitor panels).
2. **Header geometry was broken.** A legacy desktop CSS rule kept `.terminal-instrument-block` absolutely positioned with a fixed width. It overlapped the price block and made the header's flex layout unreliable.
3. **Toolbar direction and action order were wrong.** A broad RTL inheritance made the toolbar controls appear in reverse order, with Publish no longer at the far-right end of the LTR tool sequence.
4. **Glass material lacked depth.** Panels rendered too close to flat, dark surfaces; specular highlights, backdrop saturation, fine borders and layered shadows were not sufficiently consistent.
5. **The footer and navigation did not follow the approved outer grid.** The footer had been constrained to the central content area and the right navigation inset was inconsistent at desktop widths.

## Changes made

### Display mode
`apps/web/components/QuantWorkbench.tsx`

- Added explicit `AUTO`, `REFERENCE`, and `OPERATIONAL` dashboard display modes.
- Default `AUTO` now selects the approved reference composition when there is no selected dataset or the selected dataset is classified `SYNTHETIC`.
- A real selected dataset continues to use operational analytics automatically.
- `?uiPreview=reference` forces the reference preview.
- `?uiPreview=operational` or `?uiPreview=live` forces operational analytics.
- The sample state remains visibly marked `SAMPLE DATA · NOT LIVE`; it must not be interpreted as a live feed.

### Header
`apps/web/components/terminal/TerminalMarketHeader.tsx` and `TerminalGlassTheme.css`

- Reset the legacy absolute positioning on the XAUUSD instrument block.
- Rebuilt the desktop header as a seven-part, non-overlapping flex sequence: instrument, price, regime, session, Bid/Ask/Spread, spacer, notifications/profile.
- Kept the three quote cards distinct.
- Restored the profile card and notification badge geometry.
- Kept the instrument, price, and quote values visually aligned.

### Toolbar
`apps/web/components/terminal/ReferenceChartToolbar.tsx` and `TerminalGlassTheme.css`

- Forced an LTR control sequence independent of the Persian page direction.
- Restored Search → Timeframes → Indicators/Alert/Replay → Drawing Tools → Publish order.
- Applied the gold selected timeframe and gold Publish treatment.

### Grid, navigation and footer
`apps/web/components/terminal/TerminalGlassTheme.css`

- Restored the fixed left intelligence rail and persistent right Persian navigation.
- Preserved the central workspace as the dominant column.
- Corrected brand/navigation right inset.
- Made the system footer span the full workspace width rather than only the central column.
- Added separate desktop rules for 1441px+ and 1081–1440px widths.

### Glass material

- Deep navy layered translucent surfaces.
- Teal glass treatment for intelligence panels.
- 21px backdrop blur with increased saturation.
- Fine cool borders and inner top-edge reflections.
- Multi-layer shadows and restrained emerald/cyan atmospheric illumination.
- Gold active controls; red/green retain financial semantics.

## Geometry reference

The approved concept is 1672 × 941 px. The main desktop geometry measured in the prior Chromium layout probe at 1672 × 941 was:

| Element | x | y | width | height |
|---|---:|---:|---:|---:|
| Header | 15 | 18 | 1427 | 50 |
| Toolbar | 15 | 82 | 1427 | 42 |
| Dashboard content | 15 | 132 | 1427 | 785 |
| Left rail | 15 | 132 | 302 | 729 |
| Central workspace | 329 | 132 | 1113 | 729 |
| Main chart | 329 | 244 | 1113 | 283 |
| Analytical row | 329 | 535 | 1113 | 181 |
| Bottom row | 329 | 724 | 1113 | 138 |
| Right navigation | 1454 | 91 | 180 | 771 |
| Full-width system footer | 15 | 875 | 1619 | 42 |

These are CSS layout measurements from a representative DOM probe matching the component class structure. They are **not** a screenshot measurement from the full React runtime.

At 1376 × 768, compact desktop rules reduce the left rail and right navigation while retaining the three-column hierarchy. The compact chart and row heights necessarily become smaller than the 1672 × 941 reference.

## Validation performed

- 14/14 `scripts/quality/check_*.py` checks passed.
- `pytest -q scripts/quality`: **69 passed, 37 subtests passed**.
- Dashboard acceptance: **35 contracts passed**.
- TypeScript syntax transpilation: **4 modified TSX files, zero syntax errors**.
- CSS parsing: `globals.css` — 3,667 rules, zero top-level parse errors; `TerminalGlassTheme.css` — 420 rules, zero top-level parse errors.

## Remaining verification limits

- Full `npm install`, Next.js build and full application runtime were not completed in this environment because dependency installation had previously timed out against the package registry.
- A fresh Playwright browser launch in the current container could not run because the Chromium executable is not installed in this runtime. Earlier layout measurements are retained above; no new final React screenshot is claimed.
- News data remains unavailable unless a licensed/connected provider is configured. The Dashboard must show an unavailable state in operational mode rather than inventing headlines.
- Footprint/DOM/order-book evidence must remain unavailable or provenance-labelled unless a qualified trade/depth feed is connected.

## Run locally

Use the Node/npm engine range declared by the project (Node.js 22.x and npm 10.x), then from the repository root:

```bash
npm install --workspace=apps/web --include=dev
npm run contracts:generate --workspace=apps/web
npm run dev --workspace=apps/web
```

Default Dashboard mode uses the reference composition for no dataset / synthetic QA fixtures. Use `?uiPreview=operational` to force the operational analytics view, or `?uiPreview=reference` to force the sample reference view.
