# ADR-011 — MT5 read-only live Quote and forming-bar stream

**Status:** Accepted  
**Date:** 2026-10-31

## Context

The earlier MT5 flow uploaded bounded immutable snapshots only. That supported historical charting and closed-bar forward tests but did not provide a continuously refreshed Quote/current candle to the browser.

## Decision

- The Windows-hosted MT5 Agent reads the configured terminal symbol using the MetaTrader5 Python package.
- It polls Quote/current forming bar on a configurable cadence (default 1 second) and publishes the current snapshot to the authenticated API.
- Closed-candle history is imported separately as immutable snapshots at a slower cadence (default 15 seconds, checked by the Agent after each poll).
- The API persists the latest Quote and broker-reported current candle per normalized symbol/timeframe and exposes authenticated `GET /api/v1/mt5/quotes/stream` SSE.
- The SSE stream recomputes freshness and emits `STALE` when the Agent stops publishing; DB sessions are closed before events are yielded.
- Snapshot rollover events are scoped to the active symbol/timeframe. The browser can move the selected chart to the new immutable snapshot while clearing results that belong to the prior dataset hash.
- Real Volume and Tick Volume remain distinct. The API resolves one Volume source for a complete immutable Dataset; the chart must not switch units while the user pans across historical windows.
- Agent credentials are API credentials only. The MT5 Agent does not expose account trading password to the application and has no order-submission method.

## Consequences

This is a broker-terminal Quote/current-bar stream, not an exchange consolidated feed, full tick history, market depth or order flow. A one-second polling cadence is not a guarantee of one-second broker tick latency. If the terminal, Windows host, API or browser is disconnected, the UI must display a stale/disconnected state; it must never continue to label the last seen quote as live.

## References

- https://www.mql5.com/en/docs/python_metatrader5/mt5copyratesfrompos_py
- https://www.mql5.com/en/docs/python_metatrader5/mt5symbolinfotick_py
