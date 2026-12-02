"""HTTP routes for closed-bar signals and forward-test sessions."""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select

from ..api_support import (
    Db,
    _advance_live_session,
    _ensure_live_session_access,
    _live_session_response,
    _parsed_closed_bars,
    _to_utc,
)
from ..audit import record_audit_event
from ..auth import get_current_user, require_roles
from ..domain.live_forward import closed_bar_fingerprint, initial_live_state
from ..domain.market_data import TIMEFRAME_MINUTES
from ..domain.signals import evaluate_strategy_signals, required_history_bars
from ..domain.strategy import canonical_strategy_hash
from ..models import Dataset, LiveBacktestSession, LiveBacktestTrade, User
from ..schemas import (
    LiveBacktestCreateRequest,
    LiveBacktestIngestRequest,
    LiveBacktestSessionListResponse,
    LiveBacktestSessionResponse,
    LiveBacktestTradeListResponse,
    LiveBacktestTradeResponse,
    SignalMarkerResponse,
    StrategySignalRequest,
    StrategySignalsResponse,
)

router = APIRouter()


@router.post("/market/signals", response_model=StrategySignalsResponse, tags=["signals"], dependencies=[Depends(require_roles("owner", "analyst"))])
def get_strategy_signals(
    payload: StrategySignalRequest,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> StrategySignalsResponse:
    dataset = db.get(Dataset, payload.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Dataset پیدا نشد."})
    if payload.strategy.instrument_symbol.upper() != dataset.symbol.upper() or payload.strategy.timeframe != dataset.timeframe:
        raise HTTPException(status_code=422, detail={"code": "STRATEGY_DATA_MISMATCH", "message": "نماد یا تایم‌فریم Strategy با Dataset تطبیق ندارد."})
    bars = _parsed_closed_bars(db, dataset.id, limit=10_000)
    if len(bars) < 3:
        raise HTTPException(status_code=422, detail={"code": "INSUFFICIENT_CLOSED_BARS", "message": "حداقل سه کندل بسته‌شده برای محاسبه سیگنال لازم است."})
    try:
        events = evaluate_strategy_signals(bars, payload.strategy)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail={"code": "SIGNAL_PRECONDITION_FAILED", "message": str(exc)}) from exc
    markers: list[SignalMarkerResponse] = []
    for index, event in enumerate(events[:-1]):
        if event is None:
            continue
        markers.append(SignalMarkerResponse(
            signal_time_utc=_to_utc(event.timestamp_utc),
            execution_time_utc=_to_utc(bars[index + 1].timestamp_utc),
            execution_price=bars[index + 1].open,
            direction=event.direction,
            code=event.code,
            reason=event.reason,
        ))
    notes = [
        "سیگنال فقط از داده کندل بسته‌شده محاسبه شده و قیمت اجرای فرضی، Open کندل بعدی است.",
        "این‌ها نقاط سیگنال‌اند؛ نقطه اجرای واقعی/فرضی معامله فقط در Trade Ledger بک‌تست ثبت‌شده تأیید می‌شود.",
        "هیچ سفارش واقعی ارسال نشده است.",
    ]
    if len(bars) < dataset.bar_count:
        notes.append("سیگنال‌ها فقط برای ۱۰٬۰۰۰ کندل بسته‌شده اخیر محاسبه شده‌اند.")
    record_audit_event(
        db, event_type="strategy.signals_calculated", outcome="success", actor=actor, request=request,
        resource_type="dataset", resource_id=dataset.id,
        details={"dataset_hash": dataset.canonical_sha256, "strategy_hash": canonical_strategy_hash(payload.strategy), "marker_count": len(markers)},
    )
    db.commit()
    return StrategySignalsResponse(
        dataset_id=dataset.id, dataset_hash=dataset.canonical_sha256,
        strategy_hash=canonical_strategy_hash(payload.strategy), returned_bars=len(bars),
        marker_count=len(markers), markers=markers, notes=notes,
    )


@router.post("/live-backtests", response_model=LiveBacktestSessionResponse, status_code=status.HTTP_201_CREATED, tags=["live-forward-test"], dependencies=[Depends(require_roles("owner", "analyst"))])
def create_live_backtest(
    payload: LiveBacktestCreateRequest,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> LiveBacktestSessionResponse:
    dataset = db.get(Dataset, payload.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Dataset پیدا نشد."})
    if dataset.classification != "USER_SUPPLIED" or not dataset.source_label.startswith("MetaTrader 5 read-only agent;"):
        raise HTTPException(status_code=422, detail={"code": "MT5_SNAPSHOT_REQUIRED", "message": "Forward Test فقط بر پایه Snapshot احراز‌شده‌نشده‌ی MT5 read-only agent آغاز می‌شود."})
    if payload.strategy.instrument_symbol.upper() != dataset.symbol.upper() or payload.strategy.timeframe != dataset.timeframe:
        raise HTTPException(status_code=422, detail={"code": "STRATEGY_DATA_MISMATCH", "message": "نماد یا تایم‌فریم Strategy با Snapshot تطبیق ندارد."})
    bars = _parsed_closed_bars(db, dataset.id, limit=20_000)
    minimum = required_history_bars(payload.strategy)
    if len(bars) < minimum:
        raise HTTPException(status_code=422, detail={"code": "INSUFFICIENT_HISTORY", "message": f"برای ارزیابی امن این استراتژی حداقل {minimum} کندل بسته‌شده لازم است."})

    # A snapshot's import time does not prove that its market data is fresh. Forward
    # simulation is permitted only if the most recent *bar timestamp* is recent enough.
    latest_bar_utc = _to_utc(bars[-1].timestamp_utc)
    now_utc = datetime.now(UTC)
    age_seconds = int((now_utc - latest_bar_utc).total_seconds())
    max_age_seconds = max(30 * 60, TIMEFRAME_MINUTES[dataset.timeframe] * 60 * 3)
    if age_seconds < -120:
        raise HTTPException(status_code=422, detail={
            "code": "FUTURE_DATED_FORWARD_BASELINE",
            "message": "زمان آخرین کندل Snapshot بیش از حد در آینده است؛ ساعت سیستم و Timestamp منبع داده را بررسی کنید.",
            "latest_closed_bar_utc": latest_bar_utc.isoformat(),
        })
    if age_seconds > max_age_seconds:
        raise HTTPException(status_code=422, detail={
            "code": "STALE_FORWARD_BASELINE",
            "message": "Snapshot برای شروع Forward Test بیش از حد قدیمی است. ابتدا از MT5 یک Snapshot تازه از کندل‌های بسته‌شده وارد کنید.",
            "latest_closed_bar_utc": latest_bar_utc.isoformat(),
            "age_seconds": age_seconds,
            "max_age_seconds": max_age_seconds,
        })
    try:
        evaluate_strategy_signals(bars, payload.strategy)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail={"code": "STRATEGY_NOT_EXECUTABLE", "message": str(exc)}) from exc
    session_id = str(uuid4())
    now = datetime.now(UTC)
    forward_state = initial_live_state(payload.execution)
    forward_state["last_processed_bar_fingerprint"] = closed_bar_fingerprint(bars[-1])
    session = LiveBacktestSession(
        id=session_id,
        created_by_user_id=actor.id,
        symbol=dataset.symbol,
        timeframe=dataset.timeframe,
        status="RUNNING",
        strategy_name=payload.strategy.name,
        strategy_hash=canonical_strategy_hash(payload.strategy),
        strategy_spec=payload.strategy.model_dump(mode="json"),
        execution_model=payload.execution.export_dict(),
        state=forward_state,
        base_dataset_id=dataset.id,
        latest_dataset_id=dataset.id,
        dataset_hash_at_start=dataset.canonical_sha256,
        last_processed_bar_utc=_to_utc(bars[-1].timestamp_utc),
        last_snapshot_at=_to_utc(dataset.created_at),
        created_at=now,
        updated_at=now,
    )
    db.add(session)
    record_audit_event(
        db, event_type="live_forward.started", outcome="success", actor=actor, request=request,
        resource_type="live_backtest_session", resource_id=session_id,
        details={"dataset_id": dataset.id, "dataset_hash": dataset.canonical_sha256, "strategy_hash": session.strategy_hash, "mode": "CLOSED_BAR_FORWARD_SIMULATION"},
    )
    db.commit()
    db.refresh(session)
    return _live_session_response(db, session)


@router.get("/live-backtests", response_model=LiveBacktestSessionListResponse, tags=["live-forward-test"])
def list_live_backtests(
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
    limit: int = Query(default=10, ge=1, le=100),
) -> LiveBacktestSessionListResponse:
    query = select(LiveBacktestSession)
    if actor.role != "owner":
        query = query.where(LiveBacktestSession.created_by_user_id == actor.id)
    total = int(db.scalar(select(func.count()).select_from(query.subquery())) or 0)
    sessions = db.scalars(query.order_by(LiveBacktestSession.created_at.desc()).limit(limit)).all()
    return LiveBacktestSessionListResponse(items=[_live_session_response(db, item) for item in sessions], total=total)


@router.get("/live-backtests/{session_id}", response_model=LiveBacktestSessionResponse, tags=["live-forward-test"])
def get_live_backtest(
    session_id: str,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> LiveBacktestSessionResponse:
    session = db.get(LiveBacktestSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail={"code": "LIVE_BACKTEST_NOT_FOUND", "message": "جلسه یافت نشد."})
    _ensure_live_session_access(session, actor)
    return _live_session_response(db, session)


@router.post("/live-backtests/{session_id}/ingest", response_model=LiveBacktestSessionResponse, tags=["live-forward-test"], dependencies=[Depends(require_roles("owner", "analyst"))])
def ingest_live_backtest_snapshot(
    session_id: str,
    payload: LiveBacktestIngestRequest,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> LiveBacktestSessionResponse:
    session = db.get(LiveBacktestSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail={"code": "LIVE_BACKTEST_NOT_FOUND", "message": "جلسه یافت نشد."})
    _ensure_live_session_access(session, actor)
    dataset = db.get(Dataset, payload.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Snapshot انتخاب‌شده پیدا نشد."})
    if dataset.symbol != session.symbol or dataset.timeframe != session.timeframe:
        raise HTTPException(status_code=422, detail={"code": "SNAPSHOT_SYMBOL_TIMEFRAME_MISMATCH", "message": "نماد/تایم‌فریم Snapshot با جلسه تطبیق ندارد."})
    _advance_live_session(db, session, dataset, request=request, actor=actor)
    db.refresh(session)
    return _live_session_response(db, session)


@router.post("/live-backtests/{session_id}/stop", response_model=LiveBacktestSessionResponse, tags=["live-forward-test"], dependencies=[Depends(require_roles("owner", "analyst"))])
def stop_live_backtest(
    session_id: str,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> LiveBacktestSessionResponse:
    session = db.get(LiveBacktestSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail={"code": "LIVE_BACKTEST_NOT_FOUND", "message": "جلسه یافت نشد."})
    _ensure_live_session_access(session, actor)
    if session.status == "RUNNING":
        now = datetime.now(UTC)
        session.status = "STOPPED"
        session.stopped_at = now
        session.updated_at = now
        record_audit_event(db, event_type="live_forward.stopped", outcome="success", actor=actor, request=request,
                           resource_type="live_backtest_session", resource_id=session.id,
                           details={"last_processed_bar_utc": _to_utc(session.last_processed_bar_utc).isoformat()})
        db.commit()
        db.refresh(session)
    return _live_session_response(db, session)


@router.get("/live-backtests/{session_id}/trades", response_model=LiveBacktestTradeListResponse, tags=["live-forward-test"])
def list_live_backtest_trades(
    session_id: str,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0, le=1_000_000),
) -> LiveBacktestTradeListResponse:
    session = db.get(LiveBacktestSession, session_id)
    if session is None:
        raise HTTPException(status_code=404, detail={"code": "LIVE_BACKTEST_NOT_FOUND", "message": "جلسه یافت نشد."})
    _ensure_live_session_access(session, actor)
    total = int(db.scalar(select(func.count()).select_from(LiveBacktestTrade).where(LiveBacktestTrade.session_id == session.id)) or 0)
    rows = db.scalars(
        select(LiveBacktestTrade).where(LiveBacktestTrade.session_id == session.id)
        .order_by(LiveBacktestTrade.sequence.asc()).offset(offset).limit(limit)
    ).all()
    return LiveBacktestTradeListResponse(session_id=session.id, offset=offset, limit=limit, total=total, items=[LiveBacktestTradeResponse.model_validate(row) for row in rows])
