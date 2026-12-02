from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.domain.live_forward import LiveForwardError, advance_live_state, initial_live_state
from app.domain.indicators import compute_requested_indicators, vwap, vwap_volume_source
from app.domain.market_data import ParsedBar
from app.domain.signals import evaluate_strategy_signals, required_history_bars
from app.domain.backtest import run_backtest
from app.domain.strategy import ExecutionModel, StrategyComponent, StrategyFilter, StrategySpec


def make_bars(count: int = 240) -> list[ParsedBar]:
    start = datetime(2025, 1, 1, tzinfo=UTC)
    bars: list[ParsedBar] = []
    previous = Decimal("2650")
    for index in range(count):
        # Deterministic oscillation with a modest drift; explicitly a test fixture, not market data.
        close = Decimal("2650") + Decimal(index % 17) * Decimal("0.31") - Decimal(index % 11) * Decimal("0.17") + Decimal(index) * Decimal("0.004")
        opened = previous
        bars.append(ParsedBar(
            timestamp_utc=start + timedelta(minutes=15 * index),
            open=opened,
            high=max(opened, close) + Decimal("0.12"),
            low=min(opened, close) - Decimal("0.12"),
            close=close,
            tick_volume=Decimal("100"),
            real_volume=None,
            spread=Decimal("2"),
            is_closed=True,
        ))
        previous = close
    return bars


def make_strategy(strategy_type: str, **kwargs) -> StrategySpec:
    values = {
        "name": f"Test {strategy_type}",
        "instrument_symbol": "XAUUSD",
        "timeframe": "M15",
        "strategy_type": strategy_type,
        "fast_period": 3,
        "slow_period": 8,
        "lookback_period": 8,
        "atr_period": 5,
        "rsi_period": 5,
        "direction_mode": "LONG_SHORT",
    }
    values.update(kwargs)
    return StrategySpec(**values)


def make_execution() -> ExecutionModel:
    return ExecutionModel(
        starting_capital=Decimal("10000"),
        quantity_lots=Decimal("0.1"),
        contract_size_units_per_lot=Decimal("100"),
        spread_price=Decimal("0.2"),
        slippage_price_per_side=Decimal("0.02"),
        commission_per_lot_per_side=Decimal("3.5"),
        quote_currency="USD",
    )


@pytest.mark.parametrize("strategy_type", [
    "EMA_CROSSOVER", "PRICE_ACTION", "TREND_PULLBACK", "VWAP_MEAN_REVERSION",
    "ORB_BREAKOUT", "MOMENTUM", "LIQUIDITY_SWEEP", "ICT_FVG_MSS", "ICT_EQUAL_HIGHS_LOWS",
    "ICT_ORDER_BLOCK", "ICT_PREMIUM_DISCOUNT", "PREVIOUS_PERIOD_BREAKOUT",
])
def test_leaf_strategy_modules_evaluate_deterministically(strategy_type: str) -> None:
    bars = make_bars()
    spec = make_strategy(strategy_type)
    first = evaluate_strategy_signals(bars, spec)
    second = evaluate_strategy_signals(bars, spec)
    assert len(first) == len(bars)
    assert first == second


def test_strategy_mix_supports_confirmation_rules_and_filters() -> None:
    bars = make_bars()
    spec = make_strategy(
        "STRATEGY_MIX",
        components=[
            StrategyComponent(strategy_type="EMA_CROSSOVER", parameters={"fast_period": 3, "slow_period": 8}),
            StrategyComponent(strategy_type="MOMENTUM", parameters={"lookback_period": 5, "momentum_threshold_bps": 1}),
        ],
        combination_mode="N_OF_M",
        min_confirmations=1,
        filters=[StrategyFilter(kind="EMA_TREND", fast_period=3, slow_period=8)],
    )
    events = evaluate_strategy_signals(bars, spec)
    assert len(events) == len(bars)
    assert any(event is not None for event in events)


def test_invalid_strategy_mix_is_rejected() -> None:
    with pytest.raises(ValueError):
        make_strategy("STRATEGY_MIX", components=[StrategyComponent(strategy_type="MOMENTUM")])


def test_forward_state_processes_only_new_closed_bars_from_overlapping_snapshot() -> None:
    bars = make_bars(100)
    strategy = make_strategy("EMA_CROSSOVER")
    execution = make_execution()
    state = initial_live_state(execution)
    advanced, _, last_processed, count = advance_live_state(
        state,
        bars=bars,
        last_processed_bar_utc=bars[79].timestamp_utc,
        strategy=strategy,
        execution=execution,
    )
    assert count == 20
    assert advanced["bars_processed"] == 20
    assert last_processed == bars[-1].timestamp_utc

    repeated, repeated_trades, repeated_timestamp, repeated_count = advance_live_state(
        advanced,
        bars=bars,
        last_processed_bar_utc=last_processed,
        strategy=strategy,
        execution=execution,
    )
    assert repeated_count == 0
    assert repeated_trades == []
    assert repeated == advanced
    assert repeated_timestamp == last_processed


def test_forward_state_fails_safe_when_snapshot_does_not_overlap_last_processed_bar() -> None:
    bars = make_bars(100)
    with pytest.raises(LiveForwardError, match="کندل مرجع"):
        advance_live_state(
            initial_live_state(make_execution()),
            bars=bars[50:],
            last_processed_bar_utc=bars[49].timestamp_utc,
            strategy=make_strategy("EMA_CROSSOVER"),
            execution=make_execution(),
        )


def test_weekly_previous_period_breakout_is_supported_and_hashable() -> None:
    spec = make_strategy("PREVIOUS_PERIOD_BREAKOUT", previous_period="WEEK", session_timezone="Europe/London")
    events = evaluate_strategy_signals(make_bars(400), spec)
    assert len(events) == 400


def test_forward_state_fails_safe_when_processed_bar_is_revised() -> None:
    bars = make_bars(100)
    execution = make_execution()
    state = initial_live_state(execution)
    from app.domain.live_forward import closed_bar_fingerprint

    state["last_processed_bar_fingerprint"] = closed_bar_fingerprint(bars[79])
    revised = list(bars)
    changed = bars[79]
    revised[79] = ParsedBar(
        timestamp_utc=changed.timestamp_utc, open=changed.open, high=changed.high + Decimal("0.05"),
        low=changed.low, close=changed.close, tick_volume=changed.tick_volume,
        real_volume=changed.real_volume, spread=changed.spread, is_closed=True,
    )
    with pytest.raises(LiveForwardError, match="تغییر کرده"):
        advance_live_state(
            state, bars=revised, last_processed_bar_utc=bars[79].timestamp_utc,
            strategy=make_strategy("EMA_CROSSOVER"), execution=execution,
        )


def test_vwap_uses_one_complete_volume_source_and_never_mixes_units() -> None:
    bars = make_bars(5)
    # Real volume is partial; tick volume is complete, so one complete tick series is selected.
    mixed = [
        ParsedBar(
            timestamp_utc=bar.timestamp_utc, open=bar.open, high=bar.high, low=bar.low,
            close=bar.close, tick_volume=Decimal("100"),
            real_volume=Decimal("10") if index != 2 else None,
            spread=bar.spread, is_closed=True,
        )
        for index, bar in enumerate(bars)
    ]
    assert vwap_volume_source(mixed) == "tick_volume"
    result = vwap(mixed, "UTC", "UTC_DAY")
    assert all(value is not None for value in result)

    no_complete_source = [
        ParsedBar(
            timestamp_utc=bar.timestamp_utc, open=bar.open, high=bar.high, low=bar.low,
            close=bar.close, tick_volume=Decimal("100") if index != 3 else None,
            real_volume=Decimal("10") if index == 3 else None,
            spread=bar.spread, is_closed=True,
        )
        for index, bar in enumerate(bars)
    ]
    assert vwap_volume_source(no_complete_source) is None
    assert vwap(no_complete_source, "UTC") == [None] * len(no_complete_source)


def test_vwap_prefers_complete_real_volume_over_tick_volume() -> None:
    bars = make_bars(5)
    complete_real = [
        ParsedBar(
            timestamp_utc=bar.timestamp_utc, open=bar.open, high=bar.high, low=bar.low,
            close=bar.close, tick_volume=Decimal("100"), real_volume=Decimal("10"),
            spread=bar.spread, is_closed=True,
        )
        for bar in bars
    ]
    assert vwap_volume_source(complete_real) == "real_volume"


def test_session_vwap_resets_at_configured_local_start() -> None:
    bars = make_bars(4)
    timestamps = [
        datetime(2025, 1, 2, 8, 0, tzinfo=UTC),
        datetime(2025, 1, 2, 9, 0, tzinfo=UTC),
        datetime(2025, 1, 2, 10, 0, tzinfo=UTC),
        datetime(2025, 1, 2, 11, 0, tzinfo=UTC),
    ]
    prepared = [
        ParsedBar(
            timestamp_utc=timestamps[i], open=bar.open, high=bar.high, low=bar.low,
            close=bar.close, tick_volume=Decimal("100"), real_volume=None,
            spread=bar.spread, is_closed=True,
        )
        for i, bar in enumerate(bars)
    ]
    result = vwap(prepared, "UTC", "SESSION", "09:30")
    assert result[0] is not None and result[1] is not None
    assert result[2] == (prepared[2].high + prepared[2].low + prepared[2].close) / Decimal("3")
    assert result[3] is not None
    assert result[3] != result[2]


def test_bollinger_group_request_returns_all_three_lines() -> None:
    bars = make_bars(30)
    result = compute_requested_indicators(bars, ["BBANDS_20_2"])
    assert set(result) == {"BB_UPPER_20_2", "BB_MIDDLE_20_2", "BB_LOWER_20_2"}
    assert len(result["BB_UPPER_20_2"]) == len(bars)


def test_vwap_strategy_rejects_incomplete_volume_instead_of_silently_emitting_no_signals() -> None:
    bars = make_bars(20)
    broken = list(bars)
    bar = broken[5]
    broken[5] = ParsedBar(
        timestamp_utc=bar.timestamp_utc, open=bar.open, high=bar.high, low=bar.low,
        close=bar.close, tick_volume=None, real_volume=None, spread=bar.spread, is_closed=True,
    )
    with pytest.raises(ValueError, match="Volume کامل و سازگار"):
        evaluate_strategy_signals(broken, make_strategy("VWAP_MEAN_REVERSION"))


def test_filter_composition_all_vs_any_is_explicit_and_deterministic() -> None:
    bars = make_bars(240)
    base = make_strategy("MOMENTUM", momentum_threshold_bps=Decimal("1"))
    strict = base.model_copy(update={
        "filters": [
            StrategyFilter(kind="ATR_MAX", atr_period=5, atr_threshold=Decimal("0.000001")),
            StrategyFilter(kind="RSI_RANGE", rsi_period=5, rsi_min=Decimal("0"), rsi_max=Decimal("100")),
        ],
        "filter_combination_mode": "ALL",
    })
    permissive = strict.model_copy(update={"filter_combination_mode": "ANY"})
    strict_events = evaluate_strategy_signals(bars, strict)
    permissive_events = evaluate_strategy_signals(bars, permissive)
    assert not any(strict_events)
    assert any(permissive_events)


def test_regime_filter_uses_normalized_ema_gap_and_is_deterministic() -> None:
    bars = make_bars(240)
    spec = make_strategy(
        "MOMENTUM",
        momentum_threshold_bps=Decimal("1"),
        filters=[StrategyFilter(kind="REGIME", fast_period=3, slow_period=8, atr_period=5, regime_threshold_atr=Decimal("0.25"))],
    )
    first = evaluate_strategy_signals(bars, spec)
    second = evaluate_strategy_signals(bars, spec)
    assert len(first) == len(bars)
    assert first == second


def test_filter_n_of_m_requires_valid_confirmation_count() -> None:
    with pytest.raises(ValueError, match="filter_min_confirmations"):
        StrategySpec.model_validate({
            **make_strategy("MOMENTUM").model_dump(mode="json"),
            "filters": [StrategyFilter(kind="RSI_RANGE").model_dump(mode="json")],
            "filter_combination_mode": "N_OF_M",
            "filter_min_confirmations": 2,
        })


def test_history_requirement_includes_long_warmup_filters():
    spec = make_strategy(
        "MOMENTUM",
        filters=[StrategyFilter(kind="EMA_TREND", fast_period=50, slow_period=100)],
    )
    assert required_history_bars(spec) >= 102
    with pytest.raises(ValueError, match="حداقل 102 کندل"):
        run_backtest(make_bars(80), spec, make_execution())


def test_forward_session_rejects_snapshot_shorter_than_strategy_warmup():
    bars = make_bars(80)
    strategy = make_strategy(
        "MOMENTUM",
        filters=[StrategyFilter(kind="REGIME", fast_period=50, slow_period=100, atr_period=30)],
    )
    with pytest.raises(LiveForwardError, match="گرم‌شدن Strategy"):
        advance_live_state(
            initial_live_state(make_execution()),
            bars=bars,
            last_processed_bar_utc=bars[20].timestamp_utc,
            strategy=strategy,
            execution=make_execution(),
        )


def test_momentum_only_emits_when_rolling_return_crosses_threshold():
    start = datetime(2025, 1, 1, tzinfo=UTC)
    closes = [Decimal("100")] * 10 + [Decimal("101")] * 10
    bars = []
    previous = closes[0]
    for index, close in enumerate(closes):
        bars.append(ParsedBar(
            timestamp_utc=start + timedelta(minutes=index),
            open=previous,
            high=max(previous, close) + Decimal("0.1"),
            low=min(previous, close) - Decimal("0.1"),
            close=close,
            tick_volume=Decimal("100"),
            real_volume=None,
            spread=Decimal("0.2"),
            is_closed=True,
        ))
        previous = close
    spec = make_strategy("MOMENTUM", lookback_period=5, momentum_threshold_bps=Decimal("5"))
    events = evaluate_strategy_signals(bars, spec)
    momentum_longs = [index for index, event in enumerate(events) if event is not None and event.code == "MOMENTUM_LONG"]
    assert momentum_longs == [10]
