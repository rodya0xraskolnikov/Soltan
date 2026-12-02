import hashlib
import json
import re
from decimal import Decimal
from typing import Any, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, model_validator

LeafStrategyType = Literal[
    "EMA_CROSSOVER",
    "PRICE_ACTION",
    "TREND_PULLBACK",
    "VWAP_MEAN_REVERSION",
    "ORB_BREAKOUT",
    "MOMENTUM",
    "LIQUIDITY_SWEEP",
    "ICT_FVG_MSS",
    "ICT_EQUAL_HIGHS_LOWS",
    "ICT_ORDER_BLOCK",
    "ICT_PREMIUM_DISCOUNT",
    "PREVIOUS_PERIOD_BREAKOUT",
]
StrategyType = Literal[
    "EMA_CROSSOVER",
    "PRICE_ACTION",
    "TREND_PULLBACK",
    "VWAP_MEAN_REVERSION",
    "ORB_BREAKOUT",
    "MOMENTUM",
    "LIQUIDITY_SWEEP",
    "ICT_FVG_MSS",
    "ICT_EQUAL_HIGHS_LOWS",
    "ICT_ORDER_BLOCK",
    "ICT_PREMIUM_DISCOUNT",
    "PREVIOUS_PERIOD_BREAKOUT",
    "STRATEGY_MIX",
]

_COMPONENT_PARAMETER_KEYS: dict[str, set[str]] = {
    "EMA_CROSSOVER": {"fast_period", "slow_period"},
    "PRICE_ACTION": {"price_action_pattern"},
    "TREND_PULLBACK": {"fast_period", "slow_period"},
    "VWAP_MEAN_REVERSION": {"atr_period", "vwap_deviation_atr", "vwap_reset", "vwap_session_start", "session_timezone"},
    "ORB_BREAKOUT": {"orb_session_start", "orb_duration_minutes", "session_timezone"},
    "MOMENTUM": {"lookback_period", "momentum_threshold_bps"},
    "LIQUIDITY_SWEEP": {"lookback_period"},
    "ICT_FVG_MSS": {"lookback_period"},
    "ICT_EQUAL_HIGHS_LOWS": {"lookback_period", "equality_tolerance_atr"},
    "ICT_ORDER_BLOCK": {"lookback_period"},
    "ICT_PREMIUM_DISCOUNT": {"lookback_period"},
    "PREVIOUS_PERIOD_BREAKOUT": {"session_timezone", "previous_period"},
}
_TIME_RE = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")


def _validate_timezone(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise ValueError("session_timezone باید یک نام معتبر IANA مانند America/New_York باشد.") from exc
    return value


class StrategyFilter(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    kind: Literal["EMA_TREND", "RSI_RANGE", "VWAP_SIDE", "SESSION", "KILL_ZONE", "ATR_MIN", "ATR_MAX", "REGIME"]
    fast_period: int = Field(default=20, ge=2, le=500)
    slow_period: int = Field(default=50, ge=3, le=1000)
    rsi_period: int = Field(default=14, ge=2, le=200)
    rsi_min: Decimal = Field(default=Decimal("0"), ge=0, le=100, max_digits=8, decimal_places=4)
    rsi_max: Decimal = Field(default=Decimal("100"), ge=0, le=100, max_digits=8, decimal_places=4)
    atr_period: int = Field(default=14, ge=2, le=200)
    atr_threshold: Decimal = Field(default=Decimal("0"), ge=0, max_digits=16, decimal_places=8)
    regime_mode: Literal["TRENDING", "RANGING"] = "TRENDING"
    regime_threshold_atr: Decimal = Field(default=Decimal("0.25"), gt=0, le=10, max_digits=8, decimal_places=4)
    session_start: str = Field(default="08:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    session_end: str = Field(default="17:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    session_timezone: str = Field(default="UTC", min_length=1, max_length=64)
    kill_zone: Literal["LONDON", "NEW_YORK", "LONDON_NEW_YORK_OVERLAP"] = "LONDON"

    @model_validator(mode="after")
    def validate_filter(self) -> "StrategyFilter":
        if self.fast_period >= self.slow_period and self.kind in {"EMA_TREND", "REGIME"}:
            raise ValueError("در فیلتر EMA_TREND/REGIME، fast_period باید کوچک‌تر از slow_period باشد.")
        if self.rsi_min >= self.rsi_max and self.kind == "RSI_RANGE":
            raise ValueError("در فیلتر RSI_RANGE، rsi_min باید از rsi_max کوچک‌تر باشد.")
        if self.kind in {"ATR_MIN", "ATR_MAX"} and self.atr_threshold <= 0:
            raise ValueError("فیلتر ATR_MIN/ATR_MAX به آستانه مثبت و صریح نیاز دارد؛ صفر فیلتر مؤثری نیست.")
        _validate_timezone(self.session_timezone)
        return self


class StrategyComponent(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    strategy_type: LeafStrategyType
    parameters: dict[str, Any] = Field(default_factory=dict, max_length=12)

    @model_validator(mode="after")
    def validate_component_parameters(self) -> "StrategyComponent":
        allowed = _COMPONENT_PARAMETER_KEYS[self.strategy_type]
        unknown = set(self.parameters) - allowed
        if unknown:
            raise ValueError(f"پارامترهای پشتیبانی‌نشده برای {self.strategy_type}: {', '.join(sorted(unknown))}.")
        for key, value in self.parameters.items():
            if isinstance(value, bool) or not isinstance(value, (int, float, str, Decimal)):
                raise ValueError(f"پارامتر {key} باید مقدار عددی یا رشته‌ای ساده باشد.")
            if isinstance(value, float) and not Decimal(str(value)).is_finite():
                raise ValueError(f"پارامتر {key} باید متناهی باشد.")
        if "fast_period" in self.parameters and not 2 <= int(self.parameters["fast_period"]) <= 500:
            raise ValueError("fast_period باید بین ۲ تا ۵۰۰ باشد.")
        if "slow_period" in self.parameters and not 3 <= int(self.parameters["slow_period"]) <= 1000:
            raise ValueError("slow_period باید بین ۳ تا ۱۰۰۰ باشد.")
        if "fast_period" in self.parameters and "slow_period" in self.parameters:
            if int(self.parameters["fast_period"]) >= int(self.parameters["slow_period"]):
                raise ValueError("fast_period باید کوچک‌تر از slow_period باشد.")
        if "lookback_period" in self.parameters and not 2 <= int(self.parameters["lookback_period"]) <= 1000:
            raise ValueError("lookback_period باید بین ۲ تا ۱۰۰۰ باشد.")
        if "equality_tolerance_atr" in self.parameters:
            tolerance = Decimal(str(self.parameters["equality_tolerance_atr"]))
            if not Decimal("0.01") <= tolerance <= Decimal("5"):
                raise ValueError("equality_tolerance_atr باید بین ۰٫۰۱ و ۵ باشد.")
        if "previous_period" in self.parameters and self.parameters["previous_period"] not in {"DAY", "WEEK"}:
            raise ValueError("previous_period باید DAY یا WEEK باشد.")
        if "momentum_threshold_bps" in self.parameters:
            threshold = Decimal(str(self.parameters["momentum_threshold_bps"]))
            if not Decimal("0") < threshold <= Decimal("5000"):
                raise ValueError("momentum_threshold_bps باید بزرگ‌تر از صفر و حداکثر ۵۰۰۰ باشد.")
        if "session_timezone" in self.parameters:
            _validate_timezone(str(self.parameters["session_timezone"]))
        if "vwap_reset" in self.parameters and self.parameters["vwap_reset"] not in {"SESSION", "UTC_DAY"}:
            raise ValueError("vwap_reset باید SESSION یا UTC_DAY باشد.")
        if "vwap_session_start" in self.parameters and not _TIME_RE.fullmatch(str(self.parameters["vwap_session_start"])):
            raise ValueError("vwap_session_start باید با قالب HH:MM باشد.")
        if "orb_session_start" in self.parameters and not _TIME_RE.fullmatch(str(self.parameters["orb_session_start"])):
            raise ValueError("orb_session_start باید با قالب HH:MM باشد.")
        if "orb_duration_minutes" in self.parameters and not 5 <= int(self.parameters["orb_duration_minutes"]) <= 240:
            raise ValueError("orb_duration_minutes باید بین ۵ تا ۲۴۰ دقیقه باشد.")
        if "price_action_pattern" in self.parameters and self.parameters["price_action_pattern"] not in {"ENGULFING", "PIN_BAR", "BOTH"}:
            raise ValueError("price_action_pattern نامعتبر است.")
        return self


class StrategySpec(BaseModel):
    """Constrained, deterministic strategy DSL. No scripts or executable expressions are accepted."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    schema_version: Literal["1.0.0"] = "1.0.0"
    name: str = Field(min_length=2, max_length=200)
    instrument_symbol: str = Field(default="XAUUSD", min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$")
    timeframe: Literal["M1", "M5", "M15", "M30", "H1", "H4", "D1"] = "M1"
    strategy_type: StrategyType = "EMA_CROSSOVER"
    fast_period: int = Field(default=9, ge=2, le=500)
    slow_period: int = Field(default=21, ge=3, le=1000)
    direction_mode: Literal["LONG_ONLY", "LONG_SHORT"] = "LONG_ONLY"
    lookback_period: int = Field(default=20, ge=2, le=1000)
    momentum_threshold_bps: Decimal = Field(default=Decimal("10"), gt=0, le=5000, max_digits=10, decimal_places=4)
    atr_period: int = Field(default=14, ge=2, le=200)
    rsi_period: int = Field(default=14, ge=2, le=200)
    rsi_oversold: Decimal = Field(default=Decimal("30"), ge=0, le=100, max_digits=8, decimal_places=4)
    rsi_overbought: Decimal = Field(default=Decimal("70"), ge=0, le=100, max_digits=8, decimal_places=4)
    vwap_deviation_atr: Decimal = Field(default=Decimal("1.0"), gt=0, le=10, max_digits=8, decimal_places=4)
    vwap_reset: Literal["SESSION", "UTC_DAY"] = "SESSION"
    vwap_session_start: str = Field(default="00:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    price_action_pattern: Literal["ENGULFING", "PIN_BAR", "BOTH"] = "BOTH"
    orb_session_start: str = Field(default="09:30", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")
    orb_duration_minutes: int = Field(default=15, ge=5, le=240)
    session_timezone: str = Field(default="America/New_York", min_length=1, max_length=64)
    previous_period: Literal["DAY", "WEEK"] = "DAY"
    equality_tolerance_atr: Decimal = Field(default=Decimal("0.25"), ge=Decimal("0.01"), le=Decimal("5"), max_digits=8, decimal_places=4)
    stop_loss_atr_multiple: Decimal | None = Field(default=None, gt=0, le=100, max_digits=10, decimal_places=4)
    take_profit_atr_multiple: Decimal | None = Field(default=None, gt=0, le=100, max_digits=10, decimal_places=4)
    filters: list[StrategyFilter] = Field(default_factory=list, max_length=8)
    components: list[StrategyComponent] = Field(default_factory=list, max_length=8)
    combination_mode: Literal["ALL", "ANY", "N_OF_M"] = "ALL"
    min_confirmations: int = Field(default=2, ge=1, le=8)
    filter_combination_mode: Literal["ALL", "ANY", "N_OF_M"] = "ALL"
    filter_min_confirmations: int = Field(default=1, ge=1, le=8)

    @model_validator(mode="after")
    def validate_strategy(self) -> "StrategySpec":
        if self.strategy_type in {"EMA_CROSSOVER", "TREND_PULLBACK"} and self.fast_period >= self.slow_period:
            raise ValueError("برای این استراتژی fast_period باید کوچک‌تر از slow_period باشد.")
        if self.rsi_oversold >= self.rsi_overbought:
            raise ValueError("rsi_oversold باید کوچک‌تر از rsi_overbought باشد.")
        if not _TIME_RE.fullmatch(self.vwap_session_start):
            raise ValueError("vwap_session_start باید با قالب HH:MM باشد.")
        _validate_timezone(self.session_timezone)
        if self.filters and self.filter_combination_mode == "N_OF_M" and self.filter_min_confirmations > len(self.filters):
            raise ValueError("filter_min_confirmations نمی‌تواند از تعداد فیلترهای فعال بیشتر باشد.")
        if self.strategy_type == "STRATEGY_MIX":
            if len(self.components) < 2:
                raise ValueError("STRATEGY_MIX حداقل به دو مؤلفه استراتژی نیاز دارد.")
            if self.combination_mode == "N_OF_M" and self.min_confirmations > len(self.components):
                raise ValueError("min_confirmations نمی‌تواند از تعداد مؤلفه‌ها بیشتر باشد.")
            if self.combination_mode != "N_OF_M" and self.min_confirmations > len(self.components):
                raise ValueError("min_confirmations نمی‌تواند از تعداد مؤلفه‌ها بیشتر باشد.")
        elif self.components:
            raise ValueError("components فقط در STRATEGY_MIX مجاز است.")
        _validate_timezone(self.session_timezone)
        return self


def canonical_strategy_hash(spec: StrategySpec) -> str:
    canonical = json.dumps(spec.model_dump(mode="json"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class ExecutionModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    starting_capital: Decimal = Field(gt=Decimal("0"), max_digits=18, decimal_places=2)
    quantity_lots: Decimal = Field(gt=Decimal("0"), max_digits=12, decimal_places=6)
    contract_size_units_per_lot: Decimal = Field(gt=Decimal("0"), max_digits=18, decimal_places=6)
    spread_price: Decimal = Field(ge=Decimal("0"), max_digits=14, decimal_places=8)
    slippage_price_per_side: Decimal = Field(ge=Decimal("0"), max_digits=14, decimal_places=8)
    commission_per_lot_per_side: Decimal = Field(ge=Decimal("0"), max_digits=14, decimal_places=6)
    quote_currency: Literal["USD", "UNKNOWN"] = "USD"

    def export_dict(self) -> dict[str, str]:
        return {key: str(value) if isinstance(value, Decimal) else str(value) for key, value in self.model_dump().items()}
