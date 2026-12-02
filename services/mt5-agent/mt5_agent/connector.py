from __future__ import annotations

import time
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from .errors import Mt5AgentError
from .gateway import Mt5Gateway
from .models import ClosedBar, CurrentBar, InstrumentSpec, QuoteSnapshot, TerminalHealth, TickRecord
from .providers.contracts import MT5_READ_ONLY_DESCRIPTOR, ProviderDescriptor


MAX_BARS_PER_SYNC = 20_000
MAX_TICKS_PER_SYNC = 5_000


def _member(record: Any, key: str, default: Any = None) -> Any:
    try:
        return record[key]
    except (KeyError, IndexError, TypeError, ValueError):
        return getattr(record, key, default)


def _decimal(value: Any, *, field: str, allow_zero: bool = False) -> Decimal | None:
    if value is None:
        return None
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise Mt5AgentError("INVALID_TERMINAL_DATA", f"مقدار {field} از ترمینال معتبر نیست.") from exc
    if not number.is_finite() or (number < 0 if allow_zero else number <= 0):
        raise Mt5AgentError("INVALID_TERMINAL_DATA", f"مقدار {field} از ترمینال معتبر نیست.")
    return number


def _non_negative_int(value: Any, *, field: str) -> int | None:
    if value is None:
        return None
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise Mt5AgentError("INVALID_TERMINAL_DATA", f"مقدار {field} از ترمینال معتبر نیست.") from exc
    if not number.is_finite() or number < 0 or number != number.to_integral_value():
        raise Mt5AgentError("INVALID_TERMINAL_DATA", f"مقدار {field} از ترمینال معتبر نیست.")
    return int(number)


def _version_text(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, (tuple, list)):
        result = ".".join(str(item) for item in value)
    else:
        result = str(value)
    result = "".join(ch for ch in result if ch.isalnum() or ch in " ._()-")[:100].strip()
    return result or None


class Mt5ReadOnlyConnector:
    """Read-only connector that only reads terminal health, symbols, quotes and bars."""

    def __init__(
        self,
        gateway: Mt5Gateway,
        *,
        terminal_path: str | None = None,
        connect_attempts: int = 3,
        max_quote_age_seconds: int = 60,
        sleep: Any = time.sleep,
    ) -> None:
        if not 1 <= connect_attempts <= 5:
            raise ValueError("connect_attempts must be between 1 and 5")
        if not 1 <= max_quote_age_seconds <= 3600:
            raise ValueError("max_quote_age_seconds must be between 1 and 3600")
        self._gateway = gateway
        self._terminal_path = terminal_path
        self._connect_attempts = connect_attempts
        self._max_quote_age_seconds = max_quote_age_seconds
        self._sleep = sleep
        self._connected = False

    def connect(self) -> TerminalHealth:
        if self._connected:
            return self.health()
        last_code = -1
        last_message = "No terminal response"
        for attempt in range(self._connect_attempts):
            if self._gateway.initialize(self._terminal_path):
                self._connected = True
                try:
                    return self.health()
                except Exception:
                    self.close()
                    raise
            last_code, last_message = self._gateway.last_error()
            if attempt + 1 < self._connect_attempts:
                self._sleep(min(0.5 * (2**attempt), 2.0))
        safe_message = "".join(ch if ch.isprintable() else " " for ch in last_message)[:160]
        raise Mt5AgentError(
            "MT5_INITIALIZE_FAILED",
            f"اتصال خواندنی به ترمینال MT5 برقرار نشد (code={last_code}; {safe_message}).",
        )

    def close(self) -> None:
        if self._connected:
            try:
                self._gateway.shutdown()
            finally:
                self._connected = False

    def __enter__(self) -> "Mt5ReadOnlyConnector":
        self.connect()
        return self

    def __exit__(self, exc_type, exc, traceback) -> None:
        self.close()

    def _require_connected(self) -> None:
        if not self._connected:
            raise Mt5AgentError("MT5_NOT_CONNECTED", "ابتدا اتصال به ترمینال MT5 را برقرار کنید.")

    @property
    def descriptor(self) -> ProviderDescriptor:
        return MT5_READ_ONLY_DESCRIPTOR

    def health(self) -> TerminalHealth:
        self._require_connected()
        terminal_info = self._gateway.terminal_info()
        if terminal_info is None:
            code, message = self._gateway.last_error()
            safe_message = "".join(ch if ch.isprintable() else " " for ch in message)[:160]
            raise Mt5AgentError("MT5_TERMINAL_INFO_UNAVAILABLE", f"اطلاعات ترمینال دریافت نشد (code={code}; {safe_message}).")
        connected = bool(_member(terminal_info, "connected", False))
        return TerminalHealth(
            state="CONNECTED" if connected else "DISCONNECTED",
            connected=connected,
            terminal_version=_version_text(self._gateway.version()),
        )

    def list_symbols(self, *, contains: str = "", limit: int = 200) -> list[dict[str, Any]]:
        self._require_connected()
        if not 1 <= limit <= 2000:
            raise Mt5AgentError("INVALID_SYMBOL_LIMIT", "سقف نمادها باید بین 1 و 2000 باشد.")
        symbols = self._gateway.symbols_get()
        if symbols is None:
            code, message = self._gateway.last_error()
            safe_message = "".join(ch if ch.isprintable() else " " for ch in message)[:160]
            raise Mt5AgentError("MT5_SYMBOL_LIST_UNAVAILABLE", f"فهرست نمادها دریافت نشد (code={code}; {safe_message}).")
        query = contains.strip().casefold()
        result: list[dict[str, Any]] = []
        for symbol in symbols:
            name = _safe_symbol_name(_member(symbol, "name"))
            if not name or (query and query not in name.casefold()):
                continue
            result.append({"name": name, "visible_in_market_watch": bool(_member(symbol, "visible", False))})
            if len(result) >= limit:
                break
        return result

    def instrument_spec(self, broker_symbol: str) -> InstrumentSpec:
        self._require_connected()
        info = self._gateway.symbol_info(broker_symbol)
        if info is None:
            code, message = self._gateway.last_error()
            safe_message = "".join(ch if ch.isprintable() else " " for ch in message)[:160]
            raise Mt5AgentError(
                "MT5_SYMBOL_NOT_FOUND",
                f"نماد بروکر {broker_symbol} در ترمینال پیدا نشد (code={code}; {safe_message}).",
            )
        return InstrumentSpec(
            contract_size_units_per_lot=_positive_or_none(_member(info, "trade_contract_size"), field="trade_contract_size"),
            point=_positive_or_none(_member(info, "point"), field="point"),
            tick_size=_positive_or_none(_member(info, "trade_tick_size"), field="trade_tick_size"),
            tick_value=_positive_or_none(_member(info, "trade_tick_value"), field="trade_tick_value"),
            digits=_digits_or_none(_member(info, "digits")),
            currency_base=_safe_currency(_member(info, "currency_base")),
            currency_profit=_safe_currency(_member(info, "currency_profit")),
            currency_margin=_safe_currency(_member(info, "currency_margin")),
        )

    def current_bar(self, broker_symbol: str, timeframe: str) -> CurrentBar | None:
        self._require_connected()
        if timeframe not in {"M1", "M5", "M15", "M30", "H1", "H4", "D1"}:
            raise Mt5AgentError("UNSUPPORTED_TIMEFRAME", f"تایم‌فریم {timeframe} پشتیبانی نمی‌شود.")
        rates = self._gateway.copy_rates_from_pos(
            broker_symbol, self._gateway.timeframe_constant(timeframe), 0, 1
        )
        if rates is None or len(rates) == 0:
            return None
        row = rates[0]
        try:
            epoch = int(_member(row, "time"))
            timestamp = datetime.fromtimestamp(epoch, UTC)
        except (OverflowError, OSError, TypeError, ValueError) as exc:
            raise Mt5AgentError("INVALID_TERMINAL_DATA", "Timestamp کندل جاری MT5 معتبر نیست.") from exc
        opened = _decimal(_member(row, "open"), field="current_bar.open")
        high = _decimal(_member(row, "high"), field="current_bar.high")
        low = _decimal(_member(row, "low"), field="current_bar.low")
        close = _decimal(_member(row, "close"), field="current_bar.close")
        assert opened is not None and high is not None and low is not None and close is not None
        if high < max(opened, close, low) or low > min(opened, close, high):
            raise Mt5AgentError("INVALID_TERMINAL_DATA", "ناوردای OHLC در کندل باز MT5 نقض شده است.")
        return CurrentBar(
            timestamp,
            opened,
            high,
            low,
            close,
            _non_negative_int(_member(row, "tick_volume"), field="current_bar.tick_volume"),
            _non_negative_int(_member(row, "real_volume"), field="current_bar.real_volume"),
            _non_negative_int(_member(row, "spread"), field="current_bar.spread"),
        )

    def quote(self, broker_symbol: str, timeframe: str = "M1") -> QuoteSnapshot:
        self._require_connected()
        tick = self._gateway.symbol_info_tick(broker_symbol)
        forming_bar = self.current_bar(broker_symbol, timeframe)
        if tick is None:
            return QuoteSnapshot("NO_VALID_QUOTE", broker_symbol, None, None, None, None, None, None, forming_bar)
        bid = _decimal(_member(tick, "bid"), field="bid", allow_zero=True)
        ask = _decimal(_member(tick, "ask"), field="ask", allow_zero=True)
        last = _decimal(_member(tick, "last"), field="last", allow_zero=True)
        epoch = _member(tick, "time_msc")
        if not epoch:
            seconds = _member(tick, "time")
            epoch = int(seconds) * 1000 if seconds else None
        try:
            timestamp = datetime.fromtimestamp(int(epoch) / 1000, UTC) if epoch else None
        except (OverflowError, OSError, TypeError, ValueError) as exc:
            raise Mt5AgentError("INVALID_TERMINAL_DATA", "Timestamp Quote از ترمینال معتبر نیست.") from exc
        if bid is None or ask is None or bid <= 0 or ask <= 0 or ask < bid or timestamp is None:
            return QuoteSnapshot("NO_VALID_QUOTE", broker_symbol, timestamp, bid, ask, last, None, None, forming_bar)
        age = (datetime.now(UTC) - timestamp).total_seconds()
        if age < -5:
            return QuoteSnapshot("NO_VALID_QUOTE", broker_symbol, timestamp, bid, ask, last, None, None, forming_bar)
        age_seconds = max(0, int(age))
        state = "STALE" if age_seconds > self._max_quote_age_seconds else "QUOTE_AVAILABLE"
        return QuoteSnapshot(
            state,
            broker_symbol,
            timestamp,
            bid,
            ask,
            last if last and last > 0 else None,
            ask - bid,
            age_seconds,
            forming_bar,
        )

    def closed_bars(self, broker_symbol: str, timeframe: str, count: int) -> list[ClosedBar]:
        self._require_connected()
        if timeframe not in {"M1", "M5", "M15", "M30", "H1", "H4", "D1"}:
            raise Mt5AgentError("UNSUPPORTED_TIMEFRAME", f"تایم‌فریم {timeframe} پشتیبانی نمی‌شود.")
        if not 2 <= count <= MAX_BARS_PER_SYNC:
            raise Mt5AgentError("INVALID_BAR_COUNT", f"تعداد کندل باید بین 2 و {MAX_BARS_PER_SYNC} باشد.")
        timeframe_constant = self._gateway.timeframe_constant(timeframe)
        # In MT5 position 0 is the currently forming candle. Starting at 1 reads closed bars only.
        rates = self._gateway.copy_rates_from_pos(broker_symbol, timeframe_constant, 1, count)
        if rates is None:
            code, message = self._gateway.last_error()
            safe_message = "".join(ch if ch.isprintable() else " " for ch in message)[:160]
            raise Mt5AgentError("MT5_HISTORY_UNAVAILABLE", f"تاریخچه کندل دریافت نشد (code={code}; {safe_message}).")
        rows = list(rates)
        if not rows:
            raise Mt5AgentError("MT5_HISTORY_EMPTY", "ترمینال برای نماد و تایم‌فریم انتخابی تاریخچه‌ای برنگرداند.")
        if len(rows) > count:
            raise Mt5AgentError("MT5_HISTORY_LIMIT_VIOLATION", "ترمینال بیش از تعداد درخواستی کندل برگرداند.")
        try:
            ordered = sorted(rows, key=lambda row: int(_member(row, "time")))
        except (TypeError, ValueError) as exc:
            raise Mt5AgentError("INVALID_TERMINAL_DATA", "timestamp کندل‌های دریافتی معتبر نیست.") from exc

        result: list[ClosedBar] = []
        previous_epoch: int | None = None
        for row in ordered:
            try:
                epoch = int(_member(row, "time"))
                if epoch <= 0 or (previous_epoch is not None and epoch <= previous_epoch):
                    raise Mt5AgentError("INVALID_TERMINAL_DATA", "Timestamp تکراری یا نامعتبر در تاریخچه MT5 دریافت شد.")
                timestamp = datetime.fromtimestamp(epoch, UTC)
            except (OverflowError, OSError, TypeError, ValueError) as exc:
                raise Mt5AgentError("INVALID_TERMINAL_DATA", "Timestamp کندل MT5 قابل تبدیل به UTC نیست.") from exc
            previous_epoch = epoch
            opened = _decimal(_member(row, "open"), field="open")
            high = _decimal(_member(row, "high"), field="high")
            low = _decimal(_member(row, "low"), field="low")
            close = _decimal(_member(row, "close"), field="close")
            assert opened is not None and high is not None and low is not None and close is not None
            if high < max(opened, close, low) or low > min(opened, close, high):
                raise Mt5AgentError("INVALID_TERMINAL_DATA", "ناوردای OHLC در داده MT5 نقض شده است.")
            result.append(
                ClosedBar(
                    timestamp_utc=timestamp,
                    open=opened,
                    high=high,
                    low=low,
                    close=close,
                    tick_volume=_decimal(_member(row, "tick_volume"), field="tick_volume", allow_zero=True),
                    real_volume=_decimal(_member(row, "real_volume"), field="real_volume", allow_zero=True),
                    spread=_decimal(_member(row, "spread"), field="spread", allow_zero=True),
                )
            )
        return result


    def ticks_from(
        self,
        broker_symbol: str,
        date_from: datetime,
        count: int,
        *,
        flags: str = "ALL",
    ) -> list[TickRecord]:
        """Read a bounded UTC tick batch without interpreting aggressor side or venue volume."""
        self._require_connected()
        if date_from.tzinfo is None or date_from.utcoffset() is None:
            raise Mt5AgentError("NAIVE_TICK_START_TIME", "زمان شروع Tick باید دارای UTC offset باشد.")
        if not 1 <= count <= MAX_TICKS_PER_SYNC:
            raise Mt5AgentError("INVALID_TICK_COUNT", f"تعداد Tick باید بین 1 و {MAX_TICKS_PER_SYNC:,} باشد.")
        normalized_flags = flags.strip().upper()
        if normalized_flags not in {"ALL", "INFO", "TRADE"}:
            raise Mt5AgentError("UNSUPPORTED_TICK_FLAGS", "نوع Tick باید ALL، INFO یا TRADE باشد.")
        utc_start = date_from.astimezone(UTC)
        try:
            flag_constant = self._gateway.tick_flags_constant(normalized_flags)
            rows = self._gateway.copy_ticks_from(broker_symbol, utc_start, count, flag_constant)
        except AttributeError as exc:
            raise Mt5AgentError("TICK_HISTORY_UNSUPPORTED", "Gateway فعلی دریافت Tick تاریخی را پشتیبانی نمی‌کند.") from exc
        if rows is None:
            code, message = self._gateway.last_error()
            safe_message = "".join(ch if ch.isprintable() else " " for ch in message)[:160]
            raise Mt5AgentError("MT5_TICK_HISTORY_UNAVAILABLE", f"تاریخچه Tick دریافت نشد (code={code}; {safe_message}).")
        received = list(rows)
        if len(received) > count:
            raise Mt5AgentError("MT5_TICK_LIMIT_VIOLATION", "ترمینال بیش از تعداد درخواستی Tick برگرداند.")

        parsed: list[TickRecord] = []
        for row in received:
            raw_time_msc = _member(row, "time_msc")
            if raw_time_msc is None:
                seconds = _member(row, "time")
                raw_time_msc = int(seconds) * 1000 if seconds is not None else None
            try:
                time_msc = int(raw_time_msc)
                if time_msc <= 0:
                    raise ValueError("non-positive timestamp")
                timestamp = datetime.fromtimestamp(time_msc // 1000, UTC).replace(microsecond=(time_msc % 1000) * 1000)
            except (OverflowError, OSError, TypeError, ValueError) as exc:
                raise Mt5AgentError("INVALID_TERMINAL_DATA", "Timestamp یکی از Tickهای MT5 معتبر نیست.") from exc
            if timestamp < utc_start:
                continue

            bid_value = _decimal(_member(row, "bid"), field="tick.bid", allow_zero=True)
            ask_value = _decimal(_member(row, "ask"), field="tick.ask", allow_zero=True)
            last_value = _decimal(_member(row, "last"), field="tick.last", allow_zero=True)
            bid = bid_value if bid_value is not None and bid_value > 0 else None
            ask = ask_value if ask_value is not None and ask_value > 0 else None
            last = last_value if last_value is not None and last_value > 0 else None
            if bid is not None and ask is not None and ask < bid:
                raise Mt5AgentError("INVALID_TERMINAL_DATA", "Ask کمتر از Bid در Tick دریافتی مشاهده شد.")
            if bid is None and ask is None and last is None:
                # Empty heartbeat records carry no usable market observation.
                continue
            volume = _decimal(_member(row, "volume"), field="tick.volume", allow_zero=True)
            volume_real = _decimal(_member(row, "volume_real"), field="tick.volume_real", allow_zero=True)
            flags_value = _non_negative_int(_member(row, "flags", 0), field="tick.flags")
            parsed.append(
                TickRecord(
                    timestamp_utc=timestamp,
                    bid=bid,
                    ask=ask,
                    last=last,
                    volume=volume,
                    volume_real=volume_real,
                    flags=flags_value or 0,
                )
            )

        parsed.sort(key=lambda item: item.timestamp_utc)
        return parsed


def _positive_or_none(value: Any, *, field: str) -> Decimal | None:
    """Treat MT5's zero/empty contract metadata as unknown, never as a valid spec."""
    if value is None:
        return None
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise Mt5AgentError("INVALID_TERMINAL_DATA", f"مقدار {field} از ترمینال معتبر نیست.") from exc
    if not number.is_finite() or number < 0:
        raise Mt5AgentError("INVALID_TERMINAL_DATA", f"مقدار {field} از ترمینال معتبر نیست.")
    return number if number > 0 else None


def _digits_or_none(value: Any) -> int | None:
    """Validate broker precision metadata before sending it across the API boundary."""
    if value is None:
        return None
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise Mt5AgentError("INVALID_TERMINAL_DATA", "مقدار digits از ترمینال معتبر نیست.") from exc
    if not number.is_finite() or number != number.to_integral_value() or not 0 <= number <= 10:
        raise Mt5AgentError("INVALID_TERMINAL_DATA", "مقدار digits از ترمینال معتبر نیست.")
    return int(number)


def _safe_symbol_name(value: Any) -> str | None:
    if value is None:
        return None
    result = "".join(ch for ch in str(value).strip() if ch.isalnum() or ch in "._-#")[:64]
    return result or None


def _safe_currency(value: Any) -> str | None:
    if value is None:
        return None
    result = "".join(ch for ch in str(value).strip() if ch.isalnum() or ch in "._-")[:12]
    return result or None
