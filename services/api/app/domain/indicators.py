from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal, InvalidOperation
from statistics import mean
from zoneinfo import ZoneInfo

from .market_data import ParsedBar

ZERO = Decimal("0")
ONE = Decimal("1")


def ema(values: list[Decimal], period: int) -> list[Decimal | None]:
    if period < 2:
        raise ValueError("EMA period must be at least 2")
    result: list[Decimal | None] = [None] * len(values)
    if len(values) < period:
        return result
    previous = sum(values[:period], ZERO) / Decimal(period)
    result[period - 1] = previous
    alpha = Decimal("2") / Decimal(period + 1)
    for index in range(period, len(values)):
        previous = values[index] * alpha + previous * (ONE - alpha)
        result[index] = previous
    return result


def sma(values: list[Decimal], period: int) -> list[Decimal | None]:
    if period < 2:
        raise ValueError("SMA period must be at least 2")
    result: list[Decimal | None] = [None] * len(values)
    running = ZERO
    for index, value in enumerate(values):
        running += value
        if index >= period:
            running -= values[index - period]
        if index >= period - 1:
            result[index] = running / Decimal(period)
    return result


def atr(bars: list[ParsedBar], period: int = 14) -> list[Decimal | None]:
    if period < 2:
        raise ValueError("ATR period must be at least 2")
    true_ranges: list[Decimal] = []
    for index, bar in enumerate(bars):
        if index == 0:
            true_ranges.append(bar.high - bar.low)
            continue
        previous_close = bars[index - 1].close
        true_ranges.append(max(bar.high - bar.low, abs(bar.high - previous_close), abs(bar.low - previous_close)))
    return sma(true_ranges, period)


def rsi(values: list[Decimal], period: int = 14) -> list[Decimal | None]:
    if period < 2:
        raise ValueError("RSI period must be at least 2")
    result: list[Decimal | None] = [None] * len(values)
    if len(values) <= period:
        return result
    gains = [max(values[i] - values[i - 1], ZERO) for i in range(1, len(values))]
    losses = [max(values[i - 1] - values[i], ZERO) for i in range(1, len(values))]
    avg_gain = sum(gains[:period], ZERO) / Decimal(period)
    avg_loss = sum(losses[:period], ZERO) / Decimal(period)

    def value(gain: Decimal, loss: Decimal) -> Decimal:
        if loss == ZERO:
            return Decimal("100") if gain > ZERO else Decimal("50")
        rs = gain / loss
        return Decimal("100") - (Decimal("100") / (ONE + rs))

    result[period] = value(avg_gain, avg_loss)
    for index in range(period + 1, len(values)):
        delta_index = index - 1
        avg_gain = (avg_gain * Decimal(period - 1) + gains[delta_index]) / Decimal(period)
        avg_loss = (avg_loss * Decimal(period - 1) + losses[delta_index]) / Decimal(period)
        result[index] = value(avg_gain, avg_loss)
    return result


def vwap_volume_source(bars: list[ParsedBar]) -> str | None:
    """Return one consistent volume column for the complete series, or None.

    MT5 CFD feeds commonly expose tick volume instead of exchange-traded volume.
    Choosing a source per row silently mixes incomparable units and produces a
    mathematically plausible but invalid VWAP. Prefer complete real volume, then
    complete tick volume; never mix the two within a series.
    """
    if not bars:
        return None
    if all(bar.real_volume is not None and bar.real_volume > ZERO for bar in bars):
        return "real_volume"
    if all(bar.tick_volume is not None and bar.tick_volume > ZERO for bar in bars):
        return "tick_volume"
    return None


def vwap(
    bars: list[ParsedBar],
    timezone_name: str = "UTC",
    reset: str = "SESSION",
    session_start: str = "00:00",
) -> list[Decimal | None]:
    """Calculate VWAP using one consistent volume source and an explicit reset.

    `SESSION` resets at the configured wall-clock time in `timezone_name`.
    `UTC_DAY` resets at 00:00 UTC. If the dataset does not have one complete,
    positive volume source, the whole VWAP series is unavailable rather than
    treating missing volume as zero or stitching real/tick volume together.
    """
    if reset not in {"SESSION", "UTC_DAY"}:
        raise ValueError("VWAP reset must be SESSION or UTC_DAY")
    try:
        reset_time = time.fromisoformat(session_start)
    except ValueError as exc:
        raise ValueError("VWAP session_start باید در قالب HH:MM باشد.") from exc
    if reset_time.second or reset_time.microsecond or reset_time.tzinfo is not None:
        raise ValueError("VWAP session_start باید در قالب HH:MM باشد.")
    volume_source = vwap_volume_source(bars)
    if volume_source is None:
        return [None] * len(bars)

    zone = ZoneInfo(timezone_name if reset == "SESSION" else "UTC")
    accumulated_pv: dict[object, Decimal] = defaultdict(lambda: ZERO)
    accumulated_volume: dict[object, Decimal] = defaultdict(lambda: ZERO)
    result: list[Decimal | None] = []
    for bar in bars:
        local_dt = bar.timestamp_utc.astimezone(zone)
        session_key = local_dt.date()
        if reset == "SESSION" and local_dt.timetz().replace(tzinfo=None) < reset_time:
            session_key -= timedelta(days=1)
        volume = bar.real_volume if volume_source == "real_volume" else bar.tick_volume
        # Source completeness was verified above; this guard protects the numeric
        # contract if a future ParsedBar adapter violates it.
        if volume is None or volume <= ZERO:
            return [None] * len(bars)
        typical_price = (bar.high + bar.low + bar.close) / Decimal("3")
        accumulated_pv[session_key] += typical_price * volume
        accumulated_volume[session_key] += volume
        result.append(accumulated_pv[session_key] / accumulated_volume[session_key])
    return result


def bollinger(values: list[Decimal], period: int = 20, deviations: Decimal = Decimal("2")) -> tuple[list[Decimal | None], list[Decimal | None], list[Decimal | None]]:
    middle = sma(values, period)
    upper: list[Decimal | None] = [None] * len(values)
    lower: list[Decimal | None] = [None] * len(values)
    for index in range(period - 1, len(values)):
        window = values[index - period + 1:index + 1]
        avg = middle[index]
        if avg is None:
            continue
        variance = sum(((item - avg) ** 2 for item in window), ZERO) / Decimal(period)
        std = variance.sqrt()
        upper[index] = avg + deviations * std
        lower[index] = avg - deviations * std
    return upper, middle, lower


def macd(values: list[Decimal], fast_period: int = 12, slow_period: int = 26, signal_period: int = 9) -> tuple[list[Decimal | None], list[Decimal | None]]:
    if fast_period >= slow_period:
        raise ValueError("MACD fast period must be less than slow period")
    fast = ema(values, fast_period)
    slow = ema(values, slow_period)
    line: list[Decimal | None] = [None] * len(values)
    for index in range(len(values)):
        if fast[index] is not None and slow[index] is not None:
            line[index] = fast[index] - slow[index]
    signal_values = [value for value in line if value is not None]
    signal_compact = ema(signal_values, signal_period)
    signal: list[Decimal | None] = [None] * len(values)
    cursor = 0
    for index, value in enumerate(line):
        if value is not None:
            signal[index] = signal_compact[cursor]
            cursor += 1
    return line, signal


def compute_requested_indicators(
    bars: list[ParsedBar],
    requested: list[str],
    timezone_name: str = "America/New_York",
    vwap_session_start: str = "00:00",
    vwap_reset: str = "SESSION",
) -> dict[str, list[Decimal | None]]:
    closes = [bar.close for bar in bars]
    output: dict[str, list[Decimal | None]] = {}
    for name in requested:
        parts = name.upper().split("_")
        try:
            if len(parts) == 2 and parts[0] in {"EMA", "SMA", "RSI", "ATR"}:
                period = int(parts[1])
                if not 2 <= period <= 500:
                    raise ValueError(f"Indicator period in {name} must be between 2 and 500")
                if parts[0] == "EMA":
                    output[name] = ema(closes, period)
                elif parts[0] == "SMA":
                    output[name] = sma(closes, period)
                elif parts[0] == "RSI":
                    output[name] = rsi(closes, period)
                else:
                    output[name] = atr(bars, period)
            elif name.upper() == "VWAP":
                output[name] = vwap(bars, timezone_name, vwap_reset, vwap_session_start)
            elif name.upper() == "MACD":
                output[name] = macd(closes)[0]
            elif name.upper() == "MACD_SIGNAL":
                output[name] = macd(closes)[1]
            elif name.upper() in {"BBANDS_20_2", "BB_UPPER_20_2", "BB_MIDDLE_20_2", "BB_LOWER_20_2"}:
                upper, middle, lower = bollinger(closes, 20, Decimal("2"))
                output["BB_UPPER_20_2"] = upper
                output["BB_MIDDLE_20_2"] = middle
                output["BB_LOWER_20_2"] = lower
            else:
                raise ValueError(f"اندیکاتور {name} پشتیبانی نمی‌شود.")
        except (InvalidOperation, ValueError) as exc:
            if isinstance(exc, ValueError):
                raise
            raise ValueError(f"پارامتر اندیکاتور {name} معتبر نیست.") from exc
    # A single Bollinger request returns all three related bands without duplicate work.
    return output


def indicator_kind(name: str) -> str:
    return "oscillator" if name.upper().startswith(("RSI_", "MACD", "ATR_")) else "overlay"


def indicator_label(name: str) -> str:
    labels = {
        "VWAP": "VWAP جلسه‌ای",
        "MACD": "MACD (12,26)",
        "MACD_SIGNAL": "MACD Signal (9)",
        "BB_UPPER_20_2": "Bollinger Upper (20,2)",
        "BB_MIDDLE_20_2": "Bollinger Basis (20,2)",
        "BB_LOWER_20_2": "Bollinger Lower (20,2)",
    }
    if name in labels:
        return labels[name]
    indicator, _, period = name.partition("_")
    pretty = {"EMA": "EMA", "SMA": "SMA", "RSI": "RSI", "ATR": "ATR"}.get(indicator, indicator)
    return f"{pretty} ({period})"
