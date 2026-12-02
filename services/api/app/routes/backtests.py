"""HTTP routes for the backtests domain."""
from __future__ import annotations

from decimal import Decimal
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select

from ..api_support import Db, _run_summary, _to_utc
from ..audit import record_audit_event
from ..auth import get_current_user, require_roles
from ..config import get_settings
from ..domain.backtest import ENGINE_VERSION, run_backtest
from ..domain.market_data import ParsedBar
from ..domain.strategy import canonical_strategy_hash
from ..models import BacktestEquityPoint, BacktestRun, BacktestTrade, Dataset, MarketBar, User
from ..schemas import (
    BacktestRequest,
    BacktestRunListResponse,
    BacktestRunResponse,
    EquityCurveResponse,
    EquityPointResponse,
    TradeListResponse,
    TradeResponse,
)

router = APIRouter()


@router.post("/backtests", response_model=BacktestRunResponse, status_code=status.HTTP_201_CREATED, tags=["backtests"], dependencies=[Depends(require_roles("owner", "analyst"))])
def create_backtest(
    payload: BacktestRequest,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> BacktestRunResponse:
    settings = get_settings()
    dataset = db.get(Dataset, payload.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Dataset انتخاب‌شده وجود ندارد."})
    if payload.strategy.instrument_symbol.upper() != dataset.symbol.upper():
        raise HTTPException(status_code=422, detail={"code": "SYMBOL_MISMATCH", "message": "نماد StrategySpec با نماد Dataset یکسان نیست."})
    if payload.strategy.timeframe != dataset.timeframe:
        raise HTTPException(status_code=422, detail={"code": "TIMEFRAME_MISMATCH", "message": "تایم‌فریم StrategySpec با Dataset یکسان نیست."})

    stored_bar_count = db.scalar(
        select(func.count()).select_from(MarketBar).where(MarketBar.dataset_id == dataset.id)
    ) or 0
    if stored_bar_count > settings.max_backtest_bars:
        raise HTTPException(
            status_code=413,
            detail={
                "code": "BACKTEST_DATASET_TOO_LARGE",
                "message": f"تعداد کندل‌های Dataset ({stored_bar_count:,}) از سقف این بک‌تست ({settings.max_backtest_bars:,}) بیشتر است.",
            },
        )
    db_bars = db.scalars(
        select(MarketBar).where(MarketBar.dataset_id == dataset.id).order_by(MarketBar.timestamp_utc.asc())
    ).all()
    bars = [
        ParsedBar(
            timestamp_utc=_to_utc(row.timestamp_utc),
            open=Decimal(row.open),
            high=Decimal(row.high),
            low=Decimal(row.low),
            close=Decimal(row.close),
            tick_volume=Decimal(row.tick_volume) if row.tick_volume is not None else None,
            real_volume=Decimal(row.real_volume) if row.real_volume is not None else None,
            spread=Decimal(row.spread) if row.spread is not None else None,
            is_closed=row.is_closed,
        )
        for row in db_bars
    ]
    try:
        result = run_backtest(bars, payload.strategy, payload.execution, max_bars=settings.max_backtest_bars)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail={"code": "BACKTEST_PRECONDITION_FAILED", "message": str(exc)}) from exc

    run_id = str(uuid4())
    run = BacktestRun(
        id=run_id,
        dataset_id=dataset.id,
        strategy_name=payload.strategy.name,
        strategy_hash=canonical_strategy_hash(payload.strategy),
        dataset_hash=dataset.canonical_sha256,
        engine_version=ENGINE_VERSION,
        strategy_spec=payload.strategy.model_dump(mode="json"),
        execution_model=payload.execution.export_dict(),
        metrics={
            **result.metrics,
            "dataset_classification": dataset.classification,
            "data_quality_status": dataset.quality_status,
            "bars_ignored_open_or_unknown": result.bars_ignored,
        },
        bar_count=result.bars_used,
        trade_count=len(result.trades),
    )
    db.add(run)
    db.flush()
    db.add_all(
        [
            BacktestTrade(
                run_id=run_id,
                sequence=trade.sequence,
                direction=trade.direction,
                entry_time_utc=trade.entry_time_utc,
                exit_time_utc=trade.exit_time_utc,
                entry_price=trade.entry_price,
                exit_price=trade.exit_price,
                quantity_lots=trade.quantity_lots,
                gross_pnl=trade.gross_pnl,
                commission=trade.commission,
                net_pnl=trade.net_pnl,
                duration_bars=trade.duration_bars,
                exit_reason=trade.exit_reason,
            )
            for trade in result.trades
        ]
    )
    db.add_all(
        [
            BacktestEquityPoint(
                run_id=run_id,
                sequence=point.sequence,
                timestamp_utc=point.timestamp_utc,
                equity=point.equity,
                drawdown=point.drawdown,
                drawdown_pct=point.drawdown_pct,
            )
            for point in result.equity_curve
        ]
    )
    record_audit_event(
        db,
        event_type="backtest.completed",
        outcome="success",
        actor=actor,
        request=request,
        resource_type="backtest_run",
        resource_id=run_id,
        details={
            "dataset_hash": dataset.canonical_sha256,
            "strategy_hash": run.strategy_hash,
            "engine_version": ENGINE_VERSION,
            "trade_count": len(result.trades),
            "bar_count": result.bars_used,
        },
    )
    db.commit()
    db.refresh(run)
    return _run_summary(run)


@router.get("/backtests", response_model=BacktestRunListResponse, tags=["backtests"])
def list_backtests(
    db: Db,
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> BacktestRunListResponse:
    total = db.scalar(select(func.count()).select_from(BacktestRun)) or 0
    rows = db.scalars(select(BacktestRun).order_by(BacktestRun.created_at.desc()).offset(offset).limit(limit)).all()
    return BacktestRunListResponse(items=[_run_summary(row) for row in rows], total=total)


@router.get("/backtests/{run_id}", response_model=BacktestRunResponse, tags=["backtests"])
def get_backtest(run_id: str, db: Db) -> BacktestRunResponse:
    run = db.get(BacktestRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail={"code": "BACKTEST_NOT_FOUND", "message": "اجرای بک‌تست پیدا نشد."})
    return _run_summary(run)


@router.get("/backtests/{run_id}/trades", response_model=TradeListResponse, tags=["backtests"])
def get_backtest_trades(
    run_id: str,
    db: Db,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=100, ge=1, le=500),
) -> TradeListResponse:
    run = db.get(BacktestRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail={"code": "BACKTEST_NOT_FOUND", "message": "اجرای بک‌تست پیدا نشد."})
    trades = db.scalars(
        select(BacktestTrade)
        .where(BacktestTrade.run_id == run_id)
        .order_by(BacktestTrade.sequence.asc())
        .offset(offset)
        .limit(limit)
    ).all()
    return TradeListResponse(
        run_id=run_id,
        offset=offset,
        limit=limit,
        total=run.trade_count,
        items=[TradeResponse.model_validate(trade) for trade in trades],
    )


@router.get("/backtests/{run_id}/equity", response_model=EquityCurveResponse, tags=["backtests"])
def get_backtest_equity(
    run_id: str,
    db: Db,
    limit: int = Query(default=1500, ge=2, le=5000),
) -> EquityCurveResponse:
    run = db.get(BacktestRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail={"code": "BACKTEST_NOT_FOUND", "message": "اجرای بک‌تست پیدا نشد."})
    rows = db.scalars(
        select(BacktestEquityPoint)
        .where(BacktestEquityPoint.run_id == run_id)
        .order_by(BacktestEquityPoint.sequence.asc())
    ).all()
    if len(rows) > limit:
        step = (len(rows) - 1) / (limit - 1)
        indices = sorted({round(index * step) for index in range(limit)})
        rows = [rows[index] for index in indices]
    return EquityCurveResponse(
        run_id=run_id,
        total_points=run.bar_count,
        returned_points=len(rows),
        items=[
            EquityPointResponse(
                sequence=row.sequence,
                timestamp_utc=_to_utc(row.timestamp_utc),
                equity=row.equity,
                drawdown=row.drawdown,
                drawdown_pct=row.drawdown_pct,
            )
            for row in rows
        ],
    )
