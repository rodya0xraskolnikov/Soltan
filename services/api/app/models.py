from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Dataset(Base):
    __tablename__ = "datasets"
    __table_args__ = (Index("ix_datasets_symbol_timeframe", "symbol", "timeframe"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    symbol: Mapped[str] = mapped_column(String(32), nullable=False)
    timeframe: Mapped[str] = mapped_column(String(8), nullable=False)
    classification: Mapped[str] = mapped_column(String(32), nullable=False)
    source_label: Mapped[str] = mapped_column(String(200), nullable=False)
    source_timezone: Mapped[str] = mapped_column(String(64), nullable=False)
    raw_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    canonical_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    bar_count: Mapped[int] = mapped_column(Integer, nullable=False)
    start_time_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_time_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    quality_status: Mapped[str] = mapped_column(String(24), nullable=False)
    quality_summary: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    bars: Mapped[list["MarketBar"]] = relationship(
        back_populates="dataset", cascade="all, delete-orphan", passive_deletes=True
    )
    backtest_runs: Mapped[list["BacktestRun"]] = relationship(back_populates="dataset")


class MarketBar(Base):
    __tablename__ = "market_bars"
    __table_args__ = (
        UniqueConstraint("dataset_id", "timestamp_utc", name="uq_market_bars_dataset_timestamp"),
        Index("ix_market_bars_dataset_timestamp", "dataset_id", "timestamp_utc"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    dataset_id: Mapped[str] = mapped_column(
        ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False
    )
    timestamp_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    open: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    high: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    low: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    close: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    tick_volume: Mapped[Decimal | None] = mapped_column(Numeric(28, 8), nullable=True)
    real_volume: Mapped[Decimal | None] = mapped_column(Numeric(28, 8), nullable=True)
    spread: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    is_closed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)

    dataset: Mapped[Dataset] = relationship(back_populates="bars")


class BacktestRun(Base):
    __tablename__ = "backtest_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    dataset_id: Mapped[str] = mapped_column(ForeignKey("datasets.id"), nullable=False, index=True)
    strategy_name: Mapped[str] = mapped_column(String(200), nullable=False)
    strategy_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    dataset_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    engine_version: Mapped[str] = mapped_column(String(32), nullable=False)
    strategy_spec: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    execution_model: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    metrics: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    bar_count: Mapped[int] = mapped_column(Integer, nullable=False)
    trade_count: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    dataset: Mapped[Dataset] = relationship(back_populates="backtest_runs")
    trades: Mapped[list["BacktestTrade"]] = relationship(
        back_populates="run", cascade="all, delete-orphan", passive_deletes=True
    )
    equity_points: Mapped[list["BacktestEquityPoint"]] = relationship(
        back_populates="run", cascade="all, delete-orphan", passive_deletes=True
    )


class BacktestTrade(Base):
    __tablename__ = "backtest_trades"
    __table_args__ = (UniqueConstraint("run_id", "sequence", name="uq_backtest_trades_run_sequence"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(
        ForeignKey("backtest_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    direction: Mapped[str] = mapped_column(String(8), nullable=False)
    entry_time_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    exit_time_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    entry_price: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    exit_price: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    quantity_lots: Mapped[Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    gross_pnl: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    commission: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    net_pnl: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    duration_bars: Mapped[int] = mapped_column(Integer, nullable=False)
    exit_reason: Mapped[str] = mapped_column(String(48), nullable=False)

    run: Mapped[BacktestRun] = relationship(back_populates="trades")


class BacktestEquityPoint(Base):
    __tablename__ = "backtest_equity_points"
    __table_args__ = (
        UniqueConstraint("run_id", "sequence", name="uq_backtest_equity_run_sequence"),
        Index("ix_backtest_equity_run_sequence", "run_id", "sequence"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(
        ForeignKey("backtest_runs.id", ondelete="CASCADE"), nullable=False
    )
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    timestamp_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    equity: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    drawdown: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    drawdown_pct: Mapped[Decimal] = mapped_column(Numeric(16, 8), nullable=False)

    run: Mapped[BacktestRun] = relationship(back_populates="equity_points")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('owner', 'analyst', 'viewer')", name="ck_users_role"),
        Index("ix_users_is_active", "is_active"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="viewer")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    sessions: Mapped[list["AuthSession"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class AuditEvent(Base):
    """Append-only record of security-relevant actions.

    Actor fields are snapshots rather than foreign keys intentionally: an account may be
    deactivated or deleted by an operator without rewriting historical audit records.
    Database-level triggers added by migration 0003 prevent update/delete/truncate.
    """

    __tablename__ = "audit_events"
    __table_args__ = (
        CheckConstraint("outcome IN ('success', 'failure', 'denied')", name="ck_audit_events_outcome"),
        Index("ix_audit_events_created_at", "created_at"),
        Index("ix_audit_events_type_created", "event_type", "created_at"),
        Index("ix_audit_events_actor_created", "actor_user_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    event_type: Mapped[str] = mapped_column(String(80), nullable=False)
    outcome: Mapped[str] = mapped_column(String(16), nullable=False)
    actor_user_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    actor_username: Mapped[str | None] = mapped_column(String(64), nullable=True)
    actor_role: Mapped[str | None] = mapped_column(String(16), nullable=True)
    request_id: Mapped[str | None] = mapped_column(String(100), nullable=True)
    resource_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    resource_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    details: Mapped[dict[str, str | int | float | bool | None]] = mapped_column(JSON, nullable=False, default=dict)


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    __table_args__ = (
        Index("ix_auth_sessions_user_expires", "user_id", "expires_at"),
        Index("ix_auth_sessions_expires", "expires_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    csrf_token_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship(back_populates="sessions")


class AuthLoginAttempt(Base):
    __tablename__ = "auth_login_attempts"
    __table_args__ = (Index("ix_auth_login_attempts_updated_at", "updated_at"),)

    key_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    failure_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    blocked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class LiveBacktestSession(Base):
    """Persistent forward-test session; state is never wired to any order execution API."""

    __tablename__ = "live_backtest_sessions"
    __table_args__ = (
        CheckConstraint("status IN ('RUNNING', 'STOPPED', 'NEEDS_RECONCILIATION', 'ERROR')", name="ck_live_backtest_sessions_status"),
        Index("ix_live_backtest_sessions_status_symbol", "status", "symbol", "timeframe"),
        Index("ix_live_backtest_sessions_created_by", "created_by_user_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_by_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    symbol: Mapped[str] = mapped_column(String(32), nullable=False)
    timeframe: Mapped[str] = mapped_column(String(8), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="RUNNING")
    strategy_name: Mapped[str] = mapped_column(String(200), nullable=False)
    strategy_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    strategy_spec: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    execution_model: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    state: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    base_dataset_id: Mapped[str] = mapped_column(ForeignKey("datasets.id", ondelete="RESTRICT"), nullable=False)
    latest_dataset_id: Mapped[str] = mapped_column(ForeignKey("datasets.id", ondelete="RESTRICT"), nullable=False)
    dataset_hash_at_start: Mapped[str] = mapped_column(String(64), nullable=False)
    last_processed_bar_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_snapshot_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    error_message: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    stopped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    trades: Mapped[list["LiveBacktestTrade"]] = relationship(
        back_populates="session", cascade="all, delete-orphan", passive_deletes=True
    )


class LiveBacktestTrade(Base):
    __tablename__ = "live_backtest_trades"
    __table_args__ = (UniqueConstraint("session_id", "sequence", name="uq_live_backtest_trades_session_sequence"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(ForeignKey("live_backtest_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    direction: Mapped[str] = mapped_column(String(8), nullable=False)
    entry_time_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    exit_time_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    entry_price: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    exit_price: Mapped[Decimal] = mapped_column(Numeric(24, 10), nullable=False)
    quantity_lots: Mapped[Decimal] = mapped_column(Numeric(18, 8), nullable=False)
    gross_pnl: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    commission: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    net_pnl: Mapped[Decimal] = mapped_column(Numeric(24, 8), nullable=False)
    duration_bars: Mapped[int] = mapped_column(Integer, nullable=False)
    exit_reason: Mapped[str] = mapped_column(String(48), nullable=False)

    session: Mapped[LiveBacktestSession] = relationship(back_populates="trades")


class MarketTick(Base):
    """Append-only broker-reported tick observations; never an exchange-wide tape."""

    __tablename__ = "market_ticks"
    __table_args__ = (
        UniqueConstraint("provider_id", "symbol", "event_hash", name="uq_market_ticks_provider_symbol_event"),
        Index("ix_market_ticks_symbol_timestamp", "symbol", "timestamp_utc"),
        Index("ix_market_ticks_provider_symbol_timestamp", "provider_id", "symbol", "timestamp_utc"),
        Index("ix_market_ticks_provider_symbol_broker_timestamp", "provider_id", "symbol", "broker_symbol", "timestamp_utc"),
        CheckConstraint("data_classification = 'BROKER_REPORTED'", name="ck_market_ticks_classification"),
        CheckConstraint("flags >= 0", name="ck_market_ticks_flags_non_negative"),
        CheckConstraint("length(event_hash) = 64", name="ck_market_ticks_event_hash_sha256"),
        CheckConstraint("bid IS NULL OR bid > 0", name="ck_market_ticks_bid_positive"),
        CheckConstraint("ask IS NULL OR ask > 0", name="ck_market_ticks_ask_positive"),
        CheckConstraint("last IS NULL OR last > 0", name="ck_market_ticks_last_positive"),
        CheckConstraint("ask IS NULL OR bid IS NULL OR ask >= bid", name="ck_market_ticks_quote_not_crossed"),
        CheckConstraint("volume IS NULL OR volume >= 0", name="ck_market_ticks_volume_non_negative"),
        CheckConstraint("volume_real IS NULL OR volume_real >= 0", name="ck_market_ticks_real_volume_non_negative"),
        CheckConstraint("bid IS NOT NULL OR ask IS NOT NULL OR last IS NOT NULL", name="ck_market_ticks_has_price"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    provider_id: Mapped[str] = mapped_column(String(40), nullable=False, default="mt5_terminal")
    symbol: Mapped[str] = mapped_column(String(32), nullable=False)
    broker_symbol: Mapped[str] = mapped_column(String(64), nullable=False)
    terminal_version: Mapped[str | None] = mapped_column(String(100), nullable=True)
    event_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    timestamp_utc: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    bid: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    ask: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    last: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    volume: Mapped[Decimal | None] = mapped_column(Numeric(28, 8), nullable=True)
    volume_real: Mapped[Decimal | None] = mapped_column(Numeric(28, 8), nullable=True)
    flags: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    data_classification: Mapped[str] = mapped_column(String(32), nullable=False, default="BROKER_REPORTED")
    quality_flags: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)


class Mt5LiveQuote(Base):
    """Latest read-only quote and broker-reported forming candle per symbol/timeframe."""

    __tablename__ = "mt5_live_quotes"
    __table_args__ = (
        CheckConstraint(
            "state IN ('QUOTE_AVAILABLE', 'STALE', 'NO_VALID_QUOTE')",
            name="ck_mt5_live_quotes_state",
        ),
        Index("ix_mt5_live_quotes_received_at", "received_at"),
    )

    symbol: Mapped[str] = mapped_column(String(32), primary_key=True)
    timeframe: Mapped[str] = mapped_column(String(8), primary_key=True)
    broker_symbol: Mapped[str] = mapped_column(String(64), nullable=False)
    terminal_version: Mapped[str | None] = mapped_column(String(100), nullable=True)
    state: Mapped[str] = mapped_column(String(24), nullable=False)
    timestamp_utc: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    bid: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    ask: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    last: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    spread_price: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    age_seconds_at_ingest: Mapped[int | None] = mapped_column(Integer, nullable=True)
    current_bar_timestamp_utc: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    current_bar_open: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    current_bar_high: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    current_bar_low: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    current_bar_close: Mapped[Decimal | None] = mapped_column(Numeric(24, 10), nullable=True)
    current_bar_tick_volume: Mapped[int | None] = mapped_column(Integer, nullable=True)
    current_bar_real_volume: Mapped[int | None] = mapped_column(Integer, nullable=True)
    current_bar_spread: Mapped[int | None] = mapped_column(Integer, nullable=True)
    current_bar_is_closed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class StrategyDefinition(Base):
    """Stable identity for an immutable, versioned StrategySpec family."""

    __tablename__ = "strategy_definitions"
    __table_args__ = (Index("ix_strategy_definitions_owner_updated", "created_by_user_id", "updated_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    created_by_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class StrategyVersion(Base):
    """An append-only StrategySpec snapshot protected by database-level mutation triggers."""

    __tablename__ = "strategy_versions"
    __table_args__ = (
        UniqueConstraint("strategy_id", "version_number", name="uq_strategy_versions_family_version"),
        Index("ix_strategy_versions_family_version", "strategy_id", "version_number"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    strategy_id: Mapped[str] = mapped_column(ForeignKey("strategy_definitions.id", ondelete="RESTRICT"), nullable=False)
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    strategy_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    strategy_spec: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    created_by_user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
