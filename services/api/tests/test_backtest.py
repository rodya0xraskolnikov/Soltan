from datetime import UTC, datetime, timedelta
from decimal import Decimal

from app.domain.backtest import calculate_ema, run_backtest
from app.domain.market_data import ParsedBar
from app.domain.strategy import ExecutionModel, StrategySpec


def make_bars(closes: list[str], *, last_closed: bool = True) -> list[ParsedBar]:
    bars: list[ParsedBar] = []
    previous = Decimal(closes[0])
    start = datetime(2025, 1, 1, tzinfo=UTC)
    for index, raw_close in enumerate(closes):
        close = Decimal(raw_close)
        opened = previous if index else close
        bars.append(
            ParsedBar(
                timestamp_utc=start + timedelta(minutes=index),
                open=opened,
                high=max(opened, close) + Decimal("0.10"),
                low=min(opened, close) - Decimal("0.10"),
                close=close,
                tick_volume=None,
                real_volume=None,
                spread=None,
                is_closed=last_closed if index == len(closes) - 1 else True,
            )
        )
        previous = close
    return bars


def setup():
    spec = StrategySpec(
        name="Test EMA Cross",
        instrument_symbol="XAUUSD",
        timeframe="M1",
        fast_period=2,
        slow_period=4,
        direction_mode="LONG_SHORT",
    )
    execution = ExecutionModel(
        starting_capital=Decimal("10000"),
        quantity_lots=Decimal("1"),
        contract_size_units_per_lot=Decimal("1"),
        spread_price=Decimal("0.2"),
        slippage_price_per_side=Decimal("0.05"),
        commission_per_lot_per_side=Decimal("3.5"),
        quote_currency="USD",
    )
    return spec, execution


def test_backtest_is_reproducible_and_costs_are_explicit() -> None:
    bars = make_bars(["10", "9", "8", "7", "6", "5", "6", "7", "9", "11", "12", "11", "9", "7", "5", "6", "8", "10", "12", "9"])
    spec, execution = setup()
    first = run_backtest(bars, spec, execution)
    second = run_backtest(bars, spec, execution)

    assert first.metrics == second.metrics
    assert first.trades == second.trades
    assert first.equity_curve == second.equity_curve
    assert first.bars_used == len(bars)
    assert first.metrics["commission_paid"] != "0.00000000"
    assert first.metrics["execution_assumptions"]["signal_timing"].startswith("Signal is evaluated")


def test_unknown_or_open_bars_are_not_used_for_signals() -> None:
    bars = make_bars(["10", "9", "8", "7", "6", "5", "6", "7", "9", "11", "12", "11", "9", "7", "5", "6", "8", "10", "12", "9"], last_closed=False)
    spec, execution = setup()
    result = run_backtest(bars, spec, execution)
    assert result.bars_ignored == 1
    assert result.bars_used == len(bars) - 1
    assert result.equity_curve[-1].timestamp_utc == bars[-2].timestamp_utc


def test_spread_and_commission_do_not_improve_net_pnl() -> None:
    bars = make_bars(["10", "9", "8", "7", "6", "5", "6", "7", "9", "11", "12", "11", "9", "7", "5", "6", "8", "10", "12", "9"])
    spec, execution = setup()
    costly = run_backtest(bars, spec, execution)
    free_execution = execution.model_copy(update={
        "spread_price": Decimal("0"),
        "slippage_price_per_side": Decimal("0"),
        "commission_per_lot_per_side": Decimal("0"),
    })
    free = run_backtest(bars, spec, free_execution)
    assert Decimal(costly.metrics["net_pnl"]) <= Decimal(free.metrics["net_pnl"])


def test_trade_entry_uses_next_bar_open_after_cross_signal() -> None:
    closes = ["10", "9", "8", "7", "6", "5", "6", "7", "9", "11", "12", "13"]
    bars = make_bars(closes)
    spec, execution = setup()
    fast = calculate_ema([bar.close for bar in bars], spec.fast_period)
    slow = calculate_ema([bar.close for bar in bars], spec.slow_period)
    signal_index = None
    for index in range(1, len(bars) - 1):
        previous_fast, previous_slow = fast[index - 1], slow[index - 1]
        current_fast, current_slow = fast[index], slow[index]
        if None in (previous_fast, previous_slow, current_fast, current_slow):
            continue
        if previous_fast <= previous_slow and current_fast > current_slow:
            signal_index = index
            break
    assert signal_index is not None
    result = run_backtest(bars, spec, execution)
    assert result.trades
    assert result.trades[0].entry_time_utc == bars[signal_index + 1].timestamp_utc
