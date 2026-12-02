# Live Trading Workspace — UI Implementation Notes

**Reference:** `QuantumTrade XAUUSD Live Trading Dashboard.png`  
**Status:** UI workflow implemented; live broker execution remains disabled by ADR-004.

## Implemented in this pass

- Added a dedicated `live-trading` page state to `QuantWorkbench` while keeping the Dashboard branch and domain modules intact.
- Reused the shared market header, global navigation, chart toolbar, Lightweight Charts renderer, indicator series, OHLC overlays, and chart drawing engine.
- Added an execution-focused workspace with Market, Limit, Stop, Stop Limit, and OCO draft types; Buy/Sell selection; lot entry and presets; SL/TP toggles; deviation and expiration controls.
- Added a trade-plan overlay for single-sided orders. Entry, Stop Loss, and Take Profit lines can be dragged vertically and adjusted with the keyboard; changes update the order draft. OCO hides the single-position overlay because it contains two independently configured trigger legs.
- Added order review with explicit draft details and Escape/backdrop dismissal. The final send control is disabled and does not call a broker.
- Added local browser persistence and restoration for the order draft and trade journal note. These are explicitly labeled local and are not synchronized to the API or MT5.
- Added Market Depth, positions, pending orders, execution history, account, and equity-curve states. They show unavailable/empty states because the current MT5 Agent is read-only and does not expose these data contracts.
- Updated the shared sidebar status card to distinguish live quote transport, imported MT5 market snapshot, API availability, and database availability. A historical snapshot is no longer described as a connected MT5 terminal.
- Added static acceptance contracts for the page and its safety boundaries.

## Execution and data boundaries

The current Release 1 architecture does not implement a live order endpoint, broker execution adapter, account snapshot API, account-currency conversion, server-side order preview/risk endpoint, order idempotency, broker acknowledgement reconciliation, or MT5 Level 2 feed. Accordingly:

- The page does not submit an order, including from the final preview dialog.
- A successful local draft save is not an order acknowledgement.
- Financial Risk, Risk/Equity, Risk/Reward, Required Margin, and account balances remain unavailable instead of being estimated in the browser or populated with screenshot values.
- Both the global market header and the order ticket require a fresh MT5 quote (connected feed, numeric positive Bid/Ask with Ask not below Bid, quote state available, age from zero through five seconds; order ticket also locks in Replay).
- Pending-order price direction is checked against the latest usable Bid/Ask where available. This is a client-side draft guard only, not broker validation.
- Broker lot limits, volume step, stop-level/freeze-level constraints, and expiration rules remain unverified because the current instrument contract response does not provide them.

These constraints follow `docs/adr/ADR-004-no-live-execution.md`, `docs/adr/ADR-006-windows-mt5-readonly-agent.md`, and `docs/phase-status.md`.

## Required work before guarded live execution

1. Add an authenticated broker adapter endpoint and explicit permission/opt-in model.
2. Add server-side order draft validation against current quote freshness, instrument precision, min/max lot and volume step, stops/freeze levels, session state, and trading permissions.
3. Add account-currency-aware server-side risk and margin previews from verified broker contract metadata.
4. Add risk gates, daily loss/exposure limits, emergency stop-new-orders control, and separate cancel/close-all permissions.
5. Add idempotency keys, order lifecycle persistence, audit records, broker acknowledgement handling, and post-timeout reconciliation (never blind retry).
6. Extend MT5 read contracts for account, positions, pending orders, deals/history, and Level 2 only where the broker supports them.
7. Test partial fills, reject, timeout, reconnect, unknown status, duplicate submissions, insufficient margin, stale feed, and risk blocks with a real integration environment.

## Verification

`python -m pytest scripts/quality/test_live_trading_ui.py` runs the static UI and safety contract checks. Frontend production build/typecheck require the exact web dependencies in `apps/web`; they must be run in the target development environment before release.
