from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from enum import StrEnum
from typing import Iterable


TIMEFRAME_MINUTES: dict[str, int] = {
    "M1": 1,
    "M5": 5,
    "M15": 15,
    "M30": 30,
    "H1": 60,
    "H4": 240,
    "D1": 1440,
}


class TickPriceBasis(StrEnum):
    LAST = "LAST"
    BID = "BID"
    ASK = "ASK"
    MID = "MID"


@dataclass(frozen=True, slots=True)
class TickPrice:
    timestamp_utc: datetime
    bid: Decimal | None
    ask: Decimal | None
    last: Decimal | None


@dataclass(frozen=True, slots=True)
class AggregatedCandle:
    timestamp_utc: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    tick_count: int
    timeframe: str
    price_basis: TickPriceBasis
    data_classification: str


def _price_for(tick: TickPrice, basis: TickPriceBasis) -> Decimal | None:
    if basis is TickPriceBasis.LAST:
        return tick.last if tick.last is not None and tick.last > 0 else None
    if basis is TickPriceBasis.BID:
        return tick.bid if tick.bid is not None and tick.bid > 0 else None
    if basis is TickPriceBasis.ASK:
        return tick.ask if tick.ask is not None and tick.ask > 0 else None
    if tick.bid is None or tick.ask is None or tick.bid <= 0 or tick.ask <= 0 or tick.ask < tick.bid:
        return None
    return (tick.bid + tick.ask) / Decimal("2")


def aggregate_ticks_to_candles(
    ticks: Iterable[TickPrice],
    *,
    timeframe: str,
    price_basis: TickPriceBasis = TickPriceBasis.LAST,
) -> list[AggregatedCandle]:
    """Aggregate a selected tick price stream into UTC candles.

    MID candles are explicitly ESTIMATED because a bid/ask midpoint is not a traded price.
    No tick/real volume is converted to traded volume by this function.
    """
    minutes = TIMEFRAME_MINUTES.get(timeframe)
    if minutes is None:
        raise ValueError(f"Unsupported timeframe: {timeframe}")

    width_seconds = minutes * 60
    buckets: dict[datetime, list[Decimal]] = {}
    materialized_ticks = list(ticks)
    for tick in materialized_ticks:
        if tick.timestamp_utc.tzinfo is None or tick.timestamp_utc.utcoffset() is None:
            raise ValueError("Tick timestamps must be timezone-aware")

    ordered_ticks = sorted(materialized_ticks, key=lambda item: item.timestamp_utc.astimezone(UTC))
    for tick in ordered_ticks:
        timestamp = tick.timestamp_utc.astimezone(UTC)
        epoch = int(timestamp.timestamp())
        bucket_epoch = epoch - (epoch % width_seconds)
        bucket_start = datetime.fromtimestamp(bucket_epoch, UTC)
        price = _price_for(tick, price_basis)
        if price is None:
            continue
        buckets.setdefault(bucket_start, []).append(price)

    classification = "ESTIMATED" if price_basis is TickPriceBasis.MID else "BROKER_REPORTED"
    return [
        AggregatedCandle(
            timestamp_utc=bucket_start,
            open=prices[0],
            high=max(prices),
            low=min(prices),
            close=prices[-1],
            tick_count=len(prices),
            timeframe=timeframe,
            price_basis=price_basis,
            data_classification=classification,
        )
        for bucket_start, prices in sorted(buckets.items())
    ]
