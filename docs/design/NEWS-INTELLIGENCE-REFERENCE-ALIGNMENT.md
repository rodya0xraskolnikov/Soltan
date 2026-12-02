# News Intelligence — Reference Alignment Update

## Goal

Align the News Intelligence workspace with the supplied 1648×928 QuantumTrade reference image while retaining the existing shared application header and right-hand terminal sidebar.

## Layout contract

- Shared terminal header and sidebar remain owned by `QuantWorkbench` / `TerminalSidebar`.
- Module navigation is a compact 40px row below the shared header.
- Four KPI cards form one equal-width row.
- The main workspace is split into two macro columns:
  - Left 1.86fr: category filter row above News Feed (1.55fr) and selected-news analysis (1fr).
  - Right 1fr: price-reaction chart (1.48fr) and economic calendar (0.98fr), both spanning the full workspace height.
- Four analytics panels form the bottom row; the News Sources panel is deliberately narrower.
- Desktop geometry is tuned for a 1648×928 viewport; breakpoints collapse the macro columns and then the analytics grid for smaller screens.

## Code quality

- News state and filtering remain in the React page component.
- Shared shell is not duplicated in the module.
- All market/news values remain synthetic fixtures and retain visible demo labeling.
- Existing search, category filters, macro-only/high-impact filters, CSV export, selected-story analysis, chart horizon, and calendar visibility controls are preserved.

## Validation

- `news-intelligence-ui-contract-smoke.cjs`: 27/27 passed.
- Persian RTL contract: passed.
- Typography contract: passed.
- TSX transpile/syntax diagnostics: 0.
- Full Next.js build and live React browser rendering are not claimed: dependencies are not installed in this environment and Chromium navigation is blocked by the execution environment.

## Preview

Open `docs/preview/news-intelligence-browser-preview.html` using the documented local HTTP server. It is a static browser harness for visual layout review, not a substitute for the React/Next.js runtime.
