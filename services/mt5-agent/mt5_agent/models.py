from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any


SUPPORTED_TIMEFRAMES = frozenset({"M1", "M5", "M15", "M30", "H1", "H4", "D1"})


@dataclass(frozen=True, slots=True)
class InstrumentSpec:
    contract_size_units_per_lot: Decimal | None
    point: Decimal | None
    tick_size: Decimal | None
    tick_value: Decimal | None
    digits: int | None
    currency_base: str | None
    currency_profit: str | None
    currency_margin: str | None

    def to_payload(self) -> dict[str, Any]:
        return {
            key: str(value) if isinstance(value, Decimal) else value
            for key, value in (
                ("contract_size_units_per_lot", self.contract_size_units_per_lot),
                ("point", self.point),
                ("tick_size", self.tick_size),
                ("tick_value", self.tick_value),
                ("digits", self.digits),
                ("currency_base", self.currency_base),
                ("currency_profit", self.currency_profit),
                ("currency_margin", self.currency_margin),
            )
        }


@dataclass(frozen=True, slots=True)
class ClosedBar:
    timestamp_utc: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    tick_volume: Decimal | None
    real_volume: Decimal | None
    spread: Decimal | None

    def to_payload(self) -> dict[str, Any]:
        return {
            "timestamp_utc": self.timestamp_utc.astimezone(UTC).isoformat(),
            "open": str(self.open),
            "high": str(self.high),
            "low": str(self.low),
            "close": str(self.close),
            "tick_volume": str(self.tick_volume) if self.tick_volume is not None else None,
            "real_volume": str(self.real_volume) if self.real_volume is not None else None,
            # MT5 reports spread in broker points, not price units.
            "spread": str(self.spread) if self.spread is not None else None,
            "is_closed": True,
        }


@dataclass(frozen=True, slots=True)
class TickRecord:
    """One broker-terminal tick; volume fields retain the terminal's own semantics."""

    timestamp_utc: datetime
    bid: Decimal | None
    ask: Decimal | None
    last: Decimal | None
    volume: Decimal | None
    volume_real: Decimal | None
    flags: int

    def to_payload(self) -> dict[str, Any]:
        return {
            "timestamp_utc": self.timestamp_utc.astimezone(UTC).isoformat(),
            "bid": str(self.bid) if self.bid is not None else None,
            "ask": str(self.ask) if self.ask is not None else None,
            "last": str(self.last) if self.last is not None else None,
            "volume": str(self.volume) if self.volume is not None else None,
            "volume_real": str(self.volume_real) if self.volume_real is not None else None,
            "flags": self.flags,
        }


@dataclass(frozen=True, slots=True)
class TerminalHealth:
    state: str
    connected: bool
    terminal_version: str | None

    def to_payload(self) -> dict[str, Any]:
        return {
            "state": self.state,
            "connected": self.connected,
            "terminal_version": self.terminal_version,
            "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
        }


@dataclass(frozen=True, slots=True)
class CurrentBar:
    timestamp_utc: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    tick_volume: int | None = None
    real_volume: int | None = None
    spread: int | None = None

    def to_payload(self) -> dict[str, Any]:
        return {
            "timestamp_utc": self.timestamp_utc.astimezone(UTC).isoformat(),
            "open": str(self.open),
            "high": str(self.high),
            "low": str(self.low),
            "close": str(self.close),
            "tick_volume": self.tick_volume,
            "real_volume": self.real_volume,
            "spread": self.spread,
            "is_closed": False,
        }


@dataclass(frozen=True, slots=True)
class QuoteSnapshot:
    state: str
    broker_symbol: str
    timestamp_utc: datetime | None
    bid: Decimal | None
    ask: Decimal | None
    last: Decimal | None
    spread_price: Decimal | None
    age_seconds: int | None = None
    current_bar: CurrentBar | None = None

    def to_payload(self) -> dict[str, Any]:
        return {
            "state": self.state,
            "broker_symbol": self.broker_symbol,
            "timestamp_utc": self.timestamp_utc.isoformat() if self.timestamp_utc else None,
            "bid": str(self.bid) if self.bid is not None else None,
            "ask": str(self.ask) if self.ask is not None else None,
            "last": str(self.last) if self.last is not None else None,
            "spread_price": str(self.spread_price) if self.spread_price is not None else None,
            "age_seconds": self.age_seconds,
            "current_bar": self.current_bar.to_payload() if self.current_bar else None,
            "warning": "Quote is read-only terminal data; API persistence and chart streaming are separate from order execution.",
        }
