# ADR-013: Bounded, immutable MT5 historical tick acquisition

- **Status:** Accepted
- **Date:** 2026-11-06
- **Decision owners:** Data Engineering / MT5 Integration

## Context

The application already ingests immutable CSV/OHLC datasets and read-only MT5 closed-bar snapshots/current quotes. Quantitative analysis needs timestamped tick observations, but the current terminal adapter does not expose an exchange-wide XAUUSD tape, verified aggressor side, L2 depth or order execution.

MetaTrader exposes historical tick-copy operations through its terminal API. The adapter can retrieve broker-terminal observations with millisecond timestamps, Bid/Ask/Last fields, volume fields and raw tick flags. Broker terminal history is bounded by what the local terminal/provider makes available.

## Decision

1. Add a read-only `HISTORICAL_TICKS` capability to the MT5 provider descriptor.
2. Retrieve historical ticks through a bounded CLI operation, maximum 5,000 records per request, with an explicit timezone-aware UTC start and explicit `ALL`/`INFO`/`TRADE` flags.
3. Persist raw observations in a dedicated `market_ticks` table using Decimal columns, provider and broker symbol, terminal version, raw flags, event time and receipt time.
4. Classify all current MT5 tick observations as `BROKER_REPORTED` and keep `independently_verified=false` until real terminal/broker validation is performed.
5. Deduplicate with a stable composite SHA-256 because this adapter has no provider-native event ID. The hash includes millisecond timestamp and every persisted value. Conflicts are ignored atomically through database-native upsert semantics.
6. Protect tick history from UPDATE/DELETE at the database level; additionally block PostgreSQL TRUNCATE. Corrections must be represented by a separate future reconciliation/revision record, not by mutating raw observations.
7. Expose authenticated ingest, query and bounded aggregation endpoints. Keep aggregation free of inferred volume and aggressor side. MID-based candles are `ESTIMATED`.
8. Preserve source clock and batch ordering anomalies as quality flags; do not silently rewrite source timestamps.

## Consequences

- Historical tick data can be retained and queried independently from OHLC snapshots and latest quotes.
- API retries are safe against duplicate insertion for the documented composite event identity.
- Raw broker provenance, original volume fields and timestamps remain visible to downstream consumers.
- Same-millisecond identical records may collapse as duplicates; this is an explicit limitation of composite deduplication without a provider event ID.
- This is a bounded historical pull, not a continuous tick stream or a generalized multi-provider ingestion service.
- It does not establish a consolidated XAUUSD spot tape, exchange-reported volume, aggressor side, L2 depth or order execution.

## Acceptance evidence

- Unit/integration tests validate UTC handling, timestamp milliseconds, zero-price normalization, crossed-market rejection, max batch size, deterministic hashes, duplicate handling, chronological retrieval, MID classification, source clock skew and append-only migrations.
- Real Windows MT5 terminal and broker verification remains an external release gate.
