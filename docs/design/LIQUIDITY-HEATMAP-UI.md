# QuantumTrade — Liquidity Heatmap UI workstation

## Scope

This change adds the eleventh analytical workstation to the shared QuantumTrade terminal. It reuses the existing Global Market Header, right-side Sidebar, authentication context and Workbench shell. It does not create a duplicate app shell.

## Layout

- Module toolbar with explicit DEMO / Synthetic L2 state and CSV export.
- Four liquidity KPI cards: order-book imbalance, bid depth, ask depth and liquidity-event count.
- Main time/price liquidity heatmap with bid/ask intensity layers, price candles, current-price line, wall/cluster annotations, execution markers and optional candidate markers.
- DOM ladder with selectable price levels and configurable depth display.
- Display panel for Bid/Ask, walls, clusters, Add/Modify/Cancel, executions, large trades, iceberg candidates and spoofing candidates.
- Configurable timeframe, combined/Bid/Ask view, session, depth, aggregation and intensity threshold.
- Lower analytics: data provenance, stacking/pulling histogram, bid/ask depth comparison and filterable order-book events.
- Responsive layouts for desktop, compact desktop, tablet and mobile.

## Interactions implemented

- Sidebar navigation to `liquidity-heatmap` and page rendering inside the existing `QuantWorkbench`.
- Timeframe selector and combined/Bid/Ask mode switch.
- Heatmap-cell and DOM-row selection updates the selected price level.
- Bid/Ask/wall/cluster/update/execution/large-trade/iceberg/spoofing layer toggles.
- Session, DOM depth, aggregation and intensity controls.
- Order-book event filtering by Add, Modify, Cancel and Execute.
- CSV export of the deterministic synthetic fixture.
- Settings reset and user feedback notices.

## Data integrity boundary

All values, heatmap intensities, DOM levels, liquidity events, large-trade markers and depth histories in this UI pass are deterministic synthetic fixtures. They are not received from a broker, COMEX/CME, a consolidated gold market feed or a real L2 order book. The UI must remain marked `DEMO` until an approved provider, instrument/venue mapping, source timestamps, update semantics and data-quality checks are implemented.

XAUUSD Spot is OTC and fragmented. A future production heatmap can only represent the order-book feed of its stated provider/venue; it must not be described as the global gold order book. Iceberg and spoofing labels are candidate markers only and must not be exposed as confirmed detections without validated L2/L3 evidence and tests. The existing MT5 Agent is read-only and does not provide L2 depth or order execution.

## Integration files

- `apps/web/components/terminal/LiquidityHeatmapPage.tsx`
- `apps/web/components/terminal/LiquidityHeatmapPage.css`
- `apps/web/components/QuantWorkbench.tsx` — page state, Sidebar route, toolbar exclusion, page rendering and route class.
- `apps/web/app/layout.tsx` — module stylesheet import.
- `scripts/quality/liquidity-heatmap-ui-contract-smoke.cjs` — static module / navigation / style contract.
- `apps/web/package.json` — `test:liquidity-heatmap` script.
- `docs/design/liquidity-heatmap-ui-reference.png` — generated visual reference; not a browser screenshot.

## Next functional milestones

1. Define typed L2 snapshots and incremental order-book events with provider, venue, instrument, sequence number, source and received timestamps.
2. Implement snapshot + delta reconstruction, sequencing, gap recovery, stale detection and bounded history retention.
3. Build heatmap aggregation by price bucket and time bucket, with explicit cancellation / execution / modification semantics.
4. Validate depth imbalance, liquidity wall and cluster definitions against provider-specific historical data.
5. Treat iceberg/spoofing as probabilistic candidates; require evidence, confidence, invalidation and false-positive studies.
6. Add replay, synchronized crosshair and Footprint / DOM / Time & Sales linking.
7. Add live streaming only after provider entitlement and integration tests pass.

## Verification

Run from `apps/web` in the repository's supported Node 22 environment:

```bash
npm run test:liquidity-heatmap
npm run test:layout-flow
npm run test:price-action
npm run test:volume-profile
npm run test:ict-analysis
npm run typecheck
npm run lint
npm run build
```

The UI contract smoke checks static implementation and route wiring. It is not a browser E2E test. Full Next.js typecheck/build/lint and browser rendering must be verified with dependencies installed before merge.
