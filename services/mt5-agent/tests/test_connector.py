from __future__ import annotations

import time
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from mt5_agent.connector import Mt5ReadOnlyConnector
from mt5_agent.errors import Mt5AgentError


class FakeGateway:
    def __init__(self, *, initialize_results=None, rates=None, symbol_info=None, tick=None, ticks=None):
        self.initialize_results = list(initialize_results or [True])
        self.rates = rates if rates is not None else [
            {"time": 1_735_689_660, "open": 10.0, "high": 11.0, "low": 9.0, "close": 10.5, "tick_volume": 30, "real_volume": 0, "spread": 14},
            {"time": 1_735_689_600, "open": 9.5, "high": 10.2, "low": 9.0, "close": 10.0, "tick_volume": 20, "real_volume": 0, "spread": 12},
        ]
        self._symbols = [
            {"name": "XAUUSDm", "visible": True},
            {"name": "EURUSD", "visible": False},
            {"name": "BTCUSD.pro", "visible": True},
        ]
        self._symbol_info = symbol_info if symbol_info is not None else {
            "trade_contract_size": 100,
            "point": 0.01,
            "trade_tick_size": 0.01,
            "trade_tick_value": 1.0,
            "digits": 2,
            "currency_base": "XAU",
            "currency_profit": "USD",
            "currency_margin": "USD",
        }
        self._ticks = ticks if ticks is not None else []
        self._tick = tick if tick is not None else {
            "time_msc": int(time.time() * 1000),
            "bid": 10.0,
            "ask": 10.2,
            "last": 10.1,
        }
        self.calls = []
        self.shutdown_calls = 0

    def initialize(self, terminal_path):
        self.calls.append(("initialize", terminal_path))
        if self.initialize_results:
            return self.initialize_results.pop(0)
        return False

    def shutdown(self):
        self.shutdown_calls += 1

    def last_error(self):
        return (10004, "fake connection error")

    def terminal_info(self):
        return {"connected": True, "login": 123456789, "server": "private-server-name"}

    def version(self):
        return (500, 1234, "test-build")

    def symbol_info(self, symbol):
        self.calls.append(("symbol_info", symbol))
        return self._symbol_info

    def symbols_get(self, group=None):
        self.calls.append(("symbols_get", group))
        return self._symbols

    def symbol_info_tick(self, symbol):
        self.calls.append(("symbol_info_tick", symbol))
        return self._tick

    def copy_rates_from_pos(self, symbol, timeframe, start_pos, count):
        self.calls.append(("copy_rates_from_pos", symbol, timeframe, start_pos, count))
        return self.rates

    def copy_ticks_from(self, symbol, date_from, count, flags):
        self.calls.append(("copy_ticks_from", symbol, date_from, count, flags))
        return self._ticks

    def tick_flags_constant(self, flags):
        return {"ALL": 0, "INFO": 1, "TRADE": 2}[flags]

    def timeframe_constant(self, timeframe):
        return {"M1": 1, "M5": 5, "M15": 15, "M30": 30, "H1": 60, "H4": 240, "D1": 1440}[timeframe]


def test_connector_reads_closed_bars_in_ascending_utc_order_and_never_requests_current_bar() -> None:
    gateway = FakeGateway()
    with Mt5ReadOnlyConnector(gateway, sleep=lambda _: None) as connector:
        bars = connector.closed_bars("XAUUSDm", "M1", 2)

    assert [bar.timestamp_utc for bar in bars] == sorted(bar.timestamp_utc for bar in bars)
    assert all(bar.timestamp_utc.tzinfo == UTC for bar in bars)
    assert str(bars[0].open) == "9.5"
    assert gateway.calls[-1] == ("copy_rates_from_pos", "XAUUSDm", 1, 1, 2)
    assert gateway.shutdown_calls == 1


def test_connector_never_exposes_account_identity_in_health_payload() -> None:
    gateway = FakeGateway()
    with Mt5ReadOnlyConnector(gateway) as connector:
        payload = connector.health().to_payload()
    serialized = str(payload)
    assert payload["state"] == "CONNECTED"
    assert "login" not in serialized
    assert "private-server-name" not in serialized
    assert payload["order_execution"] == "NOT_IMPLEMENTED_READ_ONLY_AGENT"


def test_connector_validates_instrument_spec_without_filling_unknown_values() -> None:
    gateway = FakeGateway(symbol_info={"trade_contract_size": 100, "point": 0.01, "trade_tick_size": None, "trade_tick_value": None})
    with Mt5ReadOnlyConnector(gateway) as connector:
        spec = connector.instrument_spec("XAUUSDm")
    assert str(spec.contract_size_units_per_lot) == "100"
    assert spec.tick_size is None
    assert spec.tick_value is None


def test_connector_rejects_invalid_digits_metadata() -> None:
    gateway = FakeGateway(symbol_info={"trade_contract_size": 100, "digits": 99})
    with Mt5ReadOnlyConnector(gateway) as connector, pytest.raises(Mt5AgentError) as error:
        connector.instrument_spec("XAUUSDm")
    assert error.value.code == "INVALID_TERMINAL_DATA"


def test_connector_rejects_duplicate_history_timestamps() -> None:
    row = {"time": 1_735_689_600, "open": 10, "high": 11, "low": 9, "close": 10, "tick_volume": 1, "real_volume": 0, "spread": 10}
    gateway = FakeGateway(rates=[row, row])
    with Mt5ReadOnlyConnector(gateway) as connector, pytest.raises(Mt5AgentError) as error:
        connector.closed_bars("XAUUSDm", "M1", 2)
    assert error.value.code == "INVALID_TERMINAL_DATA"


def test_connector_rejects_ohlc_invariant_violation() -> None:
    row = {"time": 1_735_689_600, "open": 10, "high": 9, "low": 8, "close": 10, "tick_volume": 1, "real_volume": 0, "spread": 10}
    gateway = FakeGateway(rates=[row])
    with Mt5ReadOnlyConnector(gateway) as connector, pytest.raises(Mt5AgentError) as error:
        connector.closed_bars("XAUUSDm", "M1", 2)
    assert error.value.code == "INVALID_TERMINAL_DATA"


def test_connector_retries_initialization_with_bounded_backoff() -> None:
    gateway = FakeGateway(initialize_results=[False, False, True])
    pauses: list[float] = []
    with Mt5ReadOnlyConnector(gateway, connect_attempts=3, sleep=pauses.append) as connector:
        assert connector.health().connected
    assert pauses == [0.5, 1.0]


def test_quote_reports_spread_in_price_units_not_broker_points() -> None:
    gateway = FakeGateway()
    with Mt5ReadOnlyConnector(gateway) as connector:
        quote = connector.quote("XAUUSDm")
    assert quote.state == "QUOTE_AVAILABLE"
    assert str(quote.spread_price) == "0.2"
    assert quote.timestamp_utc is not None
    assert abs((datetime.now(UTC) - quote.timestamp_utc).total_seconds()) < 2


def test_connector_marks_stale_quote_instead_of_treating_it_as_current() -> None:
    stale_tick = {
        "time_msc": int((datetime.now(UTC) - timedelta(minutes=10)).timestamp() * 1000),
        "bid": 10.0,
        "ask": 10.2,
        "last": 10.1,
    }
    gateway = FakeGateway(tick=stale_tick)
    with Mt5ReadOnlyConnector(gateway, max_quote_age_seconds=60) as connector:
        quote = connector.quote("XAUUSDm")
    assert quote.state == "STALE"
    assert quote.age_seconds is not None and quote.age_seconds >= 600


def test_zero_contract_metadata_is_preserved_as_unknown_not_a_fake_value() -> None:
    gateway = FakeGateway(symbol_info={"trade_contract_size": 0, "point": 0.01, "trade_tick_size": 0, "trade_tick_value": None})
    with Mt5ReadOnlyConnector(gateway) as connector:
        spec = connector.instrument_spec("XAUUSDm")
    assert spec.contract_size_units_per_lot is None
    assert spec.tick_size is None
    assert spec.tick_value is None


def test_symbol_discovery_supports_mapping_without_mutating_market_watch() -> None:
    gateway = FakeGateway()
    with Mt5ReadOnlyConnector(gateway) as connector:
        symbols = connector.list_symbols(contains="xau", limit=20)
    assert symbols == [{"name": "XAUUSDm", "visible_in_market_watch": True}]
    assert not any(call[0] == "symbol_select" for call in gateway.calls)


def test_connector_quote_includes_the_broker_reported_forming_bar() -> None:
    gateway = FakeGateway()
    with Mt5ReadOnlyConnector(gateway) as connector:
        quote = connector.quote("XAUUSDm", "M1")
    assert quote.current_bar is not None
    assert quote.current_bar.open == 10.0
    assert quote.current_bar.high == 11.0
    assert quote.current_bar.low == 9.0
    assert quote.current_bar.close == 10.5
    assert quote.current_bar.tick_volume == 30
    assert quote.current_bar.real_volume == 0
    assert quote.current_bar.spread == 14
    assert quote.to_payload()["current_bar"]["is_closed"] is False
    assert any(call[0] == "copy_rates_from_pos" and call[3] == 0 for call in gateway.calls)



def test_connector_reads_bounded_ticks_in_utc_order_and_preserves_terminal_fields() -> None:
    start = datetime(2025, 1, 1, tzinfo=UTC)
    gateway = FakeGateway(ticks=[
        {"time_msc": 1735689600456, "bid": 10.1, "ask": 10.3, "last": 0, "volume": 0, "volume_real": 0.0, "flags": 134},
        {"time_msc": 1735689600123, "bid": 10.0, "ask": 10.2, "last": 10.1, "volume": 2, "volume_real": 0.5, "flags": 135},
    ])
    with Mt5ReadOnlyConnector(gateway) as connector:
        ticks = connector.ticks_from("XAUUSDm", start, 10, flags="ALL")
        descriptor = connector.descriptor

    assert [tick.timestamp_utc.microsecond for tick in ticks] == [123_000, 456_000]
    assert ticks[0].last == Decimal("10.1")
    assert ticks[0].volume == 2
    assert ticks[0].volume_real == Decimal("0.5")
    assert ticks[0].flags == 135
    assert ticks[1].last is None
    assert ticks[1].volume == 0
    assert descriptor.provider_id == "mt5_terminal"
    assert "HISTORICAL_TICKS" in {item.value for item in descriptor.capabilities}
    assert "MARKET_DEPTH_L2" not in {item.value for item in descriptor.capabilities}
    assert gateway.calls[-1] == ("copy_ticks_from", "XAUUSDm", start, 10, 0)


def test_connector_requires_aware_tick_start_and_bounded_count() -> None:
    gateway = FakeGateway()
    with Mt5ReadOnlyConnector(gateway) as connector:
        with pytest.raises(Mt5AgentError) as naive_error:
            connector.ticks_from("XAUUSDm", datetime(2025, 1, 1), 10)
        with pytest.raises(Mt5AgentError) as count_error:
            connector.ticks_from("XAUUSDm", datetime(2025, 1, 1, tzinfo=UTC), 5001)
    assert naive_error.value.code == "NAIVE_TICK_START_TIME"
    assert count_error.value.code == "INVALID_TICK_COUNT"


def test_connector_rejects_crossed_tick_market() -> None:
    gateway = FakeGateway(ticks=[
        {"time_msc": 1735689600123, "bid": 10.3, "ask": 10.2, "last": 10.25, "volume": 1, "volume_real": 0, "flags": 1},
    ])
    with Mt5ReadOnlyConnector(gateway) as connector, pytest.raises(Mt5AgentError) as error:
        connector.ticks_from("XAUUSDm", datetime(2025, 1, 1, tzinfo=UTC), 10)
    assert error.value.code == "INVALID_TERMINAL_DATA"
