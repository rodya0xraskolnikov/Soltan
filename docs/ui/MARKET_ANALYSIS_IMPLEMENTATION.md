# QuantumTrade Market Analysis

## Scope

The Market Analysis workspace is a dedicated terminal page inside the existing QuantumTrade shell. It reuses the global market header and sidebar, retains the existing page navigation, and hides only the chart-specific toolbar while the analysis page is active. All page styles are scoped under `.market-analysis-page` so they do not leak into Dashboard or Live Trading.

## Layout

At desktop reference size (1536 × 1024), the page follows the source design's high-density structure:

1. Page breadcrumb with Dashboard navigation and Market Analysis tab.
2. Eight analysis navigation tabs and layout actions; dataset selection and provenance controls are inside Workspace Settings to keep the reference header clean.
3. Five market overview KPI cards.
4. Multi-timeframe candles, market/volume profile, and key insights.
5. Order-flow analysis, correlation matrix, sentiment, and economic calendar.
6. Strategy performance and top strategies.

Tablet and mobile breakpoints reflow these same sections without removing the underlying data. The desktop row heights and column ratios are maintained through CSS Grid tokens in `apps/web/app/globals.css`.

## Data and calculation provenance

The page uses the existing typed frontend contracts (`Dataset`, `MarketBar`, `MarketBarsResponse`, `BacktestRun`, and `EquityPoint`). It does not inject the numeric values from the design screenshot.

- **Market bias / trend strength:** calculated from EMA(9), EMA(21), and ATR(14) derived from the selected dataset's OHLC bars. The displayed strength is an indicator proxy, not a calibrated probability or confidence score.
- **Volatility:** Wilder ATR(14), compared with the median of the latest 80 ATR observations.
- **Momentum:** share of rising closes in the recent observation window.
- **Volume profile:** distributes available real or tick volume evenly over the OHLC price bins touched by each candle. This is explicitly labelled an OHLC allocation proxy, not tick-level volume-at-price.
- **TPO:** counts each candle's OHLC range participation across the profile bins.
- **Order-flow tiles:** candle direction multiplied by bar volume (or equal candle counts where volume is absent). These are directional proxies, not exchange Bid/Ask delta or cumulative delta.
- **Footprint / imbalance:** shown as unavailable unless tick Bid/Ask or Level-2 data is connected.
- **Correlation:** Pearson correlation of close-to-close returns aligned on identical UTC timestamps. Matching datasets are required for each instrument and timeframe.
- **Strategy performance:** reads metrics from the most recent saved backtest run for the selected dataset. It does not synthesize an account-equity figure or a period aggregate. Top Strategies is scoped to the selected dataset and uses each strategy's latest saved result; its sparkline is built only from recorded runs for that same dataset.
- **Economic calendar:** remains an explicit disconnected state until a licensed event feed is integrated; users can open the external provider directly.

## Interactions

- The dataset selector inside Workspace Settings updates the existing global selected dataset.
- Timeframe buttons switch to matching datasets when available and remain disabled otherwise.
- Profile tabs switch between volume profile and TPO calculations.
- Order-flow tabs switch between available directional proxies and unavailable Level-2 views.
- Analysis tabs scroll to their related sections and update the selected tab state; Dashboard returns to the primary workspace.
- Provenance and methodology notes are opt-in so the default canvas preserves the density and clean hierarchy of the supplied reference.
- Save Layout persists the current tab, timeframe, profile, order-flow view, and provenance preference in browser local storage.
- The Top Strategies action opens a dialog listing saved backtest runs.

## Quality checks

Run from the repository root:

```bash
python scripts/quality/check_market_analysis.py
python scripts/quality/check_reference_dashboard.py
python scripts/quality/check_phase2_design_system.py
python scripts/quality/check_frontend_build_contracts.py
```

The Market Analysis check verifies page integration, required panels/tabs, responsive breakpoints, data provenance, and the absence of screenshot-specific placeholder values. A full Next.js production build and ESLint run should also be performed in an environment with the exact locked npm dependencies installed.
