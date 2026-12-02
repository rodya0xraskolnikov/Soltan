from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.domain.tick_aggregation import TickPrice, TickPriceBasis, aggregate_ticks_to_candles
from app.domain.tick_data import canonical_mt5_tick_hash, mt5_tick_quality_flags


def test_last_price_ticks_aggregate_into_utc_candles_without_inventing_volume() -> None:
    start = datetime(2025, 1, 1, 10, 0, tzinfo=UTC)
    ticks = [
        TickPrice(start + timedelta(seconds=4), Decimal("10.0"), Decimal("10.2"), Decimal("10.1")),
        TickPrice(start + timedelta(seconds=8), Decimal("10.2"), Decimal("10.4"), Decimal("10.3")),
        TickPrice(start + timedelta(minutes=1, seconds=2), Decimal("10.3"), Decimal("10.5"), None),
    ]
    candles = aggregate_ticks_to_candles(ticks, timeframe="M1", price_basis=TickPriceBasis.LAST)

    assert len(candles) == 1
    assert candles[0].timestamp_utc == start
    assert candles[0].open == Decimal("10.1")
    assert candles[0].high == Decimal("10.3")
    assert candles[0].low == Decimal("10.1")
    assert candles[0].close == Decimal("10.3")
    assert candles[0].tick_count == 2
    assert candles[0].data_classification == "BROKER_REPORTED"
    assert not hasattr(candles[0], "volume")


def test_midpoint_candles_are_explicitly_estimated() -> None:
    start = datetime(2025, 1, 1, 10, 0, tzinfo=UTC)
    ticks = [
        TickPrice(start, Decimal("10.0"), Decimal("10.2"), None),
        TickPrice(start + timedelta(seconds=10), Decimal("10.2"), Decimal("10.4"), None),
    ]
    candles = aggregate_ticks_to_candles(ticks, timeframe="M1", price_basis=TickPriceBasis.MID)

    assert candles[0].open == Decimal("10.1")
    assert candles[0].close == Decimal("10.3")
    assert candles[0].data_classification == "ESTIMATED"


def test_candle_aggregation_rejects_unsupported_timeframes_and_naive_timestamps() -> None:
    with pytest.raises(ValueError, match="Unsupported timeframe"):
        aggregate_ticks_to_candles([], timeframe="M2")
    with pytest.raises(ValueError, match="timezone-aware"):
        aggregate_ticks_to_candles(
            [TickPrice(datetime(2025, 1, 1), Decimal("1"), Decimal("2"), Decimal("1.5"))],
            timeframe="M1",
        )


def test_tick_hash_is_stable_across_equivalent_decimal_formatting() -> None:
    timestamp = datetime(2025, 1, 1, tzinfo=UTC)
    first = canonical_mt5_tick_hash(
        symbol="xauusd", broker_symbol="XAUUSDm", timestamp_utc=timestamp,
        bid=Decimal("10.0"), ask=Decimal("10.20"), last=None,
        volume=Decimal("0.00"), volume_real=None, flags=134,
    )
    second = canonical_mt5_tick_hash(
        symbol="XAUUSD", broker_symbol="XAUUSDm", timestamp_utc=timestamp,
        bid=Decimal("10"), ask=Decimal("10.2"), last=None,
        volume=Decimal("0"), volume_real=None, flags=134,
    )
    assert first == second
    assert "LAST_PRICE_UNAVAILABLE" in mt5_tick_quality_flags(
        bid=Decimal("10"), ask=Decimal("10.2"), last=None,
        volume=Decimal("0"), volume_real=None,
    )


def test_tick_clock_ahead_is_flagged_without_mutating_the_source_timestamp() -> None:
    received_at = datetime(2025, 1, 1, 10, 0, tzinfo=UTC)
    source_time = received_at + timedelta(seconds=6)
    flags = mt5_tick_quality_flags(
        bid=Decimal("10"),
        ask=Decimal("10.2"),
        last=None,
        volume=None,
        volume_real=None,
        timestamp_utc=source_time,
        received_at_utc=received_at,
        out_of_order=True,
    )

    assert "SOURCE_CLOCK_AHEAD" in flags
    assert "OUT_OF_ORDER_EVENT" in flags
    assert "LAST_PRICE_UNAVAILABLE" in flags


def test_tick_aggregator_rejects_mixed_naive_and_aware_times_before_sorting() -> None:
    with pytest.raises(ValueError, match="timezone-aware"):
        aggregate_ticks_to_candles(
            [
                TickPrice(datetime(2025, 1, 1, tzinfo=UTC), Decimal("10"), Decimal("10.2"), Decimal("10.1")),
                TickPrice(datetime(2025, 1, 1, 0, 1), Decimal("10"), Decimal("10.2"), Decimal("10.1")),
            ],
            timeframe="M1",
        )


def test_canonical_tick_hash_rejects_naive_timestamp() -> None:
    with pytest.raises(ValueError, match="timezone-aware"):
        canonical_mt5_tick_hash(
            symbol="XAUUSD",
            broker_symbol="XAUUSDm",
            timestamp_utc=datetime(2025, 1, 1),
            bid=Decimal("10"),
            ask=Decimal("10.2"),
            last=None,
            volume=None,
            volume_real=None,
            flags=0,
        )
