from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Protocol

from ..models import ClosedBar, InstrumentSpec, QuoteSnapshot, TickRecord, TerminalHealth


class MarketDataCapability(StrEnum):
    """Explicit read capabilities; unsupported capabilities are never inferred."""

    SYMBOL_DISCOVERY = "SYMBOL_DISCOVERY"
    INSTRUMENT_SPEC = "INSTRUMENT_SPEC"
    QUOTE_L1 = "QUOTE_L1"
    HISTORICAL_OHLC = "HISTORICAL_OHLC"
    HISTORICAL_TICKS = "HISTORICAL_TICKS"


class DataClassification(StrEnum):
    BROKER_REPORTED = "BROKER_REPORTED"
    EXCHANGE_REPORTED = "EXCHANGE_REPORTED"
    PROVIDER_AGGREGATED = "PROVIDER_AGGREGATED"
    ALGORITHMICALLY_CLASSIFIED = "ALGORITHMICALLY_CLASSIFIED"
    ESTIMATED = "ESTIMATED"
    SIMULATED = "SIMULATED"


@dataclass(frozen=True, slots=True)
class ProviderDescriptor:
    provider_id: str
    display_name: str
    classification: DataClassification
    capabilities: frozenset[MarketDataCapability]
    venue: str | None = None
    independently_verified: bool = False


class ReadOnlyMarketDataProvider(Protocol):
    """Structural contract implemented by read-only market-data adapters."""

    @property
    def descriptor(self) -> ProviderDescriptor: ...

    def health(self) -> TerminalHealth: ...

    def list_symbols(self, *, contains: str = "", limit: int = 200) -> list[dict[str, object]]: ...

    def instrument_spec(self, broker_symbol: str) -> InstrumentSpec: ...

    def quote(self, broker_symbol: str, timeframe: str = "M1") -> QuoteSnapshot: ...

    def closed_bars(self, broker_symbol: str, timeframe: str, count: int) -> list[ClosedBar]: ...

    def ticks_from(
        self, broker_symbol: str, date_from: datetime, count: int, *, flags: str = "ALL"
    ) -> list[TickRecord]: ...


MT5_READ_ONLY_DESCRIPTOR = ProviderDescriptor(
    provider_id="mt5_terminal",
    display_name="MetaTrader 5 terminal",
    classification=DataClassification.BROKER_REPORTED,
    capabilities=frozenset(
        {
            MarketDataCapability.SYMBOL_DISCOVERY,
            MarketDataCapability.INSTRUMENT_SPEC,
            MarketDataCapability.QUOTE_L1,
            MarketDataCapability.HISTORICAL_OHLC,
            MarketDataCapability.HISTORICAL_TICKS,
        }
    ),
    venue=None,
    independently_verified=False,
)
