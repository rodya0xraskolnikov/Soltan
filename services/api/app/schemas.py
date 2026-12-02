from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from .domain.strategy import ExecutionModel, StrategySpec


class DatasetSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    symbol: str
    timeframe: str
    classification: str
    source_label: str
    source_timezone: str
    raw_sha256: str
    canonical_sha256: str
    bar_count: int
    start_time_utc: datetime
    end_time_utc: datetime
    quality_status: str
    quality_summary: dict[str, Any]
    created_at: datetime


class DatasetListResponse(BaseModel):
    items: list[DatasetSummary]
    total: int


class SystemStatusResponse(BaseModel):
    app_env: str
    product_mode: str
    database: str
    csv_import: str
    mt5_agent: str
    ai_provider: str
    live_execution: str
    synthetic_demo_fixture: str
    supported_strategy_modules: list[str]
    data_conditional_modules: dict[str, str]


class InstrumentStatusResponse(BaseModel):
    symbol: str
    description: str
    broker_symbol: str | None
    contract_size_units_per_lot: Decimal | None
    tick_size: Decimal | None
    tick_value: Decimal | None
    point: Decimal | None = None
    digits: int | None = None
    currency_base: str | None = None
    currency_profit: str | None = None
    currency_margin: str | None = None
    source: str | None
    status: str
    note: str


class BarResponse(BaseModel):
    timestamp_utc: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    tick_volume: Decimal | None
    real_volume: Decimal | None
    spread: Decimal | None
    is_closed: bool | None


class MarketBarsResponse(BaseModel):
    dataset_id: str
    symbol: str
    timeframe: str
    volume_source: Literal["real_volume", "tick_volume"] | None = None
    total_bars: int
    returned_bars: int
    has_more: bool
    next_before_utc: datetime | None
    bars: list[BarResponse]


class MarketBarsRangeResponse(BaseModel):
    dataset_id: str
    symbol: str
    timeframe: str
    volume_source: Literal["real_volume", "tick_volume"] | None = None
    bars: list[BarResponse]


class IndicatorPointResponse(BaseModel):
    timestamp_utc: datetime
    value: Decimal | None


class IndicatorSeriesResponse(BaseModel):
    name: str
    label: str
    kind: Literal["overlay", "oscillator"]
    values: list[IndicatorPointResponse]


class MarketIndicatorsResponse(BaseModel):
    dataset_id: str
    symbol: str
    timeframe: str
    returned_bars: int
    volume_available: bool
    volume_source: Literal["real_volume", "tick_volume"] | None = None
    series: list[IndicatorSeriesResponse]
    notes: list[str]


class StrategyValidationResponse(BaseModel):
    valid: bool
    schema_version: str
    strategy_hash: str
    strategy: StrategySpec
    implemented_capabilities: list[str]
    unsupported_capabilities: list[str]
    notes: list[str]


class SavedStrategyVersionResponse(BaseModel):
    id: str
    strategy_id: str
    version_number: int
    strategy_hash: str
    strategy_spec: StrategySpec
    created_by_user_id: str
    created_at: datetime


class SavedStrategyDefinitionResponse(BaseModel):
    id: str
    name: str
    created_by_user_id: str
    created_at: datetime
    updated_at: datetime
    latest_version: int
    latest_strategy_hash: str
    latest_strategy_spec: StrategySpec


class SavedStrategyListResponse(BaseModel):
    items: list[SavedStrategyDefinitionResponse]
    total: int


class SavedStrategyVersionListResponse(BaseModel):
    strategy_id: str
    items: list[SavedStrategyVersionResponse]
    total: int




class StrategySignalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: str = Field(min_length=36, max_length=36)
    strategy: StrategySpec


class SignalMarkerResponse(BaseModel):
    signal_time_utc: datetime
    execution_time_utc: datetime
    execution_price: Decimal
    direction: Literal[-1, 0, 1]
    code: str
    reason: str


class StrategySignalsResponse(BaseModel):
    dataset_id: str
    dataset_hash: str
    strategy_hash: str
    returned_bars: int
    marker_count: int
    markers: list[SignalMarkerResponse]
    notes: list[str]


class LiveBacktestCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: str = Field(min_length=36, max_length=36)
    strategy: StrategySpec
    execution: ExecutionModel


class LiveBacktestIngestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: str = Field(min_length=36, max_length=36)


class LiveBacktestSessionResponse(BaseModel):
    id: str
    symbol: str
    timeframe: str
    status: Literal["RUNNING", "STOPPED", "NEEDS_RECONCILIATION", "ERROR"]
    strategy_name: str
    strategy_hash: str
    strategy_spec: StrategySpec
    execution_model: ExecutionModel
    base_dataset_id: str
    latest_dataset_id: str
    dataset_hash_at_start: str
    last_processed_bar_utc: datetime
    last_processed_bar_age_seconds: int
    last_snapshot_at: datetime
    snapshot_age_seconds: int
    error_message: str | None
    state: dict[str, Any]
    trade_count: int
    created_at: datetime
    updated_at: datetime
    stopped_at: datetime | None


class LiveBacktestSessionListResponse(BaseModel):
    items: list[LiveBacktestSessionResponse]
    total: int


class BacktestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: str = Field(min_length=36, max_length=36)
    strategy: StrategySpec
    execution: ExecutionModel


class BacktestRunResponse(BaseModel):
    id: str
    dataset_id: str
    dataset_hash: str
    strategy_hash: str
    strategy_name: str
    engine_version: str
    bar_count: int
    trade_count: int
    metrics: dict[str, Any]
    strategy_spec: StrategySpec
    execution_model: ExecutionModel
    created_at: datetime


class BacktestRunListResponse(BaseModel):
    items: list[BacktestRunResponse]
    total: int


class TradeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sequence: int
    direction: Literal["LONG", "SHORT"]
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


class LiveBacktestTradeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sequence: int
    direction: Literal["LONG", "SHORT"]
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


class LiveBacktestTradeListResponse(BaseModel):
    session_id: str
    offset: int
    limit: int
    total: int
    items: list[LiveBacktestTradeResponse]


class TradeListResponse(BaseModel):
    run_id: str
    offset: int
    limit: int
    total: int
    items: list[TradeResponse]


class EquityPointResponse(BaseModel):
    sequence: int
    timestamp_utc: datetime
    equity: Decimal
    drawdown: Decimal
    drawdown_pct: Decimal


class EquityCurveResponse(BaseModel):
    run_id: str
    total_points: int
    returned_points: int
    items: list[EquityPointResponse]


class Mt5InstrumentSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    contract_size_units_per_lot: Decimal | None = Field(default=None, gt=0, max_digits=24, decimal_places=10)
    point: Decimal | None = Field(default=None, gt=0, max_digits=24, decimal_places=10)
    tick_size: Decimal | None = Field(default=None, gt=0, max_digits=24, decimal_places=10)
    tick_value: Decimal | None = Field(default=None, gt=0, max_digits=24, decimal_places=10)
    digits: int | None = Field(default=None, ge=0, le=10)
    currency_base: str | None = Field(default=None, min_length=1, max_length=12, pattern=r"^[A-Za-z0-9._-]+$")
    currency_profit: str | None = Field(default=None, min_length=1, max_length=12, pattern=r"^[A-Za-z0-9._-]+$")
    currency_margin: str | None = Field(default=None, min_length=1, max_length=12, pattern=r"^[A-Za-z0-9._-]+$")


class Mt5BarPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    timestamp_utc: AwareDatetime
    open: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    high: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    low: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    close: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    tick_volume: Decimal | None = Field(default=None, ge=0, max_digits=28, decimal_places=8)
    real_volume: Decimal | None = Field(default=None, ge=0, max_digits=28, decimal_places=8)
    spread: Decimal | None = Field(default=None, ge=0, max_digits=24, decimal_places=10)
    is_closed: Literal[True] = True

    @model_validator(mode="after")
    def validate_ohlc(self) -> "Mt5BarPayload":
        if self.high < max(self.open, self.close, self.low):
            raise ValueError("high must be greater than or equal to open, close and low")
        if self.low > min(self.open, self.close, self.high):
            raise ValueError("low must be less than or equal to open, close and high")
        return self


class Mt5LiveCandlePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    timestamp_utc: AwareDatetime
    open: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    high: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    low: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    close: Decimal = Field(gt=0, max_digits=24, decimal_places=10)
    tick_volume: int | None = Field(default=None, ge=0)
    real_volume: int | None = Field(default=None, ge=0)
    spread: int | None = Field(default=None, ge=0)
    is_closed: Literal[False] = False

    @model_validator(mode="after")
    def validate_ohlc(self) -> "Mt5LiveCandlePayload":
        if self.high < max(self.open, self.close, self.low):
            raise ValueError("high must be greater than or equal to open, close and low")
        if self.low > min(self.open, self.close, self.high):
            raise ValueError("low must be less than or equal to open, close and high")
        return self


class Mt5QuoteIngestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    symbol: str = Field(min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$")
    broker_symbol: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._-]+$")
    timeframe: Literal["M1", "M5", "M15", "M30", "H1", "H4", "D1"]
    terminal_version: str | None = Field(default=None, max_length=100, pattern=r"^[A-Za-z0-9 ._()-]+$")
    state: Literal["QUOTE_AVAILABLE", "STALE", "NO_VALID_QUOTE"]
    timestamp_utc: AwareDatetime | None = None
    bid: Decimal | None = Field(default=None, gt=0, max_digits=24, decimal_places=10)
    ask: Decimal | None = Field(default=None, gt=0, max_digits=24, decimal_places=10)
    last: Decimal | None = Field(default=None, gt=0, max_digits=24, decimal_places=10)
    spread_price: Decimal | None = Field(default=None, ge=0, max_digits=24, decimal_places=10)
    age_seconds: int | None = Field(default=None, ge=0, le=86400)
    current_bar: Mt5LiveCandlePayload | None = None

    @model_validator(mode="after")
    def validate_quote(self) -> "Mt5QuoteIngestRequest":
        if self.state in {"QUOTE_AVAILABLE", "STALE"}:
            if self.timestamp_utc is None or self.bid is None or self.ask is None:
                raise ValueError("valid/stale quotes require timestamp, bid and ask")
            if self.ask < self.bid:
                raise ValueError("ask must be greater than or equal to bid")
        if self.current_bar is not None and self.current_bar.is_closed:
            raise ValueError("the live candle must be explicitly open")
        return self


class Mt5QuoteResponse(BaseModel):
    symbol: str
    broker_symbol: str
    timeframe: str
    terminal_version: str | None
    state: Literal["QUOTE_AVAILABLE", "STALE", "NO_VALID_QUOTE"]
    timestamp_utc: datetime | None
    received_at: datetime
    bid: Decimal | None
    ask: Decimal | None
    last: Decimal | None
    spread_price: Decimal | None
    age_seconds: int | None
    current_bar: Mt5LiveCandlePayload | None = None
    source: Literal["META_TRADER_5_TERMINAL"] = "META_TRADER_5_TERMINAL"
    order_execution: Literal["NOT_IMPLEMENTED_READ_ONLY_AGENT"] = "NOT_IMPLEMENTED_READ_ONLY_AGENT"


class Mt5TickPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    timestamp_utc: AwareDatetime
    bid: Decimal | None = Field(default=None, ge=0, max_digits=24, decimal_places=10)
    ask: Decimal | None = Field(default=None, ge=0, max_digits=24, decimal_places=10)
    last: Decimal | None = Field(default=None, ge=0, max_digits=24, decimal_places=10)
    volume: Decimal | None = Field(default=None, ge=0, max_digits=28, decimal_places=8)
    volume_real: Decimal | None = Field(default=None, ge=0, max_digits=28, decimal_places=8)
    flags: int = Field(default=0, ge=0, le=2_147_483_647)

    @model_validator(mode="after")
    def validate_tick(self) -> "Mt5TickPayload":
        # MT5 uses zero as an absent price in some tick records; preserve it as missing.
        if self.bid == 0:
            self.bid = None
        if self.ask == 0:
            self.ask = None
        if self.last == 0:
            self.last = None
        if self.bid is None and self.ask is None and self.last is None:
            raise ValueError("tick must contain at least one positive bid, ask or last price")
        if self.bid is not None and self.ask is not None and self.ask < self.bid:
            raise ValueError("tick ask must be greater than or equal to bid")
        return self


class Mt5TicksIngestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    symbol: str = Field(min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$")
    broker_symbol: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._-]+$")
    terminal_version: str | None = Field(default=None, max_length=100, pattern=r"^[A-Za-z0-9 ._()-]+$")
    ticks: list[Mt5TickPayload] = Field(min_length=1, max_length=5_000)


class Mt5TicksIngestResponse(BaseModel):
    provider_id: Literal["mt5_terminal"] = "mt5_terminal"
    symbol: str
    broker_symbol: str
    received_ticks: int
    inserted_ticks: int
    duplicate_ticks: int
    first_timestamp_utc: datetime
    last_timestamp_utc: datetime
    data_classification: Literal["BROKER_REPORTED"] = "BROKER_REPORTED"
    volume_semantics: Literal["MT5_TERMINAL_VOLUME_FIELDS"] = "MT5_TERMINAL_VOLUME_FIELDS"
    note: str


class MarketTickResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    provider_id: str
    symbol: str
    broker_symbol: str
    terminal_version: str | None
    timestamp_utc: datetime
    received_at: datetime
    bid: Decimal | None
    ask: Decimal | None
    last: Decimal | None
    volume: Decimal | None
    volume_real: Decimal | None
    flags: int
    data_classification: Literal["BROKER_REPORTED"]
    quality_flags: list[str]


class MarketTicksResponse(BaseModel):
    symbol: str
    provider_id: Literal["mt5_terminal"] = "mt5_terminal"
    returned_ticks: int
    ticks: list[MarketTickResponse]
    note: str


class MarketTickCandleResponse(BaseModel):
    timestamp_utc: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    tick_count: int


class MarketTickCandlesResponse(BaseModel):
    symbol: str
    provider_id: Literal["mt5_terminal"] = "mt5_terminal"
    timeframe: str
    price_basis: Literal["LAST", "BID", "ASK", "MID"]
    data_classification: Literal["BROKER_REPORTED", "ESTIMATED"]
    ticks_considered: int
    candles: list[MarketTickCandleResponse]
    note: str


class Mt5SnapshotRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=200)
    symbol: str = Field(min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$")
    broker_symbol: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._-]+$")
    timeframe: Literal["M1", "M5", "M15", "M30", "H1", "H4", "D1"]
    terminal_version: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9 ._()-]+$")
    instrument_spec: Mt5InstrumentSpec = Field(default_factory=Mt5InstrumentSpec)
    bars: list[Mt5BarPayload] = Field(min_length=2, max_length=20_000)

    @model_validator(mode="after")
    def validate_bar_order(self) -> "Mt5SnapshotRequest":
        previous: datetime | None = None
        for bar in self.bars:
            timestamp = bar.timestamp_utc
            if previous is not None and timestamp <= previous:
                raise ValueError("bars must be strictly chronological with unique timestamps")
            previous = timestamp
        return self


class Mt5SnapshotResponse(BaseModel):
    dataset: DatasetSummary
    created: bool
    received_bars: int
    provenance_status: Literal["USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED"]
    spread_unit: Literal["BROKER_POINTS"]


class Mt5SnapshotStatusResponse(BaseModel):
    connection_state: Literal["NOT_PROBED_BY_API"] = "NOT_PROBED_BY_API"
    snapshot_state: Literal["NO_SNAPSHOT", "SNAPSHOT_AVAILABLE"]
    last_snapshot_at: datetime | None
    snapshot_age_seconds: int | None
    dataset_id: str | None
    symbol: str | None
    broker_symbol: str | None
    timeframe: str | None
    bar_count: int | None
    terminal_version: str | None
    instrument_spec: Mt5InstrumentSpec | None = None
    provenance_status: Literal["USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED", "NO_DATA"]
