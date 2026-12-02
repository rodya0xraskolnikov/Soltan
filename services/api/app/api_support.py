"""Shared API support: persistence, serialization and forward-session helpers."""
from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Any, Literal
from uuid import uuid4

from fastapi import Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .audit import record_audit_event
from .db import get_db
from .domain.live_forward import LiveForwardError, advance_live_state
from .domain.market_data import ParsedBar, TIMEFRAME_MINUTES, expected_gap_count
from .domain.strategy import ExecutionModel, StrategySpec
from .models import (
    BacktestRun,
    Dataset,
    LiveBacktestSession,
    LiveBacktestTrade,
    MarketBar,
    Mt5LiveQuote,
    StrategyDefinition,
    StrategyVersion,
    User,
)
from .schemas import (
    BacktestRunResponse,
    DatasetSummary,
    LiveBacktestSessionResponse,
    Mt5QuoteResponse,
    SavedStrategyDefinitionResponse,
    SavedStrategyVersionResponse,
)

Db = Annotated[Session, Depends(get_db)]


def _to_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _dataset_summary(dataset: Dataset) -> DatasetSummary:
    return DatasetSummary(
        id=dataset.id,
        name=dataset.name,
        symbol=dataset.symbol,
        timeframe=dataset.timeframe,
        classification=dataset.classification,
        source_label=dataset.source_label,
        source_timezone=dataset.source_timezone,
        raw_sha256=dataset.raw_sha256,
        canonical_sha256=dataset.canonical_sha256,
        bar_count=dataset.bar_count,
        start_time_utc=_to_utc(dataset.start_time_utc),
        end_time_utc=_to_utc(dataset.end_time_utc),
        quality_status=dataset.quality_status,
        quality_summary=dataset.quality_summary,
        created_at=_to_utc(dataset.created_at),
    )


def _run_summary(run: BacktestRun) -> BacktestRunResponse:
    return BacktestRunResponse(
        id=run.id,
        dataset_id=run.dataset_id,
        dataset_hash=run.dataset_hash,
        strategy_hash=run.strategy_hash,
        strategy_name=run.strategy_name,
        engine_version=run.engine_version,
        bar_count=run.bar_count,
        trade_count=run.trade_count,
        metrics=run.metrics,
        strategy_spec=StrategySpec.model_validate(run.strategy_spec),
        execution_model=ExecutionModel.model_validate(run.execution_model),
        created_at=_to_utc(run.created_at),
    )


def _persist_dataset(
    db: Session,
    *,
    request: Request,
    actor: User,
    parsed: Any,
    name: str,
    symbol: str,
    timeframe: str,
    classification: str,
    source_label: str,
    audit_event_type: str,
    source_metadata: dict[str, Any] | None = None,
) -> Dataset:
    if timeframe not in TIMEFRAME_MINUTES:
        raise HTTPException(status_code=422, detail={"code": "UNSUPPORTED_TIMEFRAME", "message": "تایم‌فریم پشتیبانی نمی‌شود."})
    if not name.strip() or len(name.strip()) > 200:
        raise HTTPException(status_code=422, detail={"code": "INVALID_DATASET_NAME", "message": "نام Dataset باید بین ۱ تا ۲۰۰ نویسه باشد."})
    if not symbol.strip() or len(symbol.strip()) > 32:
        raise HTTPException(status_code=422, detail={"code": "INVALID_SYMBOL", "message": "نماد معتبر نیست."})
    if len(source_label.strip()) > 200:
        raise HTTPException(status_code=422, detail={"code": "INVALID_SOURCE_LABEL", "message": "نام منبع حداکثر ۲۰۰ نویسه است."})

    quality_summary = dict(parsed.quality_summary)
    if source_metadata:
        quality_summary["source_metadata"] = source_metadata
    gap_count = expected_gap_count(parsed.bars, timeframe)
    if gap_count:
        counts = dict(quality_summary.get("issue_counts", {}))
        counts["TIME_GAPS"] = gap_count
        issues = list(quality_summary.get("issues", []))
        if len(issues) < 100:
            issues.append({"code": "TIME_GAPS", "count": gap_count, "severity": "warning"})
        quality_summary.update({"issue_counts": counts, "issues": issues, "gap_count": gap_count, "status": "WARNING"})
        quality_status = "WARNING"
    else:
        quality_summary["gap_count"] = 0
        quality_status = parsed.quality_status

    dataset = Dataset(
        id=str(uuid4()),
        name=name.strip(),
        symbol=symbol.strip().upper(),
        timeframe=timeframe,
        classification=classification,
        source_label=source_label.strip() or "User-supplied CSV",
        source_timezone=parsed.source_timezone,
        raw_sha256=parsed.raw_sha256,
        canonical_sha256=parsed.canonical_sha256,
        bar_count=len(parsed.bars),
        start_time_utc=parsed.bars[0].timestamp_utc,
        end_time_utc=parsed.bars[-1].timestamp_utc,
        quality_status=quality_status,
        quality_summary=quality_summary,
    )
    db.add(dataset)
    db.flush()
    db.add_all(
        [
            MarketBar(
                dataset_id=dataset.id,
                timestamp_utc=bar.timestamp_utc,
                open=bar.open,
                high=bar.high,
                low=bar.low,
                close=bar.close,
                tick_volume=bar.tick_volume,
                real_volume=bar.real_volume,
                spread=bar.spread,
                is_closed=bar.is_closed,
            )
            for bar in parsed.bars
        ]
    )
    record_audit_event(
        db,
        event_type=audit_event_type,
        outcome="success",
        actor=actor,
        request=request,
        resource_type="dataset",
        resource_id=dataset.id,
        details={
            "classification": classification,
            "symbol": dataset.symbol,
            "timeframe": timeframe,
            "bar_count": len(parsed.bars),
            "dataset_hash": dataset.canonical_sha256,
        },
    )
    db.commit()
    db.refresh(dataset)
    return dataset


def _latest_mt5_snapshot(
    db: Session,
    *,
    symbol: str | None = None,
    timeframe: str | None = None,
) -> Dataset | None:
    """Return the latest immutable MT5 snapshot, optionally scoped to a chart.

    A global latest-snapshot lookup is useful for the connection status panel; a live
    chart stream must always scope by both symbol and timeframe.
    """
    statement = select(Dataset).where(
        Dataset.classification == "USER_SUPPLIED",
        Dataset.source_label.like("MetaTrader 5 read-only agent; broker_symbol=%"),
    )
    if symbol is not None:
        statement = statement.where(Dataset.symbol == symbol.strip().upper())
    if timeframe is not None:
        statement = statement.where(Dataset.timeframe == timeframe)
    return db.scalars(statement.order_by(Dataset.created_at.desc()).limit(1)).first()


def _live_quote_response(record: Mt5LiveQuote, *, max_age_seconds: int) -> Mt5QuoteResponse:
    now = datetime.now(UTC)
    timestamp = _to_utc(record.timestamp_utc) if record.timestamp_utc else None
    age_seconds = max(0, int((now - timestamp).total_seconds())) if timestamp else None
    state = record.state
    if state == "QUOTE_AVAILABLE" and age_seconds is not None and age_seconds > max_age_seconds:
        state = "STALE"
    current_bar = None
    if all(
        value is not None
        for value in (
            record.current_bar_timestamp_utc,
            record.current_bar_open,
            record.current_bar_high,
            record.current_bar_low,
            record.current_bar_close,
        )
    ) and not record.current_bar_is_closed:
        current_bar = {
            "timestamp_utc": _to_utc(record.current_bar_timestamp_utc),
            "open": record.current_bar_open,
            "high": record.current_bar_high,
            "low": record.current_bar_low,
            "close": record.current_bar_close,
            "tick_volume": record.current_bar_tick_volume,
            "real_volume": record.current_bar_real_volume,
            "spread": record.current_bar_spread,
            "is_closed": False,
        }
    return Mt5QuoteResponse(
        symbol=record.symbol,
        broker_symbol=record.broker_symbol,
        timeframe=record.timeframe,
        terminal_version=record.terminal_version,
        state=state,
        timestamp_utc=timestamp,
        received_at=_to_utc(record.received_at),
        bid=record.bid,
        ask=record.ask,
        last=record.last,
        spread_price=record.spread_price,
        age_seconds=age_seconds,
        current_bar=current_bar,
    )


def _dataset_volume_source(db: Session, dataset_id: str) -> Literal["real_volume", "tick_volume"] | None:
    """Resolve one complete volume unit for an immutable dataset.

    This is intentionally dataset-wide so chart pages never change units while
    the user pans or loads older history.
    """
    total_count, real_count, real_sum, tick_count, tick_sum = db.execute(
        select(
            func.count(MarketBar.id),
            func.count(MarketBar.real_volume),
            func.coalesce(func.sum(MarketBar.real_volume), 0),
            func.count(MarketBar.tick_volume),
            func.coalesce(func.sum(MarketBar.tick_volume), 0),
        ).where(MarketBar.dataset_id == dataset_id)
    ).one()
    if total_count > 0 and real_count == total_count and Decimal(real_sum or 0) > 0:
        return "real_volume"
    if total_count > 0 and tick_count == total_count and Decimal(tick_sum or 0) > 0:
        return "tick_volume"
    return None


def _ensure_strategy_definition_access(definition: StrategyDefinition, actor: User) -> None:
    if actor.role != "owner" and definition.created_by_user_id != actor.id:
        raise HTTPException(status_code=404, detail={"code": "STRATEGY_NOT_FOUND", "message": "استراتژی ذخیره‌شده پیدا نشد."})


def _saved_strategy_version_response(version: StrategyVersion) -> SavedStrategyVersionResponse:
    return SavedStrategyVersionResponse(
        id=version.id,
        strategy_id=version.strategy_id,
        version_number=version.version_number,
        strategy_hash=version.strategy_hash,
        strategy_spec=StrategySpec.model_validate(version.strategy_spec),
        created_by_user_id=version.created_by_user_id,
        created_at=_to_utc(version.created_at),
    )


def _saved_strategy_definition_response(
    definition: StrategyDefinition, version: StrategyVersion
) -> SavedStrategyDefinitionResponse:
    return SavedStrategyDefinitionResponse(
        id=definition.id,
        name=definition.name,
        created_by_user_id=definition.created_by_user_id,
        created_at=_to_utc(definition.created_at),
        updated_at=_to_utc(definition.updated_at),
        latest_version=version.version_number,
        latest_strategy_hash=version.strategy_hash,
        latest_strategy_spec=StrategySpec.model_validate(version.strategy_spec),
    )


def _parsed_closed_bars(db: Session, dataset_id: str, *, limit: int = 20_000) -> list[ParsedBar]:
    rows = db.scalars(
        select(MarketBar)
        .where(MarketBar.dataset_id == dataset_id, MarketBar.is_closed.is_(True))
        .order_by(MarketBar.timestamp_utc.desc())
        .limit(limit)
    ).all()
    return [
        ParsedBar(
            timestamp_utc=_to_utc(row.timestamp_utc),
            open=Decimal(row.open), high=Decimal(row.high), low=Decimal(row.low), close=Decimal(row.close),
            tick_volume=Decimal(row.tick_volume) if row.tick_volume is not None else None,
            real_volume=Decimal(row.real_volume) if row.real_volume is not None else None,
            spread=Decimal(row.spread) if row.spread is not None else None,
            is_closed=row.is_closed,
        )
        for row in reversed(rows)
    ]


def _live_session_response(db: Session, session: LiveBacktestSession) -> LiveBacktestSessionResponse:
    trade_count = int(db.scalar(
        select(func.count()).select_from(LiveBacktestTrade).where(LiveBacktestTrade.session_id == session.id)
    ) or 0)
    now_utc = datetime.now(UTC)
    snapshot_age = max(0, int((now_utc - _to_utc(session.last_snapshot_at)).total_seconds()))
    processed_bar_age = max(0, int((now_utc - _to_utc(session.last_processed_bar_utc)).total_seconds()))
    return LiveBacktestSessionResponse(
        id=session.id,
        symbol=session.symbol,
        timeframe=session.timeframe,
        status=session.status,
        strategy_name=session.strategy_name,
        strategy_hash=session.strategy_hash,
        strategy_spec=StrategySpec.model_validate(session.strategy_spec),
        execution_model=ExecutionModel.model_validate(session.execution_model),
        base_dataset_id=session.base_dataset_id,
        latest_dataset_id=session.latest_dataset_id,
        dataset_hash_at_start=session.dataset_hash_at_start,
        last_processed_bar_utc=_to_utc(session.last_processed_bar_utc),
        last_processed_bar_age_seconds=processed_bar_age,
        last_snapshot_at=_to_utc(session.last_snapshot_at),
        snapshot_age_seconds=snapshot_age,
        error_message=session.error_message,
        state=session.state,
        trade_count=trade_count,
        created_at=_to_utc(session.created_at),
        updated_at=_to_utc(session.updated_at),
        stopped_at=_to_utc(session.stopped_at) if session.stopped_at else None,
    )


def _ensure_live_session_access(session: LiveBacktestSession, actor: User) -> None:
    if actor.role != "owner" and session.created_by_user_id != actor.id:
        # Hide resources belonging to another user instead of disclosing their existence.
        raise HTTPException(status_code=404, detail={"code": "LIVE_BACKTEST_NOT_FOUND", "message": "جلسه یافت نشد."})


def _advance_live_session(
    db: Session,
    session: LiveBacktestSession,
    dataset: Dataset,
    *,
    request: Request | None,
    actor: User | None,
) -> int:
    if session.status != "RUNNING":
        return 0
    if dataset.classification != "USER_SUPPLIED" or not dataset.source_label.startswith("MetaTrader 5 read-only agent;"):
        raise HTTPException(status_code=422, detail={"code": "MT5_SNAPSHOT_REQUIRED", "message": "Forward Test فقط Snapshot واردشده توسط MT5 read-only agent را می‌پذیرد."})
    if dataset.symbol.upper() != session.symbol.upper() or dataset.timeframe != session.timeframe:
        return 0

    bars = _parsed_closed_bars(db, dataset.id)
    if len(bars) < 3:
        session.status = "NEEDS_RECONCILIATION"
        session.error_message = "Snapshot به تعداد کافی کندل بسته‌شده ندارد."
        session.updated_at = datetime.now(UTC)
        db.commit()
        return 0

    try:
        new_state, trades, last_processed, processed_count = advance_live_state(
            session.state,
            bars=bars,
            last_processed_bar_utc=_to_utc(session.last_processed_bar_utc),
            strategy=StrategySpec.model_validate(session.strategy_spec),
            execution=ExecutionModel.model_validate(session.execution_model),
        )
    except LiveForwardError as exc:
        session.status = "NEEDS_RECONCILIATION"
        session.error_message = str(exc)[:500]
        session.updated_at = datetime.now(UTC)
        if request is not None and actor is not None:
            record_audit_event(
                db, event_type="live_forward.reconciliation_required", outcome="failure", actor=actor, request=request,
                resource_type="live_backtest_session", resource_id=session.id,
                details={"reason_code": "SNAPSHOT_OVERLAP_OR_DATA_INVALID", "message": str(exc)[:200]},
            )
        db.commit()
        return 0

    if processed_count:
        previous_sequence = int(db.scalar(
            select(func.max(LiveBacktestTrade.sequence)).where(LiveBacktestTrade.session_id == session.id)
        ) or 0)
        for offset, trade in enumerate(trades, start=1):
            db.add(LiveBacktestTrade(
                session_id=session.id,
                sequence=previous_sequence + offset,
                direction=trade["direction"],
                entry_time_utc=datetime.fromisoformat(trade["entry_time_utc"]),
                exit_time_utc=datetime.fromisoformat(trade["exit_time_utc"]),
                entry_price=Decimal(trade["entry_price"]),
                exit_price=Decimal(trade["exit_price"]),
                quantity_lots=Decimal(trade["quantity_lots"]),
                gross_pnl=Decimal(trade["gross_pnl"]),
                commission=Decimal(trade["commission"]),
                net_pnl=Decimal(trade["net_pnl"]),
                duration_bars=int(trade["duration_bars"]),
                exit_reason=trade["exit_reason"],
            ))
        session.state = new_state
        session.last_processed_bar_utc = last_processed
        session.latest_dataset_id = dataset.id
        session.last_snapshot_at = _to_utc(dataset.created_at)
        session.updated_at = datetime.now(UTC)
        session.error_message = None
        if request is not None and actor is not None:
            record_audit_event(
                db, event_type="live_forward.advanced", outcome="success", actor=actor, request=request,
                resource_type="live_backtest_session", resource_id=session.id,
                details={
                    "dataset_id": dataset.id,
                    "dataset_hash": dataset.canonical_sha256,
                    "processed_closed_bars": processed_count,
                    "newly_closed_trades": len(trades),
                    "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
                },
            )
        db.commit()
    else:
        # Keep the most recently observed snapshot metadata accurate without changing strategy state.
        session.latest_dataset_id = dataset.id
        session.last_snapshot_at = _to_utc(dataset.created_at)
        session.updated_at = datetime.now(UTC)
        db.commit()
    return processed_count


def _advance_running_sessions_for_snapshot(db: Session, dataset: Dataset, *, request: Request, actor: User) -> None:
    sessions = db.scalars(
        select(LiveBacktestSession)
        .where(
            LiveBacktestSession.status == "RUNNING",
            LiveBacktestSession.symbol == dataset.symbol,
            LiveBacktestSession.timeframe == dataset.timeframe,
        )
        .with_for_update()
    ).all()
    for session in sessions:
        try:
            _advance_live_session(db, session, dataset, request=request, actor=actor)
        except HTTPException:
            # Symbol/timeframe are matched above; keep a bad session from breaking snapshot ingestion.
            db.rollback()
        except Exception:
            # Never discard an already-committed market snapshot because one forward session is unhealthy.
            db.rollback()
            failed = db.get(LiveBacktestSession, session.id)
            if failed is not None and failed.status == "RUNNING":
                failed.status = "ERROR"
                failed.error_message = "خطای داخلی هنگام پیشروی جلسه؛ برای بررسی لاگ‌ها و وضعیت Snapshot اقدام کنید."
                failed.updated_at = datetime.now(UTC)
                db.commit()
