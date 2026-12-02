# MetaTrader 5 Integration Architecture

**وضعیت سند:** Read-only agent and snapshot/quote paths exist; account sync and execution are not implemented  
**تاریخ مبنا:** 2026-11-06  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 11. Risk & Execution Architecture

### 11.1 Risk as an independent boundary

Strategy code cannot override risk policy. Pre-trade checks execute server-side and return a structured immutable decision:

- `ALLOW`, `WARN`, or `BLOCK`
- reason codes and policy version
- quote age and market-data quality
- instrument specification version
- requested vs rounded volume
- monetary risk and account-currency conversion evidence
- estimated margin and free margin (broker-derived where available)
- spread/slippage/news/session restrictions

Use `Decimal` for monetary calculations. Avoid a generic `distance × lot` shortcut; use validated contract specifications and broker-side calculation/checks where available.

### 11.2 Execution state machine

```text
DRAFT
  → VALIDATED
  → RISK_APPROVED
  → PREVIEWED
  → USER_CONFIRMED
  → SUBMITTED
  → ACKNOWLEDGED
  → PARTIALLY_FILLED → FILLED
  ├─ REJECTED
  ├─ CANCELLED
  ├─ EXPIRED
  └─ UNKNOWN → RECONCILIATION_REQUIRED
```

HTTP 200/202 is not proof of fill. Broker result and subsequent order/deal/position queries must determine final state.

### 11.3 Idempotency and reconciliation

Every command carries a client-generated idempotency key scoped to user/account. Repeating the same key and identical payload returns the prior command result; same key with changed payload is rejected. On timeout/unknown, query broker by stable identifier/comment/magic and reconcile before any retry.

### 11.4 Separate execution agent

Do not add trading methods to the current read-only agent. When Phase 20 is approved, introduce a distinct Windows Execution Agent with:

- minimal broker permissions and account allow-list
- signed/authenticated requests from API
- `order_check`/contract checks before `order_send`
- request IDs, magic number, idempotency and audit
- broker order/deal/position synchronization
- deny-by-default mode and remote kill switch
- no secrets or terminal passwords in the browser/API logs

### 11.5 Kill switch semantics

Separate controls:

1. Stop new submissions.
2. Cancel pending orders.
3. Close positions.

Closing positions is a separate high-impact operation with explicit summary and confirmation; it must not be bundled silently with disconnect behavior. Feed failure blocks new entries; it does not automatically liquidate positions unless a separately reviewed policy explicitly requires that action.

---

## 12. Implemented Windows Agent and current API contract

The current Agent is a Windows-hosted, read-only adapter implemented under `services/mt5-agent/`. It communicates with the locally installed MetaTrader 5 terminal through the official Python package and a deliberately narrow gateway. Its currently exposed terminal calls are limited to:

- `initialize`, `shutdown`, `terminal_info`, `version`
- `symbols_get`, `symbol_info`, `symbol_info_tick`
- `copy_rates_from_pos` (closed/forming bars according to explicit position)
- `copy_ticks_from` (bounded historical ticks, maximum 5,000 per request; `ALL`/`INFO`/`TRADE`)

There is no account-order placement method and no `order_send` call in this Agent. The API container does not import the Windows-only `MetaTrader5` package. This separation is intentional: the API may run in Linux/Docker while the Agent runs next to the actual Windows terminal.

### 12.1 Authentication and snapshot ingestion

The Agent authenticates to the API using a dedicated application user, a session cookie and CSRF protection. A separate `analyst` role is preferred over reusing the owner account. The password is an API credential, not the broker/terminal password. Credentials must not be written into repository files, command history, logs or scheduled-task definitions.

The bounded snapshot endpoint is `POST /api/v1/mt5/snapshots`. It imports validated completed candles into an immutable Dataset. A matching snapshot with identical content and metadata is reused rather than duplicated. Provenance remains `USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED`; the API does not cryptographically attest the remote terminal or broker.

The Agent reads bars using `copy_rates_from_pos(symbol, timeframe, 1, count)`. Starting at position 1 excludes the currently forming candle from the immutable historical snapshot. Timestamps are normalized to UTC and bars are ordered oldest-to-newest. Duplicate timestamps, invalid OHLC, non-positive prices and negative volume are rejected. `tick_volume` and `real_volume` remain distinct. The MT5 `spread` field is in broker points, not price units, and its unit is retained in metadata.

### 12.2 Quote/current-bar streaming

ADR-011 adds a separate authenticated publish path for the current broker Quote and the forming candle. The Agent polls this data at a configurable cadence (default 1 second). Closed-bar snapshots are uploaded separately at a slower cadence (default 15 seconds, checked by the Agent after each poll). The API persists the latest broker-reported Quote/current candle and exposes authenticated `GET /api/v1/mt5/quotes/stream` using SSE. The stream recalculates freshness and emits `STALE` when publishing stops.

This is a broker-terminal Quote/current-bar stream. It is not a consolidated exchange feed, complete tick archive, L2/L3 order book, or proof that the entire MT5 terminal remains connected. The snapshot status endpoint reports the most recent imported snapshot and explicitly does not independently probe current terminal connectivity (`NOT_PROBED_BY_API`). A stored historical snapshot must never be displayed as a live connection or fresh price.


### 12.3 Historical tick acquisition (Phase 2, partial)

The Agent now exposes a bounded `ticks` CLI operation backed by `copy_ticks_from`. It requires an explicit timezone-aware UTC start, preserves millisecond timestamps and raw MT5 volume/flags, and sends batches through the authenticated `POST /api/v1/mt5/ticks` endpoint. The API stores observations in append-only `market_ticks` (Alembic migration `0009`) and exposes `GET /api/v1/market/ticks` plus bounded `GET /api/v1/market/ticks/candles`. Composite hash deduplication is atomic; it is not a provider-native tick ID. `MID` aggregation is estimated, tick counts are not traded volume, and no aggressor side is inferred. Details are recorded in [ADR-013](../adr/ADR-013-mt5-historical-tick-acquisition.md).

This is a manual/bounded historical pull, not a continuous tick streamer, incremental watermark service or independently validated broker feed.

### 12.4 Current missing capabilities and operational gates

The current implementation does not provide:

- account balance/equity/margin/free-margin synchronization;
- broker open-position, pending-order, deal or execution-history synchronization;
- order placement, cancellation, modification, close or partial close;
- a live execution agent, broker idempotency or order reconciliation;
- persistent incremental history watermarks, scheduled pull/recovery jobs, continuous tick streaming or a production retention/partition policy;
- L2/L3 depth, footprint or provider-verified aggressor-side trade feed.

Before relying on the Agent, a Windows host with a supported MT5 terminal and a real broker session must be tested. The user must verify the exact broker symbol (including suffixes), contract metadata, quote age and timezone. API/PostgreSQL/Compose integration and a continuous-feed recovery test also remain external acceptance gates. The implementation and setup procedure are recorded in [`../mt5-setup.md`](../mt5-setup.md), [`ADR-006`](../adr/ADR-006-windows-mt5-readonly-agent.md) and [`ADR-011`](../adr/ADR-011-mt5-live-quote-and-bar-stream.md).
