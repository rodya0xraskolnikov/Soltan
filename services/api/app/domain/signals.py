from dataclasses import dataclass
from datetime import datetime, time
from decimal import Decimal
from zoneinfo import ZoneInfo

from .indicators import atr, ema, rsi, vwap, vwap_volume_source
from .market_data import ParsedBar, TIMEFRAME_MINUTES
from .strategy import StrategyComponent, StrategyFilter, StrategySpec

ZERO = Decimal("0")
ONE = Decimal("1")


@dataclass(frozen=True, slots=True)
class SignalEvent:
    timestamp_utc: datetime
    direction: int  # 1=long, -1=short, 0=flat/exit
    code: str
    reason: str


def _price_action_signals(bars: list[ParsedBar], pattern: str, direction_mode: str) -> list[SignalEvent | None]:
    output: list[SignalEvent | None] = [None] * len(bars)
    for i in range(1, len(bars)):
        previous, current = bars[i - 1], bars[i]
        body = abs(current.close - current.open)
        full_range = max(current.high - current.low, Decimal("0.00000001"))
        lower_wick = min(current.open, current.close) - current.low
        upper_wick = current.high - max(current.open, current.close)
        bullish_engulf = (
            previous.close < previous.open and current.close > current.open
            and current.open <= previous.close and current.close >= previous.open
        )
        bearish_engulf = (
            previous.close > previous.open and current.close < current.open
            and current.open >= previous.close and current.close <= previous.open
        )
        bullish_pin = lower_wick >= body * Decimal("2") and lower_wick / full_range >= Decimal("0.55") and current.close >= current.low + full_range * Decimal("0.65")
        bearish_pin = upper_wick >= body * Decimal("2") and upper_wick / full_range >= Decimal("0.55") and current.close <= current.low + full_range * Decimal("0.35")
        long_match = (pattern in {"ENGULFING", "BOTH"} and bullish_engulf) or (pattern in {"PIN_BAR", "BOTH"} and bullish_pin)
        short_match = (pattern in {"ENGULFING", "BOTH"} and bearish_engulf) or (pattern in {"PIN_BAR", "BOTH"} and bearish_pin)
        if long_match:
            output[i] = SignalEvent(current.timestamp_utc, 1, "PRICE_ACTION_BULLISH", "الگوی صعودی کندل طبق معیار بدنه/سایه بسته‌شده تأیید شد.")
        elif short_match:
            output[i] = SignalEvent(current.timestamp_utc, -1 if direction_mode == "LONG_SHORT" else 0, "PRICE_ACTION_BEARISH", "الگوی نزولی کندل طبق معیار بدنه/سایه بسته‌شده تأیید شد.")
    return output


def _orb_signals(bars: list[ParsedBar], timeframe: str, start_text: str, duration_minutes: int, timezone_name: str, direction_mode: str) -> list[SignalEvent | None]:
    zone = ZoneInfo(timezone_name)
    start_time = time.fromisoformat(start_text)
    minutes_per_bar = TIMEFRAME_MINUTES[timeframe]
    grouped: dict[object, list[int]] = {}
    local_datetimes = [bar.timestamp_utc.astimezone(zone) for bar in bars]
    for index, local_dt in enumerate(local_datetimes):
        grouped.setdefault(local_dt.date(), []).append(index)
    output: list[SignalEvent | None] = [None] * len(bars)
    for day, indexes in grouped.items():
        opening = datetime.combine(day, start_time, tzinfo=zone)
        end = opening.timestamp() + duration_minutes * 60
        opening_indexes = [i for i in indexes if opening.timestamp() <= local_datetimes[i].timestamp() < end]
        if not opening_indexes or sum(1 for i in opening_indexes if bars[i].is_closed is True) < max(1, duration_minutes // minutes_per_bar):
            continue
        range_high = max(bars[i].high for i in opening_indexes if bars[i].is_closed is True)
        range_low = min(bars[i].low for i in opening_indexes if bars[i].is_closed is True)
        eligible = [i for i in indexes if local_datetimes[i].timestamp() >= end and bars[i].is_closed is True]
        for index in eligible:
            prior_close = bars[index - 1].close if index > 0 else bars[index].open
            if prior_close <= range_high and bars[index].close > range_high:
                output[index] = SignalEvent(bars[index].timestamp_utc, 1, "ORB_BREAKOUT_LONG", f"شکست بسته‌شده بالای سقف Opening Range ({range_high}).")
            elif prior_close >= range_low and bars[index].close < range_low:
                output[index] = SignalEvent(bars[index].timestamp_utc, -1 if direction_mode == "LONG_SHORT" else 0, "ORB_BREAKOUT_SHORT", f"شکست بسته‌شده زیر کف Opening Range ({range_low}).")
    return output


def _leaf_signals(bars: list[ParsedBar], spec: StrategySpec) -> list[SignalEvent | None]:
    n = len(bars)
    result: list[SignalEvent | None] = [None] * n
    closes = [bar.close for bar in bars]
    fast = ema(closes, spec.fast_period)
    slow = ema(closes, spec.slow_period)
    atr_values = atr(bars, spec.atr_period)

    if spec.strategy_type == "EMA_CROSSOVER":
        for i in range(1, n):
            values = (fast[i - 1], slow[i - 1], fast[i], slow[i])
            if any(item is None for item in values):
                continue
            pf, ps, cf, cs = values
            if pf <= ps and cf > cs:
                result[i] = SignalEvent(bars[i].timestamp_utc, 1, "EMA_CROSS_UP", "EMA سریع در کندل بسته‌شده، EMA آهسته را رو به بالا قطع کرد.")
            elif pf >= ps and cf < cs:
                result[i] = SignalEvent(bars[i].timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "EMA_CROSS_DOWN", "EMA سریع در کندل بسته‌شده، EMA آهسته را رو به پایین قطع کرد.")
        return result

    if spec.strategy_type == "PRICE_ACTION":
        return _price_action_signals(bars, spec.price_action_pattern, spec.direction_mode)

    if spec.strategy_type == "TREND_PULLBACK":
        for i in range(1, n):
            if fast[i] is None or slow[i] is None:
                continue
            bar = bars[i]
            if fast[i] > slow[i] and bar.low <= fast[i] <= bar.close and bar.close > bar.open:
                result[i] = SignalEvent(bar.timestamp_utc, 1, "TREND_PULLBACK_LONG", "روند EMA صعودی است؛ کندل بسته‌شده پس از لمس EMA سریع بالای آن بسته شد.")
            elif fast[i] < slow[i] and bar.high >= fast[i] >= bar.close and bar.close < bar.open:
                result[i] = SignalEvent(bar.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "TREND_PULLBACK_SHORT", "روند EMA نزولی است؛ کندل بسته‌شده پس از برگشت به EMA سریع زیر آن بسته شد.")
        return result

    if spec.strategy_type == "VWAP_MEAN_REVERSION":
        vwap_values = vwap(bars, spec.session_timezone, spec.vwap_reset, spec.vwap_session_start)
        for i, bar in enumerate(bars):
            current_vwap, current_atr = vwap_values[i], atr_values[i]
            if current_vwap is None or current_atr is None:
                continue
            band = current_atr * spec.vwap_deviation_atr
            if bar.low <= current_vwap - band and bar.close > current_vwap - band and bar.close > bar.open:
                result[i] = SignalEvent(bar.timestamp_utc, 1, "VWAP_REVERSION_LONG", "قیمت از باند پایین VWAP به داخل برگشت؛ حجم و ATR موجود است.")
            elif bar.high >= current_vwap + band and bar.close < current_vwap + band and bar.close < bar.open:
                result[i] = SignalEvent(bar.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "VWAP_REVERSION_SHORT", "قیمت از باند بالای VWAP به داخل برگشت؛ حجم و ATR موجود است.")
        return result

    if spec.strategy_type == "ORB_BREAKOUT":
        return _orb_signals(bars, spec.timeframe, spec.orb_session_start, spec.orb_duration_minutes, spec.session_timezone, spec.direction_mode)

    if spec.strategy_type == "MOMENTUM":
        lb = spec.lookback_period
        # Emit an event only when rolling momentum crosses a threshold. Emitting on
        # every bar that remains above/below threshold creates repeated entries and
        # overstates a strategy's activity after stop/target exits.
        for i in range(lb + 1, n):
            current_base = closes[i - lb]
            previous_base = closes[i - lb - 1]
            if current_base <= ZERO or previous_base <= ZERO:
                continue
            current_return_bps = (closes[i] - current_base) / current_base * Decimal("10000")
            previous_return_bps = (closes[i - 1] - previous_base) / previous_base * Decimal("10000")
            threshold = spec.momentum_threshold_bps
            crossed_up = current_return_bps >= threshold and previous_return_bps < threshold
            crossed_down = current_return_bps <= -threshold and previous_return_bps > -threshold
            if crossed_up:
                result[i] = SignalEvent(
                    bars[i].timestamp_utc, 1, "MOMENTUM_LONG",
                    f"بازده {lb} کندلی از آستانه مثبت عبور کرد و به {current_return_bps.quantize(Decimal('0.01'))} bps رسید.",
                )
            elif crossed_down:
                result[i] = SignalEvent(
                    bars[i].timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "MOMENTUM_SHORT",
                    f"بازده {lb} کندلی از آستانه منفی عبور کرد و به {current_return_bps.quantize(Decimal('0.01'))} bps رسید.",
                )
        return result

    if spec.strategy_type == "LIQUIDITY_SWEEP":
        lb = spec.lookback_period
        for i in range(lb, n):
            prior_high = max(bar.high for bar in bars[i - lb:i])
            prior_low = min(bar.low for bar in bars[i - lb:i])
            bar = bars[i]
            if bar.high > prior_high and bar.close < prior_high:
                result[i] = SignalEvent(bar.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "LIQUIDITY_SWEEP_BUY_SIDE", "نفوذ در سقف بازه قبلی و بسته‌شدن زیر سطح مشاهده شد؛ برگشت قطعی فرض نمی‌شود.")
            elif bar.low < prior_low and bar.close > prior_low:
                result[i] = SignalEvent(bar.timestamp_utc, 1, "LIQUIDITY_SWEEP_SELL_SIDE", "نفوذ در کف بازه قبلی و بسته‌شدن بالای سطح مشاهده شد؛ برگشت قطعی فرض نمی‌شود.")
        return result

    if spec.strategy_type == "ICT_FVG_MSS":
        lb = spec.lookback_period
        bullish_zones: list[tuple[int, Decimal, Decimal]] = []
        bearish_zones: list[tuple[int, Decimal, Decimal]] = []
        for i in range(2, n):
            if bars[i].low > bars[i - 2].high:
                bullish_zones.append((i, bars[i - 2].high, bars[i].low))
            if bars[i].high < bars[i - 2].low:
                bearish_zones.append((i, bars[i].high, bars[i - 2].low))
            if i < lb:
                continue
            prior_high = max(bar.high for bar in bars[i - lb:i])
            prior_low = min(bar.low for bar in bars[i - lb:i])
            current = bars[i]
            bullish_retest = any(created < i and current.low <= zone_high and current.close > zone_high for created, zone_low, zone_high in bullish_zones[-20:] if current.low <= zone_high and current.high >= zone_low)
            bearish_retest = any(created < i and current.high >= zone_low and current.close < zone_low for created, zone_low, zone_high in bearish_zones[-20:] if current.low <= zone_high and current.high >= zone_low)
            if bullish_retest and current.close > prior_high:
                result[i] = SignalEvent(current.timestamp_utc, 1, "ICT_BULLISH_FVG_MSS", "Retest ناحیه FVG صعودی همراه با شکست ساختار سقف بازه گذشته تأیید شد.")
            elif bearish_retest and current.close < prior_low:
                result[i] = SignalEvent(current.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "ICT_BEARISH_FVG_MSS", "Retest ناحیه FVG نزولی همراه با شکست ساختار کف بازه گذشته تأیید شد.")
        return result

    if spec.strategy_type == "ICT_EQUAL_HIGHS_LOWS":
        lb = spec.lookback_period
        tolerance_multiple = spec.equality_tolerance_atr
        for i in range(lb, n):
            prior = bars[i - lb:i]
            current = bars[i]
            current_atr = atr_values[i]
            if current_atr is None or current_atr <= ZERO:
                continue
            tolerance = current_atr * tolerance_multiple
            highs = sorted(bar.high for bar in prior)
            lows = sorted(bar.low for bar in prior)
            high_pairs = zip(highs[:-1], highs[1:])
            low_pairs = zip(lows[:-1], lows[1:])
            equal_high_level = next(
                ((left + right) / Decimal("2") for left, right in reversed(list(high_pairs)) if right - left <= tolerance),
                None,
            )
            equal_low_level = next(
                ((left + right) / Decimal("2") for left, right in reversed(list(low_pairs)) if right - left <= tolerance),
                None,
            )
            if equal_high_level is not None and current.high > equal_high_level and current.close < equal_high_level:
                result[i] = SignalEvent(current.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "ICT_EQUAL_HIGH_SWEEP", "قیمت از خوشه سقف‌های تقریباً برابر عبور کرد و زیر سطح بسته شد؛ برگشت قطعی فرض نمی‌شود.")
            elif equal_low_level is not None and current.low < equal_low_level and current.close > equal_low_level:
                result[i] = SignalEvent(current.timestamp_utc, 1, "ICT_EQUAL_LOW_SWEEP", "قیمت از خوشه کف‌های تقریباً برابر عبور کرد و بالای سطح بسته شد؛ برگشت قطعی فرض نمی‌شود.")
        return result

    if spec.strategy_type == "ICT_ORDER_BLOCK":
        lb = spec.lookback_period
        bullish_zones: list[tuple[int, Decimal, Decimal]] = []
        bearish_zones: list[tuple[int, Decimal, Decimal]] = []
        for i in range(lb, n):
            current = bars[i]
            active_bull = [zone for zone in bullish_zones[-20:] if zone[0] < i and current.low <= zone[2] and current.close > zone[2]]
            active_bear = [zone for zone in bearish_zones[-20:] if zone[0] < i and current.high >= zone[1] and current.close < zone[1]]
            if active_bull:
                result[i] = SignalEvent(current.timestamp_utc, 1, "ICT_BULLISH_ORDER_BLOCK_MITIGATION", "بازآزمایی ناحیه تقاضای تعریف‌شده از آخرین کندل نزولی پیش از شکست ساختار، با بسته‌شدن بالای مرز ناحیه.")
            elif active_bear:
                result[i] = SignalEvent(current.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "ICT_BEARISH_ORDER_BLOCK_MITIGATION", "بازآزمایی ناحیه عرضه تعریف‌شده از آخرین کندل صعودی پیش از شکست ساختار، با بسته‌شدن زیر مرز ناحیه.")

            prior = bars[i - lb:i]
            prior_high = max(bar.high for bar in prior)
            prior_low = min(bar.low for bar in prior)
            if current.close > prior_high and current.close > current.open:
                origin = next((bar for bar in reversed(prior) if bar.close < bar.open), None)
                if origin is not None:
                    bullish_zones.append((i, origin.low, origin.open))
            elif current.close < prior_low and current.close < current.open:
                origin = next((bar for bar in reversed(prior) if bar.close > bar.open), None)
                if origin is not None:
                    bearish_zones.append((i, origin.open, origin.high))
        return result

    if spec.strategy_type == "ICT_PREMIUM_DISCOUNT":
        lb = spec.lookback_period
        for i in range(lb, n):
            prior = bars[i - lb:i]
            current = bars[i]
            range_high = max(bar.high for bar in prior)
            range_low = min(bar.low for bar in prior)
            span = range_high - range_low
            if span <= ZERO:
                continue
            position = (current.close - range_low) / span
            # Signals use the prior range only. No future swing or confirmed pivot is inferred.
            if position <= Decimal("0.25") and current.close > current.open:
                result[i] = SignalEvent(current.timestamp_utc, 1, "ICT_DISCOUNT_RECLAIM", "بسته‌شدن صعودی در یک‌چهارم پایینی دامنه نگاه‌به‌عقب.")
            elif position >= Decimal("0.75") and current.close < current.open:
                result[i] = SignalEvent(current.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "ICT_PREMIUM_REJECTION", "بسته‌شدن نزولی در یک‌چهارم بالایی دامنه نگاه‌به‌عقب.")
        return result

    if spec.strategy_type == "PREVIOUS_PERIOD_BREAKOUT":
        zone = ZoneInfo(spec.session_timezone)
        local_dates = [bar.timestamp_utc.astimezone(zone).date() for bar in bars]
        if spec.previous_period == "WEEK":
            periods = [(date.isocalendar().year, date.isocalendar().week) for date in local_dates]
        else:
            periods = local_dates
        grouped_indices: dict[object, list[int]] = {}
        for index, period in enumerate(periods):
            grouped_indices.setdefault(period, []).append(index)
        ordered_periods = list(dict.fromkeys(periods))
        prior_levels: dict[object, tuple[Decimal, Decimal]] = {}
        for period_index in range(1, len(ordered_periods)):
            previous_period_key = ordered_periods[period_index - 1]
            current_period_key = ordered_periods[period_index]
            previous_bars = [bars[index] for index in grouped_indices[previous_period_key]]
            prior_levels[current_period_key] = (max(item.high for item in previous_bars), min(item.low for item in previous_bars))
        for index, bar in enumerate(bars):
            levels = prior_levels.get(periods[index])
            if levels is None:
                continue
            prior_high, prior_low = levels
            prior_close = bars[index - 1].close if index > 0 else bar.open
            period_label = "هفته" if spec.previous_period == "WEEK" else "روز"
            if prior_close <= prior_high and bar.close > prior_high:
                result[index] = SignalEvent(bar.timestamp_utc, 1, "PRIOR_PERIOD_HIGH_BREAKOUT", f"بسته‌شدن قیمت بالای سقف {period_label} قبلی بر اساس Timezone تنظیم‌شده.")
            elif prior_close >= prior_low and bar.close < prior_low:
                result[index] = SignalEvent(bar.timestamp_utc, -1 if spec.direction_mode == "LONG_SHORT" else 0, "PRIOR_PERIOD_LOW_BREAKOUT", f"بسته‌شدن قیمت زیر کف {period_label} قبلی بر اساس Timezone تنظیم‌شده.")
        return result

    raise ValueError(f"Strategy type {spec.strategy_type} is not executable by the strategy engine.")


def _component_spec(parent: StrategySpec, component: StrategyComponent) -> StrategySpec:
    values: dict[str, object] = {
        "schema_version": parent.schema_version,
        "name": f"{parent.name} / {component.strategy_type}",
        "instrument_symbol": parent.instrument_symbol,
        "timeframe": parent.timeframe,
        "strategy_type": component.strategy_type,
        "direction_mode": parent.direction_mode,
        "filters": [],
        "components": [],
    }
    values.update(component.parameters)
    return StrategySpec.model_validate(values)


def _filter_passes(filter_spec: StrategyFilter, bars: list[ParsedBar], index: int, direction: int, cache: dict[tuple[str, int, int], list[Decimal | None]], spec: StrategySpec) -> bool:
    close_key = ("CLOSES", 0, 0)
    if close_key not in cache:
        cache[close_key] = [bar.close for bar in bars]
    closes = cache[close_key]
    if filter_spec.kind == "EMA_TREND":
        key_fast = ("EMA", filter_spec.fast_period, 0)
        key_slow = ("EMA", filter_spec.slow_period, 0)
        if key_fast not in cache:
            cache[key_fast] = ema(closes, filter_spec.fast_period)
        if key_slow not in cache:
            cache[key_slow] = ema(closes, filter_spec.slow_period)
        fast_values, slow_values = cache[key_fast], cache[key_slow]
        if fast_values[index] is None or slow_values[index] is None:
            return False
        return fast_values[index] > slow_values[index] if direction >= 0 else fast_values[index] < slow_values[index]
    if filter_spec.kind == "RSI_RANGE":
        key = ("RSI", filter_spec.rsi_period, 0)
        if key not in cache:
            cache[key] = rsi(closes, filter_spec.rsi_period)
        value = cache[key][index]
        return value is not None and filter_spec.rsi_min <= value <= filter_spec.rsi_max
    if filter_spec.kind == "VWAP_SIDE":
        key = ("VWAP", 0, 0)
        if key not in cache:
            cache[key] = vwap(bars, spec.session_timezone, spec.vwap_reset, spec.vwap_session_start)
        value = cache[key][index]
        return value is not None and (bars[index].close >= value if direction >= 0 else bars[index].close <= value)
    if filter_spec.kind in {"SESSION", "KILL_ZONE"}:
        if filter_spec.kind == "KILL_ZONE":
            if filter_spec.kill_zone == "LONDON":
                zone_name, start_text, end_text = "Europe/London", "07:00", "10:00"
            elif filter_spec.kill_zone == "NEW_YORK":
                zone_name, start_text, end_text = "America/New_York", "07:00", "10:00"
            else:
                zone_name, start_text, end_text = "America/New_York", "08:00", "11:00"
        else:
            zone_name, start_text, end_text = filter_spec.session_timezone, filter_spec.session_start, filter_spec.session_end
        local_dt = bars[index].timestamp_utc.astimezone(ZoneInfo(zone_name))
        start = time.fromisoformat(start_text)
        end = time.fromisoformat(end_text)
        current = local_dt.timetz().replace(tzinfo=None)
        return start <= current <= end if start <= end else current >= start or current <= end
    if filter_spec.kind == "REGIME":
        key_fast = ("EMA", filter_spec.fast_period, 0)
        key_slow = ("EMA", filter_spec.slow_period, 0)
        key_atr = ("ATR", filter_spec.atr_period, 0)
        if key_fast not in cache:
            cache[key_fast] = ema(closes, filter_spec.fast_period)
        if key_slow not in cache:
            cache[key_slow] = ema(closes, filter_spec.slow_period)
        if key_atr not in cache:
            cache[key_atr] = atr(bars, filter_spec.atr_period)
        fast_value, slow_value, atr_value = cache[key_fast][index], cache[key_slow][index], cache[key_atr][index]
        if fast_value is None or slow_value is None or atr_value is None or atr_value <= ZERO:
            return False
        normalized_gap = abs(fast_value - slow_value) / atr_value
        trending = normalized_gap >= filter_spec.regime_threshold_atr
        if filter_spec.regime_mode == "RANGING":
            return not trending
        aligned = fast_value > slow_value if direction >= 0 else fast_value < slow_value
        return trending and aligned
    if filter_spec.kind in {"ATR_MIN", "ATR_MAX"}:
        key = ("ATR", filter_spec.atr_period, 0)
        if key not in cache:
            cache[key] = atr(bars, filter_spec.atr_period)
        value = cache[key][index]
        if value is None:
            return False
        return value >= filter_spec.atr_threshold if filter_spec.kind == "ATR_MIN" else value <= filter_spec.atr_threshold
    return False


def required_history_bars(spec: StrategySpec) -> int:
    """Return the warm-up history required to make at least one signal evaluable.

    The requirement includes both the selected strategy and every configured filter.
    This prevents a technically valid but too-short dataset from silently producing
    zero signals because an indicator has not warmed up yet.
    """
    required_by_strategy = {
        "EMA_CROSSOVER": spec.slow_period + 2,
        "PRICE_ACTION": 3,
        "TREND_PULLBACK": spec.slow_period + 2,
        "VWAP_MEAN_REVERSION": spec.atr_period + 2,
        "ORB_BREAKOUT": max(3, spec.orb_duration_minutes // TIMEFRAME_MINUTES[spec.timeframe] + 2),
        "MOMENTUM": spec.lookback_period + 2,
        "LIQUIDITY_SWEEP": spec.lookback_period + 2,
        "ICT_FVG_MSS": spec.lookback_period + 3,
        "ICT_EQUAL_HIGHS_LOWS": max(spec.lookback_period, spec.atr_period) + 2,
        "ICT_ORDER_BLOCK": spec.lookback_period + 2,
        "ICT_PREMIUM_DISCOUNT": spec.lookback_period + 2,
        "PREVIOUS_PERIOD_BREAKOUT": 3,
        "STRATEGY_MIX": max(spec.slow_period, spec.lookback_period, spec.atr_period) + 3,
    }
    requirements = [required_by_strategy[spec.strategy_type]]

    if spec.strategy_type == "STRATEGY_MIX":
        for component in spec.components:
            parameters = component.parameters
            if "slow_period" in parameters:
                requirements.append(int(parameters["slow_period"]) + 2)
            if "lookback_period" in parameters:
                requirements.append(int(parameters["lookback_period"]) + 3)
            if component.strategy_type == "VWAP_MEAN_REVERSION":
                requirements.append(int(parameters.get("atr_period", spec.atr_period)) + 2)
            if component.strategy_type == "ICT_EQUAL_HIGHS_LOWS":
                requirements.append(max(int(parameters.get("lookback_period", spec.lookback_period)), spec.atr_period) + 2)

    for rule in spec.filters:
        if rule.kind in {"EMA_TREND", "REGIME"}:
            requirements.append(rule.slow_period + 2)
        if rule.kind == "RSI_RANGE":
            requirements.append(rule.rsi_period + 2)
        if rule.kind in {"ATR_MIN", "ATR_MAX", "REGIME"}:
            requirements.append(rule.atr_period + 2)

    if spec.stop_loss_atr_multiple is not None or spec.take_profit_atr_multiple is not None:
        requirements.append(spec.atr_period + 2)

    return max(requirements)


def evaluate_strategy_signals(bars: list[ParsedBar], spec: StrategySpec) -> list[SignalEvent | None]:
    closed_bars = [bar for bar in bars if bar.is_closed is True]
    if len(closed_bars) != len(bars):
        # Explicit callers must pass only closed candles so returned indices stay unambiguous.
        raise ValueError("Strategy evaluation accepts closed bars only.")
    requires_vwap = (
        spec.strategy_type == "VWAP_MEAN_REVERSION"
        or any(rule.kind == "VWAP_SIDE" for rule in spec.filters)
        or (spec.strategy_type == "STRATEGY_MIX" and any(component.strategy_type == "VWAP_MEAN_REVERSION" for component in spec.components))
    )
    if requires_vwap and vwap_volume_source(bars) is None:
        raise ValueError(
            "این Strategy به VWAP نیاز دارد اما Volume کامل و سازگار نیست؛ تمام کندل‌ها باید real_volume مثبت کامل یا tick_volume مثبت کامل داشته باشند. دو منبع با هم مخلوط نمی‌شوند."
        )
    if spec.strategy_type == "STRATEGY_MIX":
        component_series = [_leaf_signals(bars, _component_spec(spec, component)) for component in spec.components]
        output: list[SignalEvent | None] = [None] * len(bars)
        for index, bar in enumerate(bars):
            directional: dict[int, list[SignalEvent]] = {1: [], -1: []}
            for series in component_series:
                event = series[index]
                if event is not None and event.direction in {-1, 1}:
                    directional[event.direction].append(event)
            required = len(spec.components) if spec.combination_mode == "ALL" else (1 if spec.combination_mode == "ANY" else spec.min_confirmations)
            long_events, short_events = directional[1], directional[-1]
            if len(long_events) >= required and len(long_events) > len(short_events):
                output[index] = SignalEvent(bar.timestamp_utc, 1, "STRATEGY_MIX_LONG", f"تأیید ترکیبی {len(long_events)}/{len(spec.components)}: " + "; ".join(e.code for e in long_events))
            elif len(short_events) >= required and len(short_events) > len(long_events) and spec.direction_mode == "LONG_SHORT":
                output[index] = SignalEvent(bar.timestamp_utc, -1, "STRATEGY_MIX_SHORT", f"تأیید ترکیبی {len(short_events)}/{len(spec.components)}: " + "; ".join(e.code for e in short_events))
    else:
        output = _leaf_signals(bars, spec)

    if not spec.filters:
        return output
    cache: dict[tuple[str, int, int], list[Decimal | None]] = {}
    filtered: list[SignalEvent | None] = []
    required_filter_passes = (
        len(spec.filters) if spec.filter_combination_mode == "ALL"
        else 1 if spec.filter_combination_mode == "ANY"
        else spec.filter_min_confirmations
    )
    for index, event in enumerate(output):
        if event is None or event.direction == 0:
            filtered.append(event)
            continue
        pass_count = sum(_filter_passes(rule, bars, index, event.direction, cache, spec) for rule in spec.filters)
        filtered.append(event if pass_count >= required_filter_passes else None)
    return filtered
