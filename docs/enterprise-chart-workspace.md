# Enterprise chart workspace

## Data contract and source

The app uses `@mathieuc/tradingview` from the `Mathieu2301/TradingView-API` repository for community/unofficial candle snapshots. The server endpoint `/api/tradingview/candles` accepts:

- `symbol`: exchange-qualified symbol such as `OANDA:XAUUSD` or `FX:EURUSD`.
- `timeframe`: one of `1`, `5`, `15`, `30`, `60`, `240`, `D`.
- `count`: an integer from 100 through 2,000.

Use **TradingView · Market Data → دریافت و ساخت Dataset** to persist the returned candles as a Dataset. The newest returned bar is marked unclosed/unknown for conservative closed-bar backtesting. The watchlist polls five symbols every 60 seconds and displays each last candle time and per-symbol errors. The community API is not an official TradingView chart UI, a guaranteed realtime feed, or a broker-grade execution feed; verify source permission, coverage, freshness and market data licensing independently.

## Chart controls

- **Chart focus** hides the dashboard and non-chart workbench sections and docks the full chart to the viewport. Use **بازگشت به محیط کامل** to exit.
- Drag the lower horizontal separator to change chart height. Drag the lower-right corner to change width and height together. Keyboard users can focus the separators and use arrow keys; `Home`/`End` restore bounds.
- Width and height are persisted in browser local storage (`xau-quant-chart-layout:v1`). The overview dashboard has a layout cycle (`standard` / `wide` / `rail-left`) that moves the market rail to the other side or below the analysis column. Its preference is stored separately.
- Indicators are computed from the active Dataset. Select no more than 10 indicators per API request. Chart zoom, pan and visible-range changes use Lightweight Charts interactions.

## Drawing and risk/reward tools

The chart includes cursor, horizontal line, vertical line, trendline, ray, arrow, rectangle, ellipse, Fibonacci retracement, manual Long, manual Short, price/percentage measurement, text note and eraser. Long/Short placement uses three clicks in this order: Entry, Stop, Target. The stop and target must be on the correct side of Entry. A manual position displays separate reward/risk areas, entry/stop/target levels and R:R. Drawings are persisted per Dataset, can be undone/cleared, and can be exported to JSON. Double-click some drawing annotations to remove them; the eraser is the general removal tool.

## Strategy overlays

Use **نمایش همه سبک‌ها روی چارت** to calculate independent historical signals for all 12 implemented individual strategy types plus `STRATEGY_MIX` (an ensemble with a documented set of eight components, requiring two confirmations). Each strategy layer has its own visibility toggle. Signal markers are historical research signals, not live orders.

An optional **R:R** toggle per strategy displays its latest in-range signal as a data-derived ATR plan. Stop distance is the selected ATR multiple; target distance is Stop distance multiplied by the selected R:R target. These are *analytical projections*, not the strategy engine's actual stop/target and not broker orders. To use the engine's actual trade outcomes, inspect the backtest trade list and chart entry/exit markers; the current public trade response does not include a standalone historical stop/target field for every strategy trade.

## Scope of TradingView parity

This project uses Lightweight Charts as its drawing/rendering engine and the requested community repository as a data/API source. It implements a practical subset of common drawing/risk tools, indicators, strategy markers and workspace controls. It does **not** bundle TradingView's proprietary Advanced Charts / Trading Platform package or claim 100% parity with every proprietary TradingView drawing tool, indicator, alert, broker, order ticket or layout feature. Those packages require separate official access/licensing; a community candle API does not grant access to them. Order execution is not triggered by chart drawing or by strategy signal calculation.
