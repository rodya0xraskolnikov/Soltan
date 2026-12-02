from __future__ import annotations

import importlib
from typing import Any, Protocol

from .errors import Mt5AgentError


class Mt5Gateway(Protocol):
    """Minimal read-only surface required from the MetaTrader5 Python package."""

    def initialize(self, terminal_path: str | None) -> bool: ...
    def shutdown(self) -> None: ...
    def last_error(self) -> tuple[int, str]: ...
    def terminal_info(self) -> Any: ...
    def version(self) -> Any: ...
    def symbol_info(self, symbol: str) -> Any: ...
    def symbols_get(self, group: str | None = None) -> Any: ...
    def symbol_info_tick(self, symbol: str) -> Any: ...
    def copy_rates_from_pos(self, symbol: str, timeframe: int, start_pos: int, count: int) -> Any: ...
    def copy_ticks_from(self, symbol: str, date_from: Any, count: int, flags: int) -> Any: ...
    def tick_flags_constant(self, flags: str) -> int: ...
    def timeframe_constant(self, timeframe: str) -> int: ...


class MetaTrader5Gateway:
    """Lazy adapter around the official MetaTrader5 package.

    This module deliberately exposes no order placement methods.
    """

    def __init__(self) -> None:
        try:
            self._mt5 = importlib.import_module("MetaTrader5")
        except ImportError as exc:
            raise Mt5AgentError(
                "MT5_PACKAGE_NOT_INSTALLED",
                "بسته MetaTrader5 نصب نیست؛ Agent باید روی Windows با Python سازگار اجرا شود.",
            ) from exc

    def initialize(self, terminal_path: str | None) -> bool:
        if terminal_path:
            return bool(self._mt5.initialize(path=terminal_path, timeout=10_000))
        return bool(self._mt5.initialize(timeout=10_000))

    def shutdown(self) -> None:
        self._mt5.shutdown()

    def last_error(self) -> tuple[int, str]:
        error = self._mt5.last_error()
        if not isinstance(error, tuple) or len(error) != 2:
            return (-1, "Unknown MetaTrader5 error")
        return int(error[0]), str(error[1])

    def terminal_info(self) -> Any:
        return self._mt5.terminal_info()

    def version(self) -> Any:
        return self._mt5.version()

    def symbol_info(self, symbol: str) -> Any:
        return self._mt5.symbol_info(symbol)

    def symbols_get(self, group: str | None = None) -> Any:
        if group:
            return self._mt5.symbols_get(group=group)
        return self._mt5.symbols_get()

    def symbol_info_tick(self, symbol: str) -> Any:
        return self._mt5.symbol_info_tick(symbol)

    def copy_rates_from_pos(self, symbol: str, timeframe: int, start_pos: int, count: int) -> Any:
        return self._mt5.copy_rates_from_pos(symbol, timeframe, start_pos, count)

    def copy_ticks_from(self, symbol: str, date_from: Any, count: int, flags: int) -> Any:
        return self._mt5.copy_ticks_from(symbol, date_from, count, flags)

    def tick_flags_constant(self, flags: str) -> int:
        attribute = {
            "ALL": "COPY_TICKS_ALL",
            "INFO": "COPY_TICKS_INFO",
            "TRADE": "COPY_TICKS_TRADE",
        }.get(flags)
        if attribute is None:
            raise Mt5AgentError("UNSUPPORTED_TICK_FLAGS", "نوع Tick درخواستی پشتیبانی نمی‌شود.")
        try:
            return int(getattr(self._mt5, attribute))
        except AttributeError as exc:
            raise Mt5AgentError("UNSUPPORTED_TICK_FLAGS", "نسخه MetaTrader5 این نوع Tick را ارائه نمی‌کند.") from exc

    def timeframe_constant(self, timeframe: str) -> int:
        attribute = f"TIMEFRAME_{timeframe}"
        try:
            return int(getattr(self._mt5, attribute))
        except AttributeError as exc:
            raise Mt5AgentError("UNSUPPORTED_TIMEFRAME", f"تایم‌فریم {timeframe} در MT5 پشتیبانی نمی‌شود.") from exc
