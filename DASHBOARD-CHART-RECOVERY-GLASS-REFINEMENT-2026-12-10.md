# QuantumTrade — Dashboard chart recovery and restrained Glassmorphism

**Date:** 10 December 2026  
**Scope:** Executive Dashboard only (`data-active-page="dashboard"`).

## Problems found in v8

1. `ReferenceChartPreview.tsx` switched from the complete SVG sample chart to a `MarketChart` canvas immediately after the first animation frame (`mounted === true`). The SVG was removed at that moment. If the canvas did not initialize or obtain usable dimensions, the whole sample plot became blank. This was an avoidable failure mode introduced by the previous refinement.
2. The Dashboard refinement stylesheet over-treated the cards: the desktop material used a 2.65cqh blur (about 25px on a 941px canvas), 176% saturation, a high-contrast specular layer, bright borders, and multiple large shadows/glows. That produced a glossy, exaggerated surface rather than restrained glass.

## Fixes

### Chart recovery

- Restored the complete SVG reference chart as the persistent sample-preview renderer.
- Restored the full plot detail: 70 candles, volume histogram, market-structure annotations (BOS/BSL/SSL), price grid, price scale, and right-side volume profile with VAH/POC/VAL labels.
- The SVG uses a responsive `viewBox` with `preserveAspectRatio="none"`, so it remains visible and scales with the chart panel as its width and height are resized.
- The sample preview is accurately labeled as a visual sample, not a live/interactive market feed.
- The operational Dataset path continues to render the existing interactive `MarketChart` and `ReferenceChartOverlays`; no changes were made to market-data processing or the trading/chart engine.

### Glassmorphism refinement

- Reduced blur to 10px and saturation to 128%.
- Reduced border contrast to a subtle cool-gray edge.
- Replaced broad neon glows and strong top reflections with a soft surface gradient and a restrained inner highlight.
- Reduced shadows to a small inset edge plus a low-elevation shadow.
- Kept a muted teal tint for Market Regime, subtle variant tints for KPI cards, and a darker technical surface for the chart itself.
- Hover states now change the border subtly without a large glow or transform.

### Resize behavior

- Kept the outer Dashboard chart panel's width/height resize controls and keyboard support.
- The sample SVG fills the chart canvas and naturally scales during resize.
- The operational chart continues to use its existing `ResizeObserver` path to reflow the actual plot.

## Files changed

- `apps/web/components/terminal/ReferenceChartPreview.tsx`
- `apps/web/components/terminal/ExecutiveDashboard.tsx`
- `apps/web/components/terminal/DashboardReferenceTheme.css`
- `scripts/quality/check_reference_dashboard.py`

No other tab/page component, API route, data model, strategy calculation, trading flow, or database file was changed.

## Validation

- `python scripts/quality/check_reference_dashboard.py` — **52 Dashboard contracts passed**.
- `python -m pytest scripts/quality -q` — **69 passed, 37 subtests passed**.
- TypeScript TSX syntax transpilation for `ExecutiveDashboard.tsx` and `ReferenceChartPreview.tsx` — **passed**.
- CSS parsing for `DashboardReferenceTheme.css` — **0 parser errors**.
- Regression contracts explicitly check that the sample SVG is always rendered, includes candles/volume/market-structure/profile content, and is not conditionally replaced by a canvas-only mount.

**Build limitation:** a complete Next.js production build and full project typecheck were not run because frontend dependencies were not installed in the supplied project. TSX transpilation checks syntax only; it is not a substitute for the full TypeScript typecheck or production build.
