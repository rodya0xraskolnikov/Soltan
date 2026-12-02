from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from .indicators import atr, ema, vwap_volume_source
from .market_data import ParsedBar, TIMEFRAME_MINUTES
from .signals import SignalEvent, evaluate_strategy_signals, required_history_bars
from .strategy import ExecutionModel, StrategySpec

ENGINE_VERSION = "0.2.0"
ZERO = Decimal("0")
ONE = Decimal("1")


@dataclass(frozen=True, slots=True)
class TradeRecord:
    sequence: int
    direction: str
    entry_time_utc: datetime
    exit_time_utc: datetime
    entry_price: Decimal
    exit_price: Decimal
    quantity_lots: Decimal
    gross_pnl: Decimal
    commission: Decimal
    net_pnl: Decimal
    duration_bars: int
    exit_reason: str


@dataclass(frozen=True, slots=True)
class EquityRecord:
    sequence: int
    timestamp_utc: datetime
    equity: Decimal
    drawdown: Decimal
    drawdown_pct: Decimal


@dataclass(frozen=True, slots=True)
class BacktestResult:
    metrics: dict[str, Any]
    trades: list[TradeRecord]
    equity_curve: list[EquityRecord]
    bars_used: int
    bars_ignored: int


def calculate_ema(values: list[Decimal], period: int) -> list[Decimal | None]:
    """Backward-compatible public EMA helper; the canonical implementation lives in indicators."""
    return ema(values, period)


def _money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.00000001"))


def _iso_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _requires_volume(strategy: StrategySpec, bars: list[ParsedBar]) -> bool:
    if strategy.strategy_type == "VWAP_MEAN_REVERSION" or any(rule.kind == "VWAP_SIDE" for rule in strategy.filters):
        return True
    if strategy.strategy_type == "STRATEGY_MIX":
        return any(component.strategy_type == "VWAP_MEAN_REVERSION" for component in strategy.components)
    return False


def run_backtest(
    bars: list[ParsedBar],
    strategy: StrategySpec,
    execution: ExecutionModel,
    *,
    max_bars: int = 100_000,
) -> BacktestResult:
    ordered = sorted((bar for bar in bars if bar.is_closed is True), key=lambda bar: bar.timestamp_utc)
    bars_ignored = len(bars) - len(ordered)
    required_bars = required_history_bars(strategy)
    if len(ordered) < required_bars:
        raise ValueError(
            f"برای {strategy.strategy_type} حداقل {required_bars} کندل بسته‌شده لازم است؛ اکنون {len(ordered)} کندل معتبر در دسترس است."
        )
    if len(ordered) > max_bars:
        raise ValueError(f"تعداد کندل از سقف هر بک‌تست ({max_bars:,}) بیشتر است.")
    if any(current.timestamp_utc <= previous.timestamp_utc for previous, current in zip(ordered, ordered[1:])):
        raise ValueError("توالی زمانی Dataset یکتا و صعودی نیست.")
    if strategy.timeframe not in TIMEFRAME_MINUTES:
        raise ValueError("تایم‌فریم این نسخه پشتیبانی نمی‌شود.")
    if _requires_volume(strategy, ordered) and vwap_volume_source(ordered) is None:
        raise ValueError(
            "این Strategy به Volume سازگار نیاز دارد؛ برای تمام کندل‌های بسته‌شده باید real_volume مثبت کامل یا tick_volume مثبت کامل موجود باشد. اختلاط دو منبع مجاز نیست."
        )

    events = evaluate_strategy_signals(ordered, strategy)
    atr_values = atr(ordered, strategy.atr_period) if strategy.stop_loss_atr_multiple is not None or strategy.take_profit_atr_multiple is not None else [None] * len(ordered)
    # Signal on a closed candle becomes an action at the next bar open, never the same close.
    actions_by_open_index: dict[int, tuple[int, SignalEvent, Decimal | None]] = {}
    for signal_index, event in enumerate(events[:-1]):
        if event is not None:
            actions_by_open_index[signal_index + 1] = (event.direction, event, atr_values[signal_index])

    half_spread = execution.spread_price / Decimal("2")
    adverse = half_spread + execution.slippage_price_per_side
    commission_one_side = execution.commission_per_lot_per_side * execution.quantity_lots
    notional_factor = execution.contract_size_units_per_lot * execution.quantity_lots
    starting_capital = execution.starting_capital

    position_direction = 0
    entry_index: int | None = None
    entry_time: datetime | None = None
    entry_price: Decimal | None = None
    stop_price: Decimal | None = None
    target_price: Decimal | None = None
    realized_equity = starting_capital
    trades: list[TradeRecord] = []
    raw_equity: list[tuple[datetime, Decimal]] = []

    def close_position(index: int, market_price: Decimal, reason: str) -> None:
        nonlocal position_direction, entry_index, entry_time, entry_price, stop_price, target_price, realized_equity
        if position_direction == 0 or entry_index is None or entry_time is None or entry_price is None:
            return
        exit_price = market_price - adverse if position_direction == 1 else market_price + adverse
        gross = (exit_price - entry_price) * Decimal(position_direction) * notional_factor
        commission = commission_one_side * Decimal("2")
        net = gross - commission
        trades.append(
            TradeRecord(
                sequence=len(trades) + 1,
                direction="LONG" if position_direction == 1 else "SHORT",
                entry_time_utc=_iso_utc(entry_time),
                exit_time_utc=_iso_utc(ordered[index].timestamp_utc),
                entry_price=entry_price,
                exit_price=exit_price,
                quantity_lots=execution.quantity_lots,
                gross_pnl=_money(gross),
                commission=_money(commission),
                net_pnl=_money(net),
                duration_bars=max(0, index - entry_index),
                exit_reason=reason,
            )
        )
        realized_equity += net
        position_direction = 0
        entry_index = None
        entry_time = None
        entry_price = None
        stop_price = None
        target_price = None

    def open_position(index: int, direction: int, market_price: Decimal, signal_atr: Decimal | None) -> None:
        nonlocal position_direction, entry_index, entry_time, entry_price, stop_price, target_price
        if direction not in {-1, 1}:
            return
        position_direction = direction
        entry_index = index
        entry_time = _iso_utc(ordered[index].timestamp_utc)
        entry_price = market_price + adverse if direction == 1 else market_price - adverse
        risk_atr = signal_atr
        stop_distance = risk_atr * strategy.stop_loss_atr_multiple if risk_atr is not None and strategy.stop_loss_atr_multiple is not None else None
        target_distance = risk_atr * strategy.take_profit_atr_multiple if risk_atr is not None and strategy.take_profit_atr_multiple is not None else None
        stop_price = entry_price - stop_distance * Decimal(direction) if stop_distance is not None else None
        target_price = entry_price + target_distance * Decimal(direction) if target_distance is not None else None

    for index, bar in enumerate(ordered):
        desired_action = actions_by_open_index.get(index)
        if desired_action is not None:
            desired_direction, event, signal_atr = desired_action
            if desired_direction != position_direction:
                if position_direction != 0:
                    reason = "SIGNAL_REVERSAL" if desired_direction != 0 else "SIGNAL_EXIT"
                    close_position(index, bar.open, reason)
                if desired_direction != 0:
                    open_position(index, desired_direction, bar.open, signal_atr)

        # OHLC cannot reveal which extreme occurred first. If both stop and target are touched,
        # resolve conservatively in favour of the stop. A gap through a level fills at the open.
        if position_direction != 0:
            stop_hit = stop_price is not None and (bar.low <= stop_price if position_direction == 1 else bar.high >= stop_price)
            target_hit = target_price is not None and (bar.high >= target_price if position_direction == 1 else bar.low <= target_price)
            if stop_hit:
                if position_direction == 1 and bar.open <= stop_price:
                    fill = bar.open
                    reason = "STOP_LOSS_GAP"
                elif position_direction == -1 and bar.open >= stop_price:
                    fill = bar.open
                    reason = "STOP_LOSS_GAP"
                else:
                    fill = stop_price
                    reason = "STOP_LOSS_SAME_BAR_COLLISION" if target_hit else "STOP_LOSS"
                close_position(index, fill, reason)
            elif target_hit:
                if position_direction == 1 and bar.open >= target_price:
                    fill, reason = bar.open, "TAKE_PROFIT_GAP"
                elif position_direction == -1 and bar.open <= target_price:
                    fill, reason = bar.open, "TAKE_PROFIT_GAP"
                else:
                    fill, reason = target_price, "TAKE_PROFIT"
                close_position(index, fill, reason)

        if index == len(ordered) - 1 and position_direction != 0:
            close_position(index, bar.close, "END_OF_TEST")
            marked_equity = realized_equity
        elif position_direction != 0 and entry_price is not None:
            estimated_exit = bar.close - adverse if position_direction == 1 else bar.close + adverse
            unrealized_gross = (estimated_exit - entry_price) * Decimal(position_direction) * notional_factor
            unrealized_net = unrealized_gross - (commission_one_side * Decimal("2"))
            marked_equity = realized_equity + unrealized_net
        else:
            marked_equity = realized_equity
        raw_equity.append((_iso_utc(bar.timestamp_utc), _money(marked_equity)))

    peak = starting_capital
    equity_curve: list[EquityRecord] = []
    max_drawdown = ZERO
    max_drawdown_pct = ZERO
    for sequence, (timestamp, equity) in enumerate(raw_equity):
        peak = max(peak, equity)
        drawdown = max(ZERO, peak - equity)
        drawdown_pct = (drawdown / peak * Decimal("100")) if peak > 0 else ZERO
        max_drawdown = max(max_drawdown, drawdown)
        max_drawdown_pct = max(max_drawdown_pct, drawdown_pct)
        equity_curve.append(EquityRecord(sequence=sequence, timestamp_utc=timestamp, equity=_money(equity), drawdown=_money(drawdown), drawdown_pct=_money(drawdown_pct)))

    wins = [trade.net_pnl for trade in trades if trade.net_pnl > ZERO]
    losses = [trade.net_pnl for trade in trades if trade.net_pnl < ZERO]
    net_total = sum((trade.net_pnl for trade in trades), ZERO)
    gross_total = sum((trade.gross_pnl for trade in trades), ZERO)
    commission_total = sum((trade.commission for trade in trades), ZERO)
    gross_wins = sum(wins, ZERO)
    gross_losses_abs = abs(sum(losses, ZERO))
    final_equity = equity_curve[-1].equity
    profit_factor = gross_wins / gross_losses_abs if gross_losses_abs > ZERO else None
    expectancy = net_total / Decimal(len(trades)) if trades else ZERO
    win_rate = Decimal(len(wins)) / Decimal(len(trades)) * Decimal("100") if trades else ZERO
    return_pct = (final_equity - starting_capital) / starting_capital * Decimal("100")

    metrics: dict[str, Any] = {
        "starting_capital": str(_money(starting_capital)),
        "final_equity": str(_money(final_equity)),
        "net_pnl": str(_money(net_total)),
        "gross_pnl": str(_money(gross_total)),
        "commission_paid": str(_money(commission_total)),
        "total_return_pct": str(_money(return_pct)),
        "trade_count": len(trades),
        "win_count": len(wins),
        "loss_count": len(losses),
        "win_rate_pct": str(_money(win_rate)),
        "profit_factor_net": str(_money(profit_factor)) if profit_factor is not None else None,
        "expectancy_net_per_trade": str(_money(expectancy)),
        "max_drawdown": str(_money(max_drawdown)),
        "max_drawdown_pct": str(_money(max_drawdown_pct)),
        "quote_currency": execution.quote_currency,
        "profit_factor_note": "بر مبنای مجموع سود و زیان خالص معاملات بسته‌شده محاسبه شده است؛ در نبود زیان، null است.",
        "execution_assumptions": {
            "signal_timing": "Signal is evaluated on a closed candle and executed at the next candle open.",
            "costs": "Spread is half-spread per side; slippage is adverse per side; commission is charged on both entry and exit.",
            "risk_levels": "ATR-based stop/target are optional. If stop and target are touched in the same OHLC bar, stop is resolved first; gap exits use the bar open.",
            "end_of_test": "Open position is closed at the final closed bar close.",
            "intrabar_order": "OHLC does not encode intrabar order; same-bar stop/target collision is resolved conservatively.",
        },
    }
    return BacktestResult(metrics=metrics, trades=trades, equity_curve=equity_curve, bars_used=len(ordered), bars_ignored=bars_ignored)
