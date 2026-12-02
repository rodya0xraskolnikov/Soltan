"""HTTP routes for instrument metadata, market data and datasets."""
from __future__ import annotations

import asyncio
import csv
import io
import json
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select

from ..api_support import (
    Db,
    _advance_running_sessions_for_snapshot,
    _dataset_summary,
    _dataset_volume_source,
    _latest_mt5_snapshot,
    _live_quote_response,
    _persist_dataset,
    _to_utc,
)
from ..audit import record_audit_event
from ..auth import get_current_user, require_roles
from ..config import get_settings
from ..domain.indicators import (
    compute_requested_indicators,
    indicator_kind,
    indicator_label,
    vwap_volume_source,
)
from ..domain.market_data import ParsedBar, parse_ohlc_csv
from ..domain.tick_data import canonical_mt5_tick_hash, mt5_tick_quality_flags
from ..domain.tick_aggregation import TickPrice, TickPriceBasis, aggregate_ticks_to_candles
from ..models import Dataset, MarketBar, MarketTick, Mt5LiveQuote, User
from ..schemas import (
    BarResponse,
    DatasetListResponse,
    DatasetSummary,
    IndicatorPointResponse,
    IndicatorSeriesResponse,
    InstrumentStatusResponse,
    MarketBarsRangeResponse,
    MarketBarsResponse,
    MarketIndicatorsResponse,
    Mt5InstrumentSpec,
    Mt5QuoteIngestRequest,
    Mt5QuoteResponse,
    Mt5TickPayload,
    Mt5TicksIngestRequest,
    Mt5TicksIngestResponse,
    MarketTickResponse,
    MarketTicksResponse,
    MarketTickCandleResponse,
    MarketTickCandlesResponse,
    Mt5SnapshotRequest,
    Mt5SnapshotResponse,
    Mt5SnapshotStatusResponse,
)

router = APIRouter()


@router.get("/instruments", response_model=list[InstrumentStatusResponse], tags=["market-data"])
def instruments(db: Db) -> list[InstrumentStatusResponse]:
    snapshot = _latest_mt5_snapshot(db)
    metadata = (snapshot.quality_summary.get("source_metadata", {}) if snapshot else {})
    spec = metadata.get("instrument_spec", {}) if isinstance(metadata, dict) else {}
    broker_symbol = metadata.get("broker_symbol") if isinstance(metadata, dict) else None
    has_contract_size = bool(spec.get("contract_size_units_per_lot")) if isinstance(spec, dict) else False
    has_tick_size = bool(spec.get("tick_size")) if isinstance(spec, dict) else False
    has_tick_value = bool(spec.get("tick_value")) if isinstance(spec, dict) else False
    complete_spec = has_contract_size and has_tick_size and has_tick_value
    return [
        InstrumentStatusResponse(
            symbol=snapshot.symbol if snapshot else "XAUUSD",
            description="Gold / US Dollar",
            broker_symbol=broker_symbol,
            contract_size_units_per_lot=spec.get("contract_size_units_per_lot") if isinstance(spec, dict) else None,
            tick_size=spec.get("tick_size") if isinstance(spec, dict) else None,
            tick_value=spec.get("tick_value") if isinstance(spec, dict) else None,
            point=spec.get("point") if isinstance(spec, dict) else None,
            digits=spec.get("digits") if isinstance(spec, dict) else None,
            currency_base=spec.get("currency_base") if isinstance(spec, dict) else None,
            currency_profit=spec.get("currency_profit") if isinstance(spec, dict) else None,
            currency_margin=spec.get("currency_margin") if isinstance(spec, dict) else None,
            source="MetaTrader 5 terminal (reported by read-only agent)" if snapshot else None,
            status="SPEC_REPORTED_BY_MT5_TERMINAL" if complete_spec else "CONTRACT_SPEC_REQUIRED",
            note=(
                "مشخصات از ترمینال MT5 گزارش شده‌اند؛ هویت بروکر و صحت آن‌ها مستقل از ترمینال تأیید نشده است. "
                "واحد Tick Value مطابق قرارداد گزارش‌شده بروکر است."
                if complete_spec
                else "مشخصات کامل قرارداد باید از منبع بروکر تأیید شود؛ هیچ مقدار پیش‌فرض بروکری فرض نشده است."
            ),
        )
    ]


@router.get("/mt5/status", response_model=Mt5SnapshotStatusResponse, tags=["mt5"])
def mt5_snapshot_status(db: Db) -> Mt5SnapshotStatusResponse:
    snapshot = _latest_mt5_snapshot(db)
    if snapshot is None:
        return Mt5SnapshotStatusResponse(
            snapshot_state="NO_SNAPSHOT",
            last_snapshot_at=None,
            snapshot_age_seconds=None,
            dataset_id=None,
            symbol=None,
            broker_symbol=None,
            timeframe=None,
            bar_count=None,
            terminal_version=None,
            instrument_spec=None,
            provenance_status="NO_DATA",
        )

    metadata = snapshot.quality_summary.get("source_metadata", {})
    metadata = metadata if isinstance(metadata, dict) else {}
    last_snapshot_at = _to_utc(snapshot.created_at)
    age = max(0, int((datetime.now(UTC) - last_snapshot_at).total_seconds()))
    return Mt5SnapshotStatusResponse(
        snapshot_state="SNAPSHOT_AVAILABLE",
        last_snapshot_at=last_snapshot_at,
        snapshot_age_seconds=age,
        dataset_id=snapshot.id,
        symbol=snapshot.symbol,
        broker_symbol=metadata.get("broker_symbol"),
        timeframe=snapshot.timeframe,
        bar_count=snapshot.bar_count,
        terminal_version=metadata.get("terminal_version"),
        instrument_spec=(
            Mt5InstrumentSpec.model_validate(metadata["instrument_spec"])
            if isinstance(metadata.get("instrument_spec"), dict)
            else None
        ),
        provenance_status="USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED",
    )


@router.post(
    "/mt5/snapshots",
    response_model=Mt5SnapshotResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["mt5"],
    dependencies=[Depends(require_roles("owner", "analyst"))],
)
def import_mt5_snapshot(
    payload: Mt5SnapshotRequest,
    request: Request,
    response: Response,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> Mt5SnapshotResponse:
    """Persist an immutable closed-bar snapshot submitted by the Windows MT5 agent.

    The API never imports MetaTrader5 itself: the official Python package connects to a
    locally installed Windows terminal, so the host agent submits a validated snapshot.
    """
    settings = get_settings()
    if len(payload.bars) > settings.max_mt5_snapshot_bars:
        raise HTTPException(
            status_code=413,
            detail={
                "code": "MT5_SNAPSHOT_TOO_LARGE",
                "message": f"تعداد کندل‌ها از سقف همگام‌سازی ({settings.max_mt5_snapshot_bars:,}) بیشتر است.",
            },
        )

    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(("timestamp_utc", "open", "high", "low", "close", "tick_volume", "real_volume", "spread", "is_closed"))
    for bar in payload.bars:
        writer.writerow(
            (
                _to_utc(bar.timestamp_utc).isoformat().replace("+00:00", "Z"),
                str(bar.open),
                str(bar.high),
                str(bar.low),
                str(bar.close),
                str(bar.tick_volume) if bar.tick_volume is not None else "",
                str(bar.real_volume) if bar.real_volume is not None else "",
                str(bar.spread) if bar.spread is not None else "",
                "true",
            )
        )
    parsed = parse_ohlc_csv(
        output.getvalue().encode("utf-8"),
        source_timezone="UTC",
        assume_all_closed=False,
        max_rows=settings.max_csv_rows,
    )
    source_label = (
        f"MetaTrader 5 read-only agent; broker_symbol={payload.broker_symbol}; "
        "provenance asserted by authenticated user, not independently verified"
    )
    spec = payload.instrument_spec.model_dump(mode="json")
    metadata: dict[str, Any] = {
        "provider": "MetaTrader5",
        "broker_symbol": payload.broker_symbol,
        "terminal_version": payload.terminal_version,
        "instrument_spec": {key: str(value) if value is not None else None for key, value in spec.items()},
        "spread_unit": "BROKER_POINTS",
        "bars_are_closed_only": True,
        "sync_mode": "IMMUTABLE_SNAPSHOT",
        "provenance_status": "USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED",
    }
    existing_candidates = db.scalars(
        select(Dataset)
        .where(
            Dataset.canonical_sha256 == parsed.canonical_sha256,
            Dataset.symbol == payload.symbol.upper(),
            Dataset.timeframe == payload.timeframe,
            Dataset.classification == "USER_SUPPLIED",
            Dataset.source_label == source_label,
        )
        .order_by(Dataset.created_at.desc())
        .limit(5)
    ).all()
    existing = next(
        (
            candidate
            for candidate in existing_candidates
            if candidate.quality_summary.get("source_metadata") == metadata
        ),
        None,
    )
    if existing is not None:
        response.status_code = status.HTTP_200_OK
        record_audit_event(
            db,
            event_type="provider.mt5_snapshot_reused",
            outcome="success",
            actor=actor,
            request=request,
            resource_type="dataset",
            resource_id=existing.id,
            details={
                "symbol": payload.symbol.upper(),
                "timeframe": payload.timeframe,
                "bar_count": existing.bar_count,
                "dataset_hash": existing.canonical_sha256,
                "reason_code": "identical_snapshot_reused",
            },
        )
        db.commit()
        return Mt5SnapshotResponse(
            dataset=_dataset_summary(existing),
            created=False,
            received_bars=len(payload.bars),
            provenance_status="USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED",
            spread_unit="BROKER_POINTS",
        )

    last_timestamp = _to_utc(payload.bars[-1].timestamp_utc)
    dataset = _persist_dataset(
        db,
        request=request,
        actor=actor,
        parsed=parsed,
        name=payload.name or f"MT5 {payload.symbol.upper()} {payload.timeframe} snapshot {last_timestamp:%Y-%m-%d %H:%M UTC}",
        symbol=payload.symbol,
        timeframe=payload.timeframe,
        classification="USER_SUPPLIED",
        source_label=source_label,
        audit_event_type="provider.mt5_snapshot_imported",
        source_metadata=metadata,
    )
    # Newly imported snapshots advance opted-in forward-test sessions. Snapshot persistence
    # is committed above; a failed session never makes an accepted market-data import fail.
    _advance_running_sessions_for_snapshot(db, dataset, request=request, actor=actor)
    return Mt5SnapshotResponse(
        dataset=_dataset_summary(dataset),
        created=True,
        received_bars=len(payload.bars),
        provenance_status="USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED",
        spread_unit="BROKER_POINTS",
    )


@router.get("/datasets", response_model=DatasetListResponse, tags=["market-data"])
def list_datasets(
    db: Db,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> DatasetListResponse:
    total = db.scalar(select(func.count()).select_from(Dataset)) or 0
    rows = db.scalars(select(Dataset).order_by(Dataset.created_at.desc()).offset(offset).limit(limit)).all()
    return DatasetListResponse(items=[_dataset_summary(row) for row in rows], total=total)


@router.post("/datasets/import", response_model=DatasetSummary, status_code=status.HTTP_201_CREATED, tags=["market-data"], dependencies=[Depends(require_roles("owner", "analyst"))])
async def import_dataset(
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
    file: Annotated[UploadFile, File(description="CSV with timestamp/open/high/low/close columns")],
    name: Annotated[str, Form(min_length=1, max_length=200)],
    symbol: Annotated[str, Form(min_length=1, max_length=32)] = "XAUUSD",
    timeframe: Annotated[str, Form()] = "M1",
    source_timezone: Annotated[str, Form()] = "UTC",
    classification: Annotated[Literal["USER_SUPPLIED", "SYNTHETIC"], Form()] = "USER_SUPPLIED",
    source_label: Annotated[str, Form(max_length=200)] = "User-supplied CSV; source not independently verified",
    assume_all_closed: Annotated[bool, Form()] = False,
) -> DatasetSummary:
    settings = get_settings()
    content = await file.read(settings.max_csv_upload_bytes + 1)
    if len(content) > settings.max_csv_upload_bytes:
        raise HTTPException(status_code=413, detail={"code": "UPLOAD_TOO_LARGE", "message": f"سقف حجم فایل {settings.max_csv_upload_bytes // (1024 * 1024)} مگابایت است."})
    parsed = parse_ohlc_csv(
        content,
        source_timezone=source_timezone,
        assume_all_closed=assume_all_closed,
        max_rows=settings.max_csv_rows,
    )
    if classification == "SYNTHETIC" and not source_label.strip():
        source_label = "Synthetic user-provided CSV"
    dataset = _persist_dataset(
        db,
        request=request,
        actor=actor,
        parsed=parsed,
        name=name,
        symbol=symbol,
        timeframe=timeframe,
        classification=classification,
        source_label=source_label,
        audit_event_type="dataset.imported",
    )
    return _dataset_summary(dataset)


@router.post("/datasets/demo", response_model=DatasetSummary, status_code=status.HTTP_201_CREATED, tags=["market-data"], dependencies=[Depends(require_roles("owner", "analyst"))])
def load_demo_dataset(
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> DatasetSummary:
    settings = get_settings()
    if not request.app.state.enable_demo_fixture:
        raise HTTPException(status_code=404, detail={"code": "DEMO_DISABLED", "message": "داده آزمایشی در این محیط غیرفعال است."})
    path: Path = settings.project_root / "data" / "fixtures" / "xauusd_m1_synthetic.csv"
    if not path.is_file():
        raise HTTPException(status_code=503, detail={"code": "DEMO_FIXTURE_MISSING", "message": "فایل fixture آزمایشی در مخزن موجود نیست."})
    content = path.read_bytes()
    parsed = parse_ohlc_csv(content, source_timezone="UTC", assume_all_closed=False, max_rows=settings.max_csv_rows)
    existing = db.scalar(
        select(Dataset).where(
            Dataset.raw_sha256 == parsed.raw_sha256,
            Dataset.classification == "SYNTHETIC",
        )
    )
    if existing is not None:
        record_audit_event(
            db,
            event_type="dataset.demo_loaded",
            outcome="success",
            actor=actor,
            request=request,
            resource_type="dataset",
            resource_id=existing.id,
            details={"reason_code": "existing_demo_dataset_reused", "classification": "SYNTHETIC"},
        )
        db.commit()
        return _dataset_summary(existing)
    dataset = _persist_dataset(
        db,
        request=request,
        actor=actor,
        parsed=parsed,
        name="XAUUSD M1 — Synthetic QA Fixture",
        symbol="XAUUSD",
        timeframe="M1",
        classification="SYNTHETIC",
        source_label="Repository fixture; synthetic deterministic data, not market prices",
        audit_event_type="dataset.demo_loaded",
    )
    return _dataset_summary(dataset)


@router.get("/datasets/{dataset_id}", response_model=DatasetSummary, tags=["market-data"])
def get_dataset(dataset_id: str, db: Db) -> DatasetSummary:
    dataset = db.get(Dataset, dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Dataset پیدا نشد."})
    return _dataset_summary(dataset)


@router.post("/mt5/quotes", response_model=Mt5QuoteResponse, tags=["mt5"], dependencies=[Depends(require_roles("owner", "analyst"))])
def ingest_mt5_quote(
    payload: Mt5QuoteIngestRequest,
    db: Db,
) -> Mt5QuoteResponse:
    key = (payload.symbol.strip().upper(), payload.timeframe)
    record = db.get(Mt5LiveQuote, key)
    incoming_timestamp = _to_utc(payload.timestamp_utc) if payload.timestamp_utc else None
    if record is not None and incoming_timestamp is not None and record.timestamp_utc is not None:
        if incoming_timestamp < _to_utc(record.timestamp_utc):
            raise HTTPException(status_code=409, detail={
                "code": "OUT_OF_ORDER_QUOTE",
                "message": "Quote قدیمی‌تر از آخرین Quote ثبت‌شده است و پذیرفته نشد.",
            })
    current = payload.current_bar
    now = datetime.now(UTC)
    if record is None:
        record = Mt5LiveQuote(symbol=key[0], timeframe=key[1])
        db.add(record)
    record.broker_symbol = payload.broker_symbol
    record.terminal_version = payload.terminal_version
    record.state = payload.state
    record.timestamp_utc = incoming_timestamp
    record.received_at = now
    record.bid = payload.bid
    record.ask = payload.ask
    record.last = payload.last
    record.spread_price = payload.spread_price
    record.age_seconds_at_ingest = payload.age_seconds
    record.current_bar_timestamp_utc = _to_utc(current.timestamp_utc) if current else None
    record.current_bar_open = current.open if current else None
    record.current_bar_high = current.high if current else None
    record.current_bar_low = current.low if current else None
    record.current_bar_close = current.close if current else None
    record.current_bar_tick_volume = current.tick_volume if current else None
    record.current_bar_real_volume = current.real_volume if current else None
    record.current_bar_spread = current.spread if current else None
    record.current_bar_is_closed = False
    db.commit()
    db.refresh(record)
    return _live_quote_response(record, max_age_seconds=get_settings().max_quote_age_seconds)


@router.get("/mt5/quotes/latest", response_model=Mt5QuoteResponse, tags=["mt5"])
def get_latest_mt5_quote(
    db: Db,
    symbol: str = Query(default="XAUUSD", min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$"),
    timeframe: str = Query(default="M1", pattern=r"^(M1|M5|M15|M30|H1|H4|D1)$"),
) -> Mt5QuoteResponse:
    record = db.get(Mt5LiveQuote, (symbol.strip().upper(), timeframe))
    if record is None:
        raise HTTPException(status_code=404, detail={"code": "MT5_QUOTE_NOT_AVAILABLE", "message": "هنوز Quote زنده‌ای از Agent دریافت نشده است."})
    return _live_quote_response(record, max_age_seconds=get_settings().max_quote_age_seconds)


@router.get("/mt5/quotes/stream", tags=["mt5"])
async def stream_mt5_quotes(
    request: Request,
    symbol: str = Query(default="XAUUSD", min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$"),
    timeframe: str = Query(default="M1", pattern=r"^(M1|M5|M15|M30|H1|H4|D1)$"),
) -> StreamingResponse:
    """Authenticated SSE stream of persisted MT5 quotes and broker-reported forming bars."""
    normalized_symbol = symbol.strip().upper()
    session_factory = request.app.state.session_factory
    max_age_seconds = get_settings().max_quote_age_seconds

    async def events():
        last_signature = None
        last_snapshot_id = None
        heartbeat_counter = 0
        yield "retry: 2000\n\n"
        while not await request.is_disconnected():
            pending_events: list[str] = []
            with session_factory() as session:
                record = session.get(Mt5LiveQuote, (normalized_symbol, timeframe))
                if record is not None:
                    # Recompute freshness on every heartbeat. A silent/disconnected Agent
                    # must transition the browser to STALE even when no new DB write arrives.
                    response = _live_quote_response(record, max_age_seconds=max_age_seconds)
                    signature = (
                        record.received_at.isoformat(),
                        record.timestamp_utc.isoformat() if record.timestamp_utc else None,
                        response.state,
                    )
                    if signature != last_signature:
                        payload = json.dumps(response.model_dump(mode="json"), separators=(",", ":"), ensure_ascii=False)
                        pending_events.append(f"event: quote\ndata: {payload}\n\n")
                        last_signature = signature

                # Scope snapshot notifications to the active chart. This prevents an H1
                # dataset or another symbol from being pushed into an M1 chart.
                latest_snapshot = _latest_mt5_snapshot(
                    session, symbol=normalized_symbol, timeframe=timeframe
                )
                if latest_snapshot is not None and latest_snapshot.id != last_snapshot_id:
                    snapshot_payload = {
                        "dataset_id": latest_snapshot.id,
                        "symbol": latest_snapshot.symbol,
                        "timeframe": latest_snapshot.timeframe,
                        "end_time_utc": _to_utc(latest_snapshot.end_time_utc).isoformat(),
                        "canonical_sha256": latest_snapshot.canonical_sha256,
                    }
                    encoded = json.dumps(snapshot_payload, separators=(",", ":"), ensure_ascii=False)
                    pending_events.append(f"event: snapshot\ndata: {encoded}\n\n")
                    last_snapshot_id = latest_snapshot.id

            # Never hold a DB transaction/session open while the client consumes SSE.
            for pending_event in pending_events:
                yield pending_event

            heartbeat_counter += 1
            if heartbeat_counter >= 15:
                yield ": keep-alive\n\n"
                heartbeat_counter = 0
            await asyncio.sleep(1)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no", "Connection": "keep-alive"},
    )


@router.post(
    "/mt5/ticks",
    response_model=Mt5TicksIngestResponse,
    status_code=status.HTTP_201_CREATED,
    tags=["mt5", "market-data"],
    dependencies=[Depends(require_roles("owner", "analyst"))],
)
def ingest_mt5_ticks(
    payload: Mt5TicksIngestRequest,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> Mt5TicksIngestResponse:
    """Persist a bounded, idempotent batch of broker-reported MT5 ticks."""
    symbol = payload.symbol.strip().upper()
    broker_symbol = payload.broker_symbol.strip()
    received_at = datetime.now(UTC)
    rows: list[dict[str, Any]] = []
    timestamps: list[datetime] = []
    previous_timestamp: datetime | None = None
    out_of_order_ticks = 0
    for tick in payload.ticks:
        timestamp = _to_utc(tick.timestamp_utc)
        timestamps.append(timestamp)
        is_out_of_order = previous_timestamp is not None and timestamp < previous_timestamp
        if is_out_of_order:
            out_of_order_ticks += 1
        previous_timestamp = timestamp
        event_hash = canonical_mt5_tick_hash(
            symbol=symbol,
            broker_symbol=broker_symbol,
            timestamp_utc=timestamp,
            bid=tick.bid,
            ask=tick.ask,
            last=tick.last,
            volume=tick.volume,
            volume_real=tick.volume_real,
            flags=tick.flags,
        )
        rows.append(
            {
                "provider_id": "mt5_terminal",
                "symbol": symbol,
                "broker_symbol": broker_symbol,
                "terminal_version": payload.terminal_version,
                "event_hash": event_hash,
                "timestamp_utc": timestamp,
                "received_at": received_at,
                "bid": tick.bid,
                "ask": tick.ask,
                "last": tick.last,
                "volume": tick.volume,
                "volume_real": tick.volume_real,
                "flags": tick.flags,
                "data_classification": "BROKER_REPORTED",
                "quality_flags": mt5_tick_quality_flags(
                    bid=tick.bid,
                    ask=tick.ask,
                    last=tick.last,
                    volume=tick.volume,
                    volume_real=tick.volume_real,
                    timestamp_utc=timestamp,
                    received_at_utc=received_at,
                    out_of_order=is_out_of_order,
                ),
            }
        )

    dialect_name = db.get_bind().dialect.name
    if dialect_name == "sqlite":
        from sqlalchemy.dialects.sqlite import insert as dialect_insert
    elif dialect_name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert as dialect_insert
    else:
        raise HTTPException(
            status_code=501,
            detail={"code": "TICK_STORAGE_DIALECT_UNSUPPORTED", "message": "ذخیره Tick برای نوع پایگاه داده فعلی پیکربندی نشده است."},
        )

    statement = dialect_insert(MarketTick).values(rows).on_conflict_do_nothing(
        index_elements=["provider_id", "symbol", "event_hash"]
    )
    result = db.execute(statement)
    inserted = max(0, int(result.rowcount or 0))
    duplicate_count = len(rows) - inserted

    record_audit_event(
        db,
        event_type="provider.mt5_ticks_ingested",
        outcome="success",
        actor=actor,
        request=request,
        resource_type="market_tick_batch",
        resource_id=f"{symbol}:{broker_symbol}",
        details={
            "provider_id": "mt5_terminal",
            "symbol": symbol,
            "broker_symbol": broker_symbol,
            "received_ticks": len(rows),
            "inserted_ticks": inserted,
            "duplicate_ticks": duplicate_count,
            "out_of_order_ticks": out_of_order_ticks,
            "first_timestamp_utc": min(timestamps).isoformat(),
            "last_timestamp_utc": max(timestamps).isoformat(),
            "data_classification": "BROKER_REPORTED",
        },
    )
    db.commit()
    return Mt5TicksIngestResponse(
        symbol=symbol,
        broker_symbol=broker_symbol,
        received_ticks=len(rows),
        inserted_ticks=inserted,
        duplicate_ticks=duplicate_count,
        first_timestamp_utc=min(timestamps),
        last_timestamp_utc=max(timestamps),
        note=(
            "Tickها از ترمینال بروکر گزارش شده‌اند؛ این داده‌ها Tape تجمیع‌شده بازار جهانی XAUUSD نیستند. "
            "فیلدهای volume و volume_real با معنای گزارش‌شده ترمینال حفظ شده‌اند و سمت معامله‌گر از آن‌ها حدس زده نمی‌شود."
        ),
    )


@router.get("/market/ticks", response_model=MarketTicksResponse, tags=["market-data"])
def market_ticks(
    db: Db,
    symbol: str = Query(default="XAUUSD", min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$"),
    broker_symbol: str | None = Query(default=None, min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._-]+$"),
    after_utc: datetime | None = Query(default=None),
    before_utc: datetime | None = Query(default=None),
    limit: int = Query(default=1_000, ge=1, le=5_000),
) -> MarketTicksResponse:
    """Read an indexed time-bounded slice of stored broker ticks in chronological order."""
    if after_utc is not None and (after_utc.tzinfo is None or after_utc.utcoffset() is None):
        raise HTTPException(status_code=422, detail={"code": "INVALID_TICK_CURSOR", "message": "after_utc باید دارای UTC offset باشد."})
    if before_utc is not None and (before_utc.tzinfo is None or before_utc.utcoffset() is None):
        raise HTTPException(status_code=422, detail={"code": "INVALID_TICK_CURSOR", "message": "before_utc باید دارای UTC offset باشد."})
    if after_utc is not None and before_utc is not None and _to_utc(after_utc) >= _to_utc(before_utc):
        raise HTTPException(status_code=422, detail={"code": "INVALID_TICK_RANGE", "message": "after_utc باید قبل از before_utc باشد."})

    statement = select(MarketTick).where(
        MarketTick.provider_id == "mt5_terminal",
        MarketTick.symbol == symbol.strip().upper(),
    )
    if broker_symbol:
        statement = statement.where(MarketTick.broker_symbol == broker_symbol.strip())
    if after_utc is not None:
        statement = statement.where(MarketTick.timestamp_utc >= _to_utc(after_utc))
    if before_utc is not None:
        statement = statement.where(MarketTick.timestamp_utc < _to_utc(before_utc))

    records = db.scalars(
        statement.order_by(MarketTick.timestamp_utc.desc(), MarketTick.id.desc()).limit(limit)
    ).all()
    records = list(reversed(records))
    return MarketTicksResponse(
        symbol=symbol.strip().upper(),
        returned_ticks=len(records),
        ticks=[
            MarketTickResponse(
                id=record.id,
                provider_id=record.provider_id,
                symbol=record.symbol,
                broker_symbol=record.broker_symbol,
                terminal_version=record.terminal_version,
                timestamp_utc=_to_utc(record.timestamp_utc),
                received_at=_to_utc(record.received_at),
                bid=record.bid,
                ask=record.ask,
                last=record.last,
                volume=record.volume,
                volume_real=record.volume_real,
                flags=record.flags,
                data_classification=record.data_classification,
                quality_flags=record.quality_flags,
            )
            for record in records
        ],
        note=(
            "داده‌ها متعلق به فید همان ترمینال/بروکر هستند. این Endpoint داده Trade-by-Trade تجمیع‌شده بازار جهانی یا "
            "Aggressor Side تأییدشده ارائه نمی‌کند."
        ),
    )


@router.get("/market/ticks/candles", response_model=MarketTickCandlesResponse, tags=["market-data"])
def market_tick_candles(
    db: Db,
    symbol: str = Query(default="XAUUSD", min_length=1, max_length=32, pattern=r"^[A-Za-z0-9._-]+$"),
    broker_symbol: str | None = Query(default=None, min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._-]+$"),
    from_utc: datetime = Query(),
    to_utc: datetime = Query(),
    timeframe: str = Query(default="M1", pattern=r"^(M1|M5|M15|M30|H1|H4|D1)$"),
    price_basis: str = Query(default="LAST", pattern=r"^(LAST|BID|ASK|MID)$"),
) -> MarketTickCandlesResponse:
    """Aggregate a bounded broker-tick range; midpoint candles remain explicitly estimated."""
    if from_utc.tzinfo is None or from_utc.utcoffset() is None or to_utc.tzinfo is None or to_utc.utcoffset() is None:
        raise HTTPException(status_code=422, detail={"code": "INVALID_TICK_RANGE", "message": "from_utc و to_utc باید دارای UTC offset باشند."})
    lower = _to_utc(from_utc)
    upper = _to_utc(to_utc)
    if lower >= upper:
        raise HTTPException(status_code=422, detail={"code": "INVALID_TICK_RANGE", "message": "from_utc باید قبل از to_utc باشد."})

    predicates = [
        MarketTick.provider_id == "mt5_terminal",
        MarketTick.symbol == symbol.strip().upper(),
        MarketTick.timestamp_utc >= lower,
        MarketTick.timestamp_utc < upper,
    ]
    if broker_symbol:
        predicates.append(MarketTick.broker_symbol == broker_symbol.strip())
    max_aggregation_ticks = 20_000
    # Enforce the cap in the data query itself. A separate COUNT followed by an
    # unbounded SELECT is vulnerable to concurrent ingestion between the two reads.
    rows = db.scalars(
        select(MarketTick)
        .where(*predicates)
        .order_by(MarketTick.timestamp_utc.asc(), MarketTick.id.asc())
        .limit(max_aggregation_ticks + 1)
    ).all()
    if len(rows) > max_aggregation_ticks:
        raise HTTPException(
            status_code=413,
            detail={"code": "TICK_AGGREGATION_LIMIT_EXCEEDED", "message": f"برای تجمیع، حداکثر {max_aggregation_ticks:,} Tick در هر درخواست مجاز است."},
        )
    basis = TickPriceBasis(price_basis)
    aggregated = aggregate_ticks_to_candles(
        [TickPrice(timestamp_utc=_to_utc(row.timestamp_utc), bid=row.bid, ask=row.ask, last=row.last) for row in rows],
        timeframe=timeframe,
        price_basis=basis,
    )
    classification = "ESTIMATED" if basis is TickPriceBasis.MID else "BROKER_REPORTED"
    return MarketTickCandlesResponse(
        symbol=symbol.strip().upper(),
        timeframe=timeframe,
        price_basis=basis.value,
        data_classification=classification,
        ticks_considered=len(rows),
        candles=[
            MarketTickCandleResponse(
                timestamp_utc=item.timestamp_utc,
                open=item.open,
                high=item.high,
                low=item.low,
                close=item.close,
                tick_count=item.tick_count,
            )
            for item in aggregated
        ],
        note=(
            "کندل‌های LAST از Last قیمت گزارش‌شده بروکر ساخته شده‌اند و الزاماً معامله‌ی متمرکز بازار نیستند. "
            "کندل‌های MID میانگین Bid/Ask و صراحتاً Estimated هستند. حجم معامله از تعداد Tick استنتاج نشده است."
        ),
    )


@router.get("/market/bars/range", response_model=MarketBarsRangeResponse, tags=["market-data"])
def market_bars_range(
    db: Db,
    dataset_id: str = Query(min_length=36, max_length=36),
    from_utc: int = Query(ge=0),
    to_utc: int = Query(gt=0),
    limit: int = Query(default=5000, ge=1, le=10_000),
    count_back: int = Query(default=0, ge=0, le=10_000),
) -> MarketBarsRangeResponse:
    if from_utc >= to_utc:
        raise HTTPException(status_code=422, detail={"code": "INVALID_BAR_RANGE", "message": "بازه زمانی چارت معتبر نیست."})
    dataset = db.get(Dataset, dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Dataset پیدا نشد."})
    lower = datetime.fromtimestamp(from_utc, UTC)
    upper = datetime.fromtimestamp(to_utc, UTC)
    rows = db.scalars(
        select(MarketBar).where(
            MarketBar.dataset_id == dataset.id,
            MarketBar.timestamp_utc >= lower,
            MarketBar.timestamp_utc < upper,
        ).order_by(MarketBar.timestamp_utc.asc()).limit(limit)
    ).all()
    # Advanced Charts may request more bars than fit inside its visible time range.
    # Backfill older bars to satisfy countBack instead of returning a sparse chart.
    missing_count = max(0, count_back - len(rows))
    if missing_count:
        before_cursor = rows[0].timestamp_utc if rows else upper
        older_rows = db.scalars(
            select(MarketBar).where(
                MarketBar.dataset_id == dataset.id,
                MarketBar.timestamp_utc < before_cursor,
            ).order_by(MarketBar.timestamp_utc.desc()).limit(min(missing_count, limit))
        ).all()
        rows = list(reversed(older_rows)) + rows
    volume_source = _dataset_volume_source(db, dataset.id)

    return MarketBarsRangeResponse(
        dataset_id=dataset.id,
        symbol=dataset.symbol,
        timeframe=dataset.timeframe,
        volume_source=volume_source,
        bars=[
            BarResponse(
                timestamp_utc=_to_utc(row.timestamp_utc),
                open=row.open, high=row.high, low=row.low, close=row.close,
                tick_volume=row.tick_volume, real_volume=row.real_volume,
                spread=row.spread, is_closed=row.is_closed,
            )
            for row in rows
        ],
    )


@router.get("/market/bars", response_model=MarketBarsResponse, tags=["market-data"])
def market_bars(
    dataset_id: str,
    db: Db,
    limit: int = Query(default=3000, ge=1, le=10000),
    before: datetime | None = Query(default=None, description="Return bars strictly older than this UTC timestamp."),
) -> MarketBarsResponse:
    dataset = db.get(Dataset, dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Dataset پیدا نشد."})
    if before is not None and before.tzinfo is None:
        raise HTTPException(
            status_code=422,
            detail={"code": "INVALID_CURSOR_TIMESTAMP", "message": "Cursor باید Timestamp دارای timezone باشد."},
        )

    # Dataset snapshots are immutable; use the stored manifest count instead of counting all bars on every page.
    total = dataset.bar_count
    statement = select(MarketBar).where(MarketBar.dataset_id == dataset_id)
    if before is not None:
        statement = statement.where(MarketBar.timestamp_utc < _to_utc(before))
    descending_rows = list(
        db.scalars(
            statement.order_by(MarketBar.timestamp_utc.desc()).limit(limit + 1)
        ).all()
    )
    has_more = len(descending_rows) > limit
    rows = list(reversed(descending_rows[:limit]))
    next_before_utc = _to_utc(rows[0].timestamp_utc) if has_more and rows else None

    return MarketBarsResponse(
        dataset_id=dataset.id,
        symbol=dataset.symbol,
        timeframe=dataset.timeframe,
        volume_source=_dataset_volume_source(db, dataset.id),
        total_bars=total,
        returned_bars=len(rows),
        has_more=has_more,
        next_before_utc=next_before_utc,
        bars=[
            BarResponse(
                timestamp_utc=_to_utc(row.timestamp_utc),
                open=row.open,
                high=row.high,
                low=row.low,
                close=row.close,
                tick_volume=row.tick_volume,
                real_volume=row.real_volume,
                spread=row.spread,
                is_closed=row.is_closed,
            )
            for row in rows
        ],
    )


@router.get("/market/indicators", response_model=MarketIndicatorsResponse, tags=["market-data"])
def market_indicators(
    dataset_id: str,
    db: Db,
    indicators: str = Query(default="EMA_9,EMA_21,VWAP", max_length=300),
    limit: int = Query(default=3000, ge=1, le=10000),
    timezone: str = Query(default="UTC", max_length=64),
    vwap_session_start: str = Query(default="00:00", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$"),
    vwap_reset: Literal["SESSION", "UTC_DAY"] = "SESSION",
) -> MarketIndicatorsResponse:
    dataset = db.get(Dataset, dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail={"code": "DATASET_NOT_FOUND", "message": "Dataset پیدا نشد."})
    requested = list(dict.fromkeys(part.strip().upper() for part in indicators.split(",") if part.strip()))
    if not requested or len(requested) > 10:
        raise HTTPException(status_code=422, detail={"code": "INVALID_INDICATOR_SELECTION", "message": "بین ۱ تا ۱۰ اندیکاتور انتخاب کنید."})
    try:
        rows = db.scalars(
            select(MarketBar)
            .where(MarketBar.dataset_id == dataset.id, MarketBar.is_closed.is_(True))
            .order_by(MarketBar.timestamp_utc.desc())
            .limit(limit)
        ).all()
        ordered_rows = list(reversed(rows))
        bars = [
            ParsedBar(
                timestamp_utc=_to_utc(row.timestamp_utc),
                open=Decimal(row.open), high=Decimal(row.high), low=Decimal(row.low), close=Decimal(row.close),
                tick_volume=Decimal(row.tick_volume) if row.tick_volume is not None else None,
                real_volume=Decimal(row.real_volume) if row.real_volume is not None else None,
                spread=Decimal(row.spread) if row.spread is not None else None,
                is_closed=row.is_closed,
            ) for row in ordered_rows
        ]
        computed = compute_requested_indicators(bars, requested, timezone, vwap_session_start, vwap_reset)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail={"code": "INDICATOR_CONFIGURATION_INVALID", "message": str(exc)}) from exc
    volume_source = vwap_volume_source(bars)
    volume_available = volume_source is not None
    series = []
    for name, values in computed.items():
        series.append(IndicatorSeriesResponse(
            name=name, label=indicator_label(name), kind=indicator_kind(name),
            values=[IndicatorPointResponse(timestamp_utc=bar.timestamp_utc, value=value) for bar, value in zip(bars, values, strict=True)],
        ))
    notes = ["اندیکاتورها با داده کندل بسته‌شده همین Dataset محاسبه شده‌اند؛ قیمت یا Volume جدیدی از TradingView دریافت نشده است."]
    if not volume_available:
        notes.append("هیچ ستون حجم مثبت و کاملی برای تمام کندل‌های بازه انتخابی وجود ندارد؛ VWAP برای جلوگیری از اختلاط real_volume و tick_volume به‌صورت خالی باقی می‌ماند و استراتژی وابسته به VWAP مجاز نیست.")
    elif volume_source == "tick_volume":
        notes.append("VWAP از tick_volume محاسبه شده است؛ این مقدار تقریب فعالیت تیک‌های بروکر است و معادل حجم واقعی بازار متمرکز نیست.")
    else:
        notes.append("VWAP از real_volume محاسبه شده است.")
    notes.append(f"VWAP reset={vwap_reset}; timezone={timezone}; session_start={vwap_session_start}.")
    if len(ordered_rows) < dataset.bar_count:
        notes.append(f"برای محدودیت پاسخ، فقط {len(ordered_rows):,} کندل بسته‌شده اخیر از Dataset محاسبه شده است.")
    return MarketIndicatorsResponse(
        dataset_id=dataset.id, symbol=dataset.symbol, timeframe=dataset.timeframe,
        returned_bars=len(ordered_rows), volume_available=volume_available, volume_source=volume_source, series=series, notes=notes,
    )
