"""Deterministic closed-candle forward simulation; intentionally has no order-routing code."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from .indicators import atr, vwap_volume_source
from .market_data import ParsedBar
from .signals import evaluate_strategy_signals, required_history_bars
from .strategy import ExecutionModel, StrategySpec

ZERO = Decimal("0")


class LiveForwardError(ValueError):
    """Raised when safe incremental processing cannot be guaranteed."""




def closed_bar_fingerprint(bar: ParsedBar) -> str:
    """Stable fingerprint for a processed closed bar; detects broker-side history revisions."""
    payload = {
        "timestamp_utc": _dt_key(bar.timestamp_utc).isoformat(),
        "open": str(bar.open.normalize()),
        "high": str(bar.high.normalize()),
        "low": str(bar.low.normalize()),
        "close": str(bar.close.normalize()),
        "tick_volume": str(bar.tick_volume.normalize()) if bar.tick_volume is not None else None,
        "real_volume": str(bar.real_volume.normalize()) if bar.real_volume is not None else None,
        "spread": str(bar.spread.normalize()) if bar.spread is not None else None,
        "is_closed": bar.is_closed,
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def initial_live_state(execution: ExecutionModel) -> dict[str, Any]:
    capital = execution.starting_capital
    return {
        "realized_equity": str(capital),
        "equity": str(capital),
        "peak_equity": str(capital),
        "max_drawdown": "0",
        "max_drawdown_pct": "0",
        "bars_processed": 0,
        "position": {
            "direction": 0,
            "entry_time_utc": None,
            "entry_price": None,
            "entry_sequence": None,
            "stop_price": None,
            "target_price": None,
            "signal_code": None,
        },
        "last_signal": None,
    }


def _dt_key(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _as_decimal(value: Any) -> Decimal | None:
    if value is None:
        return None
    return Decimal(str(value))


def advance_live_state(
    state: dict[str, Any],
    *,
    bars: list[ParsedBar],
    last_processed_bar_utc: datetime,
    strategy: StrategySpec,
    execution: ExecutionModel,
) -> tuple[dict[str, Any], list[dict[str, Any]], datetime, int]:
    """Advance a forward-test state with newly closed candles from an overlapping snapshot.

    Signals are evaluated only on a closed candle and acted on at the following candle's open.
    The caller must persist returned state and trades in one database transaction.
    """
    ordered = sorted((bar for bar in bars if bar.is_closed is True), key=lambda bar: _dt_key(bar.timestamp_utc))
    if len(ordered) != len(bars):
        raise LiveForwardError("Snapshot باید فقط شامل کندل‌های بسته‌شده باشد.")
    minimum_history = required_history_bars(strategy)
    if len(ordered) < minimum_history:
        raise LiveForwardError(
            f"برای گرم‌شدن Strategy و فیلترهای انتخابی حداقل {minimum_history} کندل بسته‌شده لازم است؛ اکنون {len(ordered)} کندل موجود است."
        )
    if any(_dt_key(cur.timestamp_utc) <= _dt_key(prev.timestamp_utc) for prev, cur in zip(ordered, ordered[1:])):
        raise LiveForwardError("زمان کندل‌ها باید یکتا و صعودی باشد.")

    requires_volume = (
        strategy.strategy_type == "VWAP_MEAN_REVERSION"
        or any(rule.kind == "VWAP_SIDE" for rule in strategy.filters)
        or (strategy.strategy_type == "STRATEGY_MIX" and any(component.strategy_type == "VWAP_MEAN_REVERSION" for component in strategy.components))
    )
    if requires_volume and vwap_volume_source(ordered) is None:
        raise LiveForwardError(
            "این Strategy به Volume سازگار نیاز دارد؛ برای تمام کندل‌های Snapshot باید real_volume مثبت کامل یا tick_volume مثبت کامل موجود باشد. اختلاط دو منبع مجاز نیست."
        )

    prior_time = _dt_key(last_processed_bar_utc)
    positions = [i for i, bar in enumerate(ordered) if _dt_key(bar.timestamp_utc) == prior_time]
    if not positions:
        if _dt_key(ordered[0].timestamp_utc) > prior_time:
            raise LiveForwardError("کندل مرجع جلسه در Snapshot جدید وجود ندارد؛ پردازش متوقف شد تا از جاافتادن سیگنال جلوگیری شود.")
        if _dt_key(ordered[-1].timestamp_utc) <= prior_time:
            return state, [], _dt_key(ordered[-1].timestamp_utc), 0
        raise LiveForwardError("توالی تاریخچه با وضعیت آخرین کندل جلسه سازگار نیست.")

    last_index = positions[-1]
    expected_fingerprint = state.get("last_processed_bar_fingerprint")
    if expected_fingerprint and closed_bar_fingerprint(ordered[last_index]) != expected_fingerprint:
        raise LiveForwardError("OHLC یا Volume کندل مرجع قبلاً پردازش‌شده تغییر کرده است؛ جلسه برای جلوگیری از نتیجه غیرقابل‌بازتولید متوقف شد.")
    new_indices = [i for i in range(last_index + 1, len(ordered))]
    if not new_indices:
        return state, [], prior_time, 0

    try:
        signals = evaluate_strategy_signals(ordered, strategy)
    except (ValueError, ArithmeticError) as exc:
        raise LiveForwardError(f"ارزیابی StrategySpec روی Snapshot جدید ناموفق بود: {exc}") from exc
    atr_values = atr(ordered, strategy.atr_period) if strategy.stop_loss_atr_multiple is not None or strategy.take_profit_atr_multiple is not None else [None] * len(ordered)

    result_state = {
        **state,
        "position": dict(state.get("position") or {}),
    }
    position: dict[str, Any] = result_state["position"]
    position_signal_code = position.get("signal_code")
    direction = int(position.get("direction") or 0)
    entry_time = position.get("entry_time_utc")
    entry_price = _as_decimal(position.get("entry_price"))
    stop_price = _as_decimal(position.get("stop_price"))
    target_price = _as_decimal(position.get("target_price"))
    entry_sequence = int(position.get("entry_sequence") or 0)
    realized_equity = Decimal(str(result_state.get("realized_equity", execution.starting_capital)))
    peak_equity = Decimal(str(result_state.get("peak_equity", execution.starting_capital)))
    max_drawdown = Decimal(str(result_state.get("max_drawdown", "0")))
    max_drawdown_pct = Decimal(str(result_state.get("max_drawdown_pct", "0")))
    processed_count = int(result_state.get("bars_processed", 0))

    half_spread = execution.spread_price / Decimal("2")
    adverse = half_spread + execution.slippage_price_per_side
    commission_per_round_trip = execution.commission_per_lot_per_side * execution.quantity_lots * Decimal("2")
    notional_factor = execution.contract_size_units_per_lot * execution.quantity_lots
    trades: list[dict[str, Any]] = []

    def reset_position() -> None:
        nonlocal direction, entry_time, entry_price, stop_price, target_price, entry_sequence, position_signal_code
        direction = 0
        entry_time = None
        entry_price = None
        stop_price = None
        target_price = None
        entry_sequence = 0
        position_signal_code = None

    def close_position(index: int, raw_exit: Decimal, reason: str) -> None:
        nonlocal realized_equity
        if direction == 0 or entry_time is None or entry_price is None:
            return
        exit_price = raw_exit - adverse if direction == 1 else raw_exit + adverse
        gross = (exit_price - entry_price) * Decimal(direction) * notional_factor
        net = gross - commission_per_round_trip
        duration = max(0, processed_count - entry_sequence)
        trades.append({
            "direction": "LONG" if direction == 1 else "SHORT",
            "entry_time_utc": _dt_key(datetime.fromisoformat(str(entry_time))).isoformat(),
            "exit_time_utc": _dt_key(ordered[index].timestamp_utc).isoformat(),
            "entry_price": str(entry_price),
            "exit_price": str(exit_price),
            "quantity_lots": str(execution.quantity_lots),
            "gross_pnl": str(gross.quantize(Decimal("0.00000001"))),
            "commission": str(commission_per_round_trip.quantize(Decimal("0.00000001"))),
            "net_pnl": str(net.quantize(Decimal("0.00000001"))),
            "duration_bars": duration,
            "exit_reason": reason,
        })
        realized_equity += net
        reset_position()

    def open_position(index: int, target_direction: int, raw_entry: Decimal, signal_atr: Decimal | None, signal_code: str) -> None:
        nonlocal direction, entry_time, entry_price, stop_price, target_price, entry_sequence, position_signal_code
        if target_direction not in {-1, 1}:
            return
        direction = target_direction
        entry_time = _dt_key(ordered[index].timestamp_utc).isoformat()
        entry_price = raw_entry + adverse if direction == 1 else raw_entry - adverse
        stop_distance = signal_atr * strategy.stop_loss_atr_multiple if signal_atr is not None and strategy.stop_loss_atr_multiple is not None else None
        target_distance = signal_atr * strategy.take_profit_atr_multiple if signal_atr is not None and strategy.take_profit_atr_multiple is not None else None
        stop_price = entry_price - stop_distance * Decimal(direction) if stop_distance is not None else None
        target_price = entry_price + target_distance * Decimal(direction) if target_distance is not None else None
        entry_sequence = processed_count
        position_signal_code = signal_code
        result_state["last_signal"] = {"time_utc": _dt_key(ordered[index - 1].timestamp_utc).isoformat(), "code": signal_code, "direction": target_direction}

    for index in new_indices:
        bar = ordered[index]
        event = signals[index - 1] if index > 0 else None
        signal_atr = atr_values[index - 1] if index > 0 else None
        if event is not None and event.direction != direction:
            if direction != 0:
                close_position(index, bar.open, "SIGNAL_REVERSAL" if event.direction != 0 else "SIGNAL_EXIT")
            if event.direction != 0:
                open_position(index, event.direction, bar.open, signal_atr, event.code)

        stop_hit = direction != 0 and stop_price is not None and (bar.low <= stop_price if direction == 1 else bar.high >= stop_price)
        target_hit = direction != 0 and target_price is not None and (bar.high >= target_price if direction == 1 else bar.low <= target_price)
        if stop_hit:
            if direction == 1:
                fill = bar.open if bar.open <= stop_price else stop_price
            else:
                fill = bar.open if bar.open >= stop_price else stop_price
            close_position(index, fill, "STOP_LOSS_GAP" if (direction == 1 and bar.open <= (stop_price or bar.open)) or (direction == -1 and bar.open >= (stop_price or bar.open)) else "STOP_LOSS")
        elif target_hit:
            if direction == 1:
                fill = bar.open if bar.open >= target_price else target_price
            else:
                fill = bar.open if bar.open <= target_price else target_price
            close_position(index, fill, "TAKE_PROFIT_GAP" if (direction == 1 and bar.open >= (target_price or bar.open)) or (direction == -1 and bar.open <= (target_price or bar.open)) else "TAKE_PROFIT")

        processed_count += 1
        equity = realized_equity
        if direction != 0 and entry_price is not None:
            liquidation = (bar.close - entry_price) * Decimal(direction) * notional_factor - adverse * notional_factor - commission_per_round_trip
            equity += liquidation
        peak_equity = max(peak_equity, equity)
        drawdown = max(ZERO, peak_equity - equity)
        drawdown_pct = drawdown / peak_equity * Decimal("100") if peak_equity > 0 else ZERO
        max_drawdown = max(max_drawdown, drawdown)
        max_drawdown_pct = max(max_drawdown_pct, drawdown_pct)

    result_state.update({
        "realized_equity": str(realized_equity),
        "equity": str(equity),
        "peak_equity": str(peak_equity),
        "max_drawdown": str(max_drawdown),
        "max_drawdown_pct": str(max_drawdown_pct),
        "bars_processed": processed_count,
        "last_processed_bar_fingerprint": closed_bar_fingerprint(ordered[new_indices[-1]]),
        "position": {
            "direction": direction,
            "entry_time_utc": entry_time,
            "entry_price": str(entry_price) if entry_price is not None else None,
            "entry_sequence": entry_sequence if direction != 0 else None,
            "stop_price": str(stop_price) if stop_price is not None else None,
            "target_price": str(target_price) if target_price is not None else None,
            "signal_code": position_signal_code,
        },
    })
    return result_state, trades, _dt_key(ordered[new_indices[-1]].timestamp_utc), len(new_indices)
