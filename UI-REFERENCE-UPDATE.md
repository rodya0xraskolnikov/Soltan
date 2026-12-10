# UI reference dashboard update

The reference-style XAUUSD dashboard lives in `apps/web/components/QuantDashboard.tsx` and is rendered from `apps/web/components/QuantWorkbench.tsx`. Its layout/theme is in `apps/web/app/globals.css`; the gold artwork is in `apps/web/public/images/`.

## Apply the update to an existing checkout

Extract the UI patch over the existing `xauusd-quant-intelligence-phase09` project folder and allow the listed files to be overwritten. Then rebuild the actual web service (not only restart its old container). From the project root:

```powershell
docker compose build --no-cache web
docker compose up -d --force-recreate web
docker compose logs --tail=100 web
```

Open `http://localhost:3000` and force-refresh the browser with `Ctrl+Shift+R`. The prior archive omitted `apps/web/package-lock.json`, while the original Dockerfile aborted if that file was missing; that could leave an existing older container serving the old UI. The updated Dockerfile now uses `npm install` as a fallback when no lockfile is present. A successful build still requires network access to the npm registry.

For a local non-Docker run, stop the old dev server, run `npm install` from `apps/web` if needed, then `npm run dev`. If Next.js keeps serving stale output, stop the server, remove `apps/web/.next`, and restart it.

## What changed

- Added the reference-style workspace: dark navy/teal shell, left navigation, compact top bar, analytical metric cards, candlestick panel, AI summary, scenario cards, market watchlist, news and economic-calendar rail.
- Kept the existing research/backtest controls below the reference dashboard and wired navigation actions to their existing sections.
- Added gold promotional imagery used by the sidebar and fundamentals card.
- Added a Docker dependency-install fallback so the missing lockfile no longer causes an immediate Dockerfile failure.

**Important:** the market prices, news, scenarios and AI summary that have no connected provider are illustrative UI samples; they are not live trading data or financial advice.

## Price Action workspace

The Persian RTL Price Action workspace is available from the existing terminal navigation. It uses the shared authenticated header/sidebar and the existing chart engine; chart axes, drawing surfaces and numeric price/time labels remain LTR. It includes a Dataset-backed overview, structure overlays, indicator controls, a categorized pattern catalog, local versioned example templates and an explicit structural-similarity panel.

To run its engine test from `apps/web`, use `npm run test:price-action`. Browser-local example matching is limited to loaded historical OHLC; it is not a live WebSocket or Python matching service. Arbitrary custom-rule execution, drawn-geometry extraction, backend persistence and cost-aware OOS performance metrics are not claimed by this frontend phase.

## Volume Profile glass finish (2026-11-08)

The supplied 385×225 Volume Profile sample is now the shared surface reference: deep navy/indigo glass, a purple-to-blue perimeter, restrained external violet glow, thin luminous top highlight, internal divider below headings, and high-contrast Persian typography. The global brand/header/sidebar geometry is aligned to consistent desktop margins and the header no longer clips its trailing controls. Charts, axes, candles, and drawing canvases remain LTR.

### Geometry and styling validation
- Desktop shell coordinates at 1536px: content left gutter 18px; main content ends at x=1296px; right rail begins at x=1310px and ends at x=1518px; 14px main-to-rail gap. Brand tile shares the same 208px rail width and is aligned above the sidebar.
- Market header is a six-track RTL grid on desktop and no longer clips the profile, alert, or action controls with `overflow: hidden`.
- Glass surfaces use a layered gradient perimeter, top inset highlight, separate shell/panel/card/floating elevation tokens, and controlled blur; chart canvases and their axes remain isolated LTR.
- Final validation: 61 quality tests and 37 subtests passed; all frontend, RTL, typography, dashboard, Live Trading, Market Analysis, ICT, Price Action, scope, and API-boundary checkers passed. The CSS parser inspected 3,953 nested rules with zero syntax errors.
- A real browser screenshot and dependency-backed production build were not available in this execution environment; visual pixel parity is therefore not claimed.

## Volume Profile — implementation update (2026-11-09)

Added a complete Volume Profile workstation aligned to the supplied 1672×941 reference: global shell reuse, right sidebar route, module navigation, four KPI cards, main LTR candlestick/profile chart, right-side configuration rail, TPO panel, and lower profile analytics.

The calculation module supports source-consistent price-bin allocation, POC, contiguous Value Area, HVN/LVN, D/P/b/B/double/elongated shape classification, session/daily/weekly/monthly/fixed/visible/composite/anchored modes, independent TPO, history, and comparison. Chart overlays are separated into appropriate clipping regions so volume bars and level labels are not clipped with candle bodies.

The UI marks OHLC-to-price volume allocation as estimated, distinguishes spot and futures instruments, and does not synthesize buy/sell aggressor volume. Full Python/FastAPI, WebSocket and PostgreSQL/TimescaleDB services described as future architecture in the reference specification are not part of this frontend implementation.

## QuantumTrade 1376 × 768 screenshot alignment (2026-12-09)

The dashboard route now has a separate, target-specific compact-desktop layout matching the supplied QuantumTrade reference proportions: 245px left rail, 918px central workspace at the 1376px target width, 151px right navigation, 302px chart, 154px analytical modules, and 133px bottom trading row. The new rules are scoped to the dashboard route and do not replace the layouts of the other analysis workspaces. See [`docs/REFERENCE-UI-1376x768.md`](docs/REFERENCE-UI-1376x768.md) for the geometry contract, exact files changed, and validation instructions.

The UI preserves source integrity rather than copying illustrative screenshot values into live-looking widgets. Account performance curves now require supplied equity history; missing market depth, trade-level flow, news, or account data stays explicitly unavailable. The reference acceptance checker was updated and passes 22 contracts. Dependency-backed TypeScript/build and browser rendering remain to be verified where npm dependencies are installable.
