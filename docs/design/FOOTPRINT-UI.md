# QuantumTrade — Footprint UI implementation

## Scope

This change adds the tenth analytical workstation, Footprint, to the existing QuantumTrade terminal. It reuses the existing global market header, right-hand terminal sidebar, authentication context, and application shell. It does not create a second shell or duplicate the shared navigation.

## Implemented in this UI-first pass

- A dedicated Footprint workspace with its own module toolbar and sub-navigation.
- Timeframe selector: 1m, 5m, 15m, 30m, 1h, 4h, 1d.
- View modes: Bid × Ask, per-candle Delta, and Volume.
- Selectable cluster cells with a visible selected state.
- Layer controls for Bid × Ask, Delta, diagonal imbalance, stacked imbalance, Candle POC, absorption, exhaustion, and unfinished auction.
- Session and price-row aggregation selectors.
- DOM depth panel, volume profile strip, volume bars, per-candle Delta histogram, CVD visual, and event table with filtering.
- CSV export of the currently displayed demonstration cluster data.
- Responsive behavior for compact desktop, tablet, and mobile widths.
- Explicit DEMO / Synthetic Fixture labeling on the page and in the data-integrity footer.

## Integration

- `apps/web/components/terminal/FootprintPage.tsx` — page UI and local interaction state.
- `apps/web/components/terminal/FootprintPage.css` — styles scoped to `.fp-*` and `.is-footprint-page`.
- `apps/web/components/QuantWorkbench.tsx` — Footprint route state, sidebar navigation handler, shell class, and page rendering.
- `apps/web/app/layout.tsx` — global stylesheet import for the new module stylesheet.
- `docs/design/footprint-ui-reference.webp` — visual concept reference.

## Important data limitation

All cluster values, DOM depth, KPI values, CVD, Delta histogram, and detected events in this first UI pass are deterministic demonstration values. They are not sourced from a live broker, a consolidated market feed, COMEX, or a Level 2 order book. The UI labels these values as DEMO / Synthetic Fixture and must remain that way until an appropriately licensed and validated provider is integrated.

Spot XAUUSD is OTC and fragmented. A future live implementation must identify the instrument, provider, venue, timestamp, aggressor-side classification method, and data-quality state. A broker's quote/tick-volume feed must not be represented as consolidated exchange trade volume or as a global gold order book.

## Next functional milestones

1. Replace demo cluster fixtures with a typed Footprint data contract, while retaining a selectable demo provider for visual QA.
2. Add a real calculation layer for bid/ask classification, per-price aggregation, candle delta, diagonal imbalance, stacked imbalance, candle POC, absorption candidates, exhaustion candidates, and unfinished auction.
3. Add provider/venue/source metadata and data freshness / stale / unavailable states.
4. Add historical query, replay, and crosshair synchronization with the shared chart.
5. Add unit and financial-correctness tests for each detector before enabling any analysis output as confirmed.
6. Only then add live streaming and broker / futures provider adapters.

## Verification

The new TSX files were transpiled with the installed global TypeScript compiler to check syntax. Existing repository smoke tests for Price Action, Volume Profile, and ICT passed, and the existing Workbench shell-flow suite passed. A full Next.js typecheck/build was not completed because dependency installation could not finish in the execution environment (registry DNS/network errors); run `npm ci`, `npm run typecheck`, `npm run lint`, and `npm run build` in the project's supported Node 22 environment before merging.
