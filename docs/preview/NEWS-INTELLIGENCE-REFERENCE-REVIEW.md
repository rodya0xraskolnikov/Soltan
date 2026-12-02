# News Intelligence — Reference Matching Review

Date: 2026-11-22

## What was reviewed

The generated design reference and the local Chromium preview were rendered at **1672 × 941** and compared side by side. The preview uses the module's real CSS and the repository's local HTML preview harness. It is **not** a screenshot of the Next.js React runtime.

## Corrections included

- Rebuilt the desktop workspace as four columns matching the reference proportions: feed 2.84fr, article detail 1.87fr, reaction chart 1.51fr, calendar 1fr.
- Restricted the category strip to the feed column only.
- Aligned the chart and economic calendar from the top of the workspace while feed and detail begin below the category strip.
- Fixed the reaction chart viewBox from the stale 720 × 230 preview to 300 × 330, with 18 candles, price axis, event marker, and current price line.
- Replaced KPI sparkline lines with compact vertical bars to match the reference.
- Tuned the AI analysis card position, source marks, calendar columns, historical bars, sentiment dual-series chart, spacing, borders, and glow.
- Added local reference crops for the owner avatar, gold symbol, and brand mark to the preview harness.

## Browser geometry (Chromium, 1672 × 941)

| Region | x | y | width | height |
|---|---:|---:|---:|---:|
| Header | 0 | 0 | 1672 | 72 |
| Sidebar | 1478 | 84 | 194 | 849 |
| Module navigation | 13 | 81 | 1452 | 39 |
| KPI row | 13 | 129 | 1452 | 103 |
| Workspace | 13 | 244 | 1452 | 445 |
| Category strip | 13 | 244 | 560.5 | 40 |
| News feed | 13 | 293 | 560.5 | 395 |
| Article detail | 582.5 | 293 | 369.1 | 395 |
| Reaction chart | 960.6 | 244 | 298 | 445 |
| Economic calendar | 1267.6 | 244 | 197.4 | 445 |
| Lower analytics | 13 | 698 | 1452 | 194 |
| Footer | 13 | 897 | 1452 | 30 |

The mean absolute RGB pixel difference between reference and preview at the same dimensions is **26.50/255**. This is a whole-frame metric and includes small text, source marks, and content differences; it does not imply pixel identity. The side-by-side and overlay images are included in this directory.

## Browser checks

- Desktop screenshot at 1672 × 941: completed.
- Mobile viewport at 390 × 844: document width equals viewport width (390px), no horizontal overflow; full-page height 2882px.
- JavaScript page errors: 0.
- Interaction checks: high-impact filter (2 results), macro filter (2 results), search (1 result), calendar hide/show, 4H horizon state.

## Automated tests

- News Intelligence contract: 27/27 passed.
- Footprint UI contract: 17/17 passed.
- Liquidity Heatmap UI contract: 27/27 passed.
- Persian RTL tests: 8/8 passed.
- Workbench shell tests: 5/5 passed.
- Price Action workbench test: passed.
- ICT Analysis contracts: 36 passed.
- Volume Profile workbench integration and glass finish tests: passed.

## Important execution limitation

An attempt to start the Next.js application stopped before server startup because the unpacked `apps/web/node_modules` is incomplete and `openapi-typescript` is missing (`npm run contracts:generate`: command not found). Consequently, this review validates the local Chromium preview harness and the module's CSS/fixture interactions, **not** a live Next.js/React hydration session. Run `npm ci` successfully in `apps/web` and then `npm run dev` for final application-level validation. No external provider or live market/news data is used; data remains clearly marked synthetic/demo.
