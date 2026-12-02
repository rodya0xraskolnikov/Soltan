# Market Data Pipeline & Event Model

**وضعیت سند:** CSV, immutable datasets, MT5 snapshot/quote/SSE and bounded historical tick acquisition exist; generalized providers remain incomplete  
**تاریخ مبنا:** 2026-11-06  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 6. Data Provider & Acquisition Architecture

### 6.1 Provider contracts

Define explicit protocols and capability declarations:

```python
class MarketDataProvider(Protocol):
    capabilities: ProviderCapabilities
    async def list_instruments(self) -> list[ProviderInstrument]: ...
    async def get_quote(self, symbol: ProviderSymbol) -> ProviderQuote | None: ...
    async def get_bars(self, request: BarsRequest) -> BarsBatch: ...
    async def stream_quotes(self, request: QuoteSubscription) -> AsyncIterator[ProviderQuoteEvent]: ...
    async def get_market_depth(self, symbol: ProviderSymbol) -> MarketDepthSnapshot | None: ...

class NewsProvider(Protocol): ...
class EconomicCalendarProvider(Protocol): ...
class HistoricalDataProvider(Protocol): ...

# Kept separate from market-data read permissions.
class TradingExecutionProvider(Protocol): ...
```

Capabilities must be explicit: `QUOTE_L1`, `TICKS`, `OHLC`, `REAL_VOLUME`, `TICK_VOLUME`, `TRADES_WITH_AGGRESSOR`, `MARKET_DEPTH_L2`, `ACCOUNT_READ`, `ORDER_PREVIEW`, `ORDER_SUBMIT`, `ORDER_MODIFY`, `ORDER_CANCEL`, `POSITION_CLOSE`.

Do not assume every provider supports every capability.

### 6.2 Canonical data envelope

Each normalized observation/event should carry:

- `event_id`, `schema_version`, `event_type`
- `instrument_id`, `provider_id`, `provider_symbol`, `venue`
- `event_time_utc`, `received_at_utc`, optional `sequence`
- `data_classification`: `EXCHANGE_REPORTED`, `BROKER_REPORTED`, `PROVIDER_AGGREGATED`, `ALGORITHMICALLY_CLASSIFIED`, `ESTIMATED`, `SIMULATED`
- `quality_state`, `quality_flags`, `source_reliability`
- `payload`, `correlation_id`, `trace_id`

Use aware UTC timestamps everywhere in storage. Preserve provider/local timestamp and timezone metadata for audit. Deduplication must use stable provider event IDs where available; otherwise use a documented composite key and retain uncertainty.

### 6.3 Pipeline

```text
Provider Adapter
  → Raw Capture / bounded batch
  → Schema Validation
  → Symbol & Contract Normalization
  → UTC / Clock-Skew Normalization
  → Deduplication + Ordering
  → OHLC / Tick / Depth Quality Checks
  → Provenance Classification
  → Canonical Market Event
      ├─ immutable historical store
      ├─ latest quote / forming bar cache
      ├─ analytical consumers
      └─ authenticated client stream
```

Separate the immutable historical bars from the current forming candle and latest quote. Never rewrite closed history silently. Corrections must create an auditable revision/reconciliation event.

### 6.4 Initial provider policy

- **Spot XAUUSD:** MT5 broker feed is the first practical adapter already in the repo; broker identity, suffix and actual feed behavior still need live verification.
- **GC/MGC:** use a licensed CME data source when required; store them as independent instruments and never relabel their volume as spot volume.
- **Macro series:** FRED can be evaluated for public macro time series, with a registered API key, required attribution and per-series rights checks.
- **News/calendar:** choose a provider after rights, retention, redistribution, timestamp, revision and cost review. Do not scrape/repackage Forex Factory while its ingestion ADR remains license-blocked.
- **Depth:** MT5 may expose broker-specific market depth when the broker/terminal supports it; this must be detected by capability, not assumed.
- **Options/GEX:** remain disabled until a relevant gold-options source, contract mapping and license exist.

---

## 7. Real-Time & Event Architecture

### 7.1 Event envelope

```json
{
  "event_id": "uuid",
  "event_type": "PRICE_UPDATE",
  "schema_version": 1,
  "occurred_at": "UTC ISO-8601",
  "received_at": "UTC ISO-8601",
  "source": {"provider_id": "...", "venue": "..."},
  "instrument_id": "...",
  "sequence": 12345,
  "correlation_id": "...",
  "payload": {}
}
```

### 7.2 Delivery guarantees

- Market quote updates may be latest-value/coalesced for display; they are not a durable trading ledger.
- Order/risk/audit events must be durable, ordered by aggregate, and idempotently processed.
- Use an outbox pattern for state-changing commands; consumers record processed event IDs.
- Reconnect must return the last acknowledged sequence or trigger a full state reconciliation when gaps cannot be replayed.

### 7.3 Transport

- Keep existing authenticated SSE quote stream during compatibility work.
- Add a versioned WebSocket gateway for multiple topics (quotes, bar updates, signals, positions, order lifecycle) only after event schemas and authorization are stable.
- Browser stream disconnect or stale updates must visibly transition state; last-seen price must not remain labeled `LIVE`.
- Redis Streams/PubSub is a later implementation option for multi-process fanout; it is not a Phase 0/1 prerequisite.

---

## 8. Implemented acquisition path — Phase 2 (bounded MT5 historical ticks)

This section records executable behavior added in Phase 2; it does not imply that the generalized provider/event architecture above is complete.

### 8.1 MT5 provider capability declaration

`services/mt5-agent/mt5_agent/providers/contracts.py` defines the read-only provider descriptor. The current MT5 terminal adapter declares only symbol discovery, instrument specifications, L1 quote, historical OHLC and historical ticks. It does **not** declare L2 depth, account access or order execution. The descriptor is marked `independently_verified = false`; broker/venue provenance remains terminal-reported until a real terminal and broker are independently validated.

### 8.2 Bounded tick acquisition

The Windows MT5 Agent uses MetaTrader5 `copy_ticks_from` through the gateway abstraction. `ticks_from()` requires a timezone-aware start time, converts it to UTC, accepts only `ALL`, `INFO` or `TRADE`, and caps each request at 5,000 ticks. Millisecond timestamps (`time_msc`) are preserved. Zero Bid/Ask/Last values are normalized to missing; crossed quotes and invalid timestamps are rejected; empty heartbeat records are skipped. `volume`, `volume_real` and raw MT5 `flags` are preserved. Aggressor side is not inferred.

The CLI command is a bounded historical batch operation, not a perpetual tick streamer:

```bash
python -m mt5_agent.cli ticks \\
  --symbol XAUUSD \\
  --broker-symbol <EXACT_MT5_SYMBOL> \\
  --from-utc 2026-11-06T08:00:00Z \\
  --count 1000 \\
  --flags ALL
```

Use `--dry-run` to inspect a bounded batch without submitting it. The terminal history available to this operation depends on broker terminal history and the installed terminal's available ticks. Official MetaTrader documentation requires UTC-aware datetimes and describes the fields returned by the tick-copy functions; these are broker-terminal observations, not a consolidated global spot tape.

### 8.3 Persistence and API contract

Migration `0009_mt5_market_ticks` creates `market_ticks` with:

- provider and broker symbol, terminal version, event hash and UTC event/receipt timestamps;
- numeric Bid, Ask, Last, `volume`, `volume_real`, raw flags and quality flags;
- `BROKER_REPORTED` classification enforced by a database check constraint;
- a unique provider/symbol/event-hash key for idempotent inserts;
- symbol/time and provider/symbol/broker/time indexes;
- database-level append-only protection (SQLite UPDATE/DELETE triggers; PostgreSQL UPDATE/DELETE/TRUNCATE triggers).

The canonical event hash is a documented composite identity because MT5 does not expose a stable unique event ID in this adapter. Identical same-millisecond observations with the same values/flags are treated as duplicates. This limitation is retained rather than pretending that the hash is a provider-native event identifier.

Authenticated API routes:

- `POST /api/v1/mt5/ticks` — owner/analyst bounded batch ingest, maximum 5,000;
- `GET /api/v1/market/ticks` — time-bounded chronological retrieval, maximum 5,000 per response;
- `GET /api/v1/market/ticks/candles` — bounded server-side aggregation, maximum 20,000 source ticks per request.

Batch ingestion uses dialect-native `ON CONFLICT DO NOTHING` on SQLite/PostgreSQL, so retries do not duplicate stored records. Audit events record received/inserted/duplicate/out-of-order counts, provider and time bounds. Missing Bid/Ask/Last, absent volume and source-clock-ahead/out-of-order conditions are retained as quality flags.

### 8.4 Tick-derived candles and semantics

Tick candle aggregation supports M1, M5, M15, M30, H1, H4 and D1, using UTC buckets. The caller must select `LAST`, `BID`, `ASK` or `MID` as the price basis. `MID` is always classified `ESTIMATED`; other bases are `BROKER_REPORTED`. The aggregator emits OHLC and a count of usable price ticks. It deliberately does not manufacture traded volume from tick count, does not reinterpret MT5 volume fields as exchange volume and does not infer aggressor side.

### 8.5 Current Phase 2 limits

The Phase 2 implementation is **PARTIAL**, not a complete Data Acquisition Engine. The following remain open: real Windows MT5/broker verification, automated incremental polling/watermark recovery, continuous tick streaming, generic provider adapters beyond the MT5 terminal, licensed GC/MGC/CME ingestion, cross-provider clock/price reconciliation, partition/retention policy, object storage for large tick archives, and versioned multi-topic WebSocket fanout. Existing authenticated SSE remains the quote transport. Order execution, Account Sync, L2/DOM and exchange-wide XAUUSD volume remain out of scope.
