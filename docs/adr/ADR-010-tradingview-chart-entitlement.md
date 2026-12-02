# ADR-010 — TradingView chart libraries and entitlement boundary

**Status:** Accepted  
**Date:** 2026-10-31

## Context

The product requires a TradingView-style market chart that consumes this application's MT5/history data and shows its own strategy/backtest marks. Lightweight Charts is a rendering library, not a market-data service or a drop-in replica of tradingview.com. TradingView's Advanced Charts / Trading Platform libraries are separate products with access and redistribution terms. TradingView's documentation also lists features not provided by those libraries, including Pine Script, Alerts, Strategy Tester and Bar Replay.

## Decision

- The default, bundled chart remains the application's own Lightweight Charts workbench and uses only the application's authenticated market-data API.
- The optional Advanced Charts adapter implements this application's Datafeed API contract (`onReady`, `resolveSymbol`, `getBars`, `subscribeBars`, `unsubscribeBars`, and `getMarks`) and consumes the same authenticated historical/live data.
- Official Advanced Charts files are not bundled or redistributed in this repository. The user must obtain access through TradingView's official process and place their authorized files under `apps/web/public/charting_library/`.
- The optional adapter is unavailable until the official library script is present. The UI must show a clear setup error and preserve the functional Quant Chart fallback.
- Advanced Charts is not represented as full tradingview.com parity. Pine Script runtime, Strategy Tester, Bar Replay and server-side TradingView services are not provided by the library.
- The current adapter only exposes the dataset's native timeframe. It does not invent/resample unsupported resolutions. The chart timezone is UTC; exact broker trading-session templates remain unverified until the MT5 agent captures a validated broker session calendar.

## Consequences

The application retains its own deterministic indicators, signals, backtesting and trade ledger. Advanced Charts is a licensed visual front end, not the source of price data or strategy outcomes. Pine/community scripts require a separately designed, sandboxed and validated JavaScript indicator API; arbitrary code execution is prohibited.

## References

- https://www.tradingview.com/charting-library-docs/latest/resources/Frequently-Asked-Questions/
- https://www.tradingview.com/charting-library-docs/latest/connecting_data/datafeed-api/required-methods/
- https://www.tradingview.com/charting-library-docs/latest/connecting_data/datafeed-api/datafeed-subscriptions/
