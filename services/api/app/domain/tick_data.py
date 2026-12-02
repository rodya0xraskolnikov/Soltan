from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any


def _decimal_text(value: Decimal | None) -> str | None:
    if value is None:
        return None
    if value == 0:
        return "0"
    return format(value.normalize(), "f")


def canonical_mt5_tick_hash(
    *,
    symbol: str,
    broker_symbol: str,
    timestamp_utc: datetime,
    bid: Decimal | None,
    ask: Decimal | None,
    last: Decimal | None,
    volume: Decimal | None,
    volume_real: Decimal | None,
    flags: int,
) -> str:
    """Stable identity for a broker tick when the provider exposes no event ID."""
    if timestamp_utc.tzinfo is None or timestamp_utc.utcoffset() is None:
        raise ValueError("Tick timestamps must be timezone-aware")
    timestamp = timestamp_utc.astimezone(UTC).isoformat(timespec="milliseconds")
    canonical: dict[str, Any] = {
        "provider_id": "mt5_terminal",
        "symbol": symbol.strip().upper(),
        "broker_symbol": broker_symbol.strip(),
        "timestamp_utc": timestamp,
        "bid": _decimal_text(bid),
        "ask": _decimal_text(ask),
        "last": _decimal_text(last),
        "volume": _decimal_text(volume),
        "volume_real": _decimal_text(volume_real),
        "flags": int(flags),
    }
    serialized = json.dumps(canonical, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def mt5_tick_quality_flags(
    *,
    bid: Decimal | None,
    ask: Decimal | None,
    last: Decimal | None,
    volume: Decimal | None,
    volume_real: Decimal | None,
    timestamp_utc: datetime | None = None,
    received_at_utc: datetime | None = None,
    out_of_order: bool = False,
) -> list[str]:
    """Describe missing fields without fabricating values or inferring trade direction."""
    flags: list[str] = []
    if bid is None or ask is None:
        flags.append("BID_ASK_INCOMPLETE")
    if last is None:
        flags.append("LAST_PRICE_UNAVAILABLE")
    if timestamp_utc is not None and received_at_utc is not None:
        if timestamp_utc.astimezone(UTC) > received_at_utc.astimezone(UTC) + timedelta(seconds=5):
            flags.append("SOURCE_CLOCK_AHEAD")
    if out_of_order:
        flags.append("OUT_OF_ORDER_EVENT")
    if volume is None and volume_real is None:
        flags.append("VOLUME_FIELDS_UNAVAILABLE")
    elif (volume is None or volume == 0) and (volume_real is None or volume_real == 0):
        flags.append("NO_REPORTED_TRADE_VOLUME")
    return flags
