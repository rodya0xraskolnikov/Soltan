"""HTTP routes for strategy definitions, versions and validation."""
from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select

from ..api_support import (
    Db,
    _ensure_strategy_definition_access,
    _saved_strategy_definition_response,
    _saved_strategy_version_response,
)
from ..audit import record_audit_event
from ..auth import get_current_user, require_roles
from ..domain.strategy import StrategySpec, canonical_strategy_hash
from ..models import StrategyDefinition, StrategyVersion, User
from ..schemas import (
    SavedStrategyDefinitionResponse,
    SavedStrategyListResponse,
    SavedStrategyVersionListResponse,
    SavedStrategyVersionResponse,
    StrategyValidationResponse,
)

router = APIRouter()


@router.get("/strategies", response_model=SavedStrategyListResponse, tags=["strategies"])
def list_saved_strategies(
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
    limit: int = Query(default=50, ge=1, le=100),
) -> SavedStrategyListResponse:
    definition_query = select(StrategyDefinition)
    count_query = select(func.count()).select_from(StrategyDefinition)
    if actor.role != "owner":
        definition_query = definition_query.where(StrategyDefinition.created_by_user_id == actor.id)
        count_query = count_query.where(StrategyDefinition.created_by_user_id == actor.id)
    definitions = db.scalars(definition_query.order_by(StrategyDefinition.updated_at.desc()).limit(limit)).all()
    total = int(db.scalar(count_query) or 0)
    if not definitions:
        return SavedStrategyListResponse(items=[], total=total)

    definition_ids = [item.id for item in definitions]
    latest_subquery = (
        select(
            StrategyVersion.strategy_id.label("strategy_id"),
            func.max(StrategyVersion.version_number).label("latest_version"),
        )
        .where(StrategyVersion.strategy_id.in_(definition_ids))
        .group_by(StrategyVersion.strategy_id)
        .subquery()
    )
    latest_versions = db.scalars(
        select(StrategyVersion).join(
            latest_subquery,
            (StrategyVersion.strategy_id == latest_subquery.c.strategy_id)
            & (StrategyVersion.version_number == latest_subquery.c.latest_version),
        )
    ).all()
    version_by_strategy = {version.strategy_id: version for version in latest_versions}
    items = [
        _saved_strategy_definition_response(definition, version_by_strategy[definition.id])
        for definition in definitions if definition.id in version_by_strategy
    ]
    return SavedStrategyListResponse(items=items, total=total)


@router.post("/strategies", response_model=SavedStrategyDefinitionResponse, status_code=status.HTTP_201_CREATED, tags=["strategies"], dependencies=[Depends(require_roles("owner", "analyst"))])
def save_strategy_definition(
    spec: StrategySpec,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> SavedStrategyDefinitionResponse:
    now = datetime.now(UTC)
    definition = StrategyDefinition(
        id=str(uuid4()),
        created_by_user_id=actor.id,
        name=spec.name,
        created_at=now,
        updated_at=now,
    )
    version = StrategyVersion(
        id=str(uuid4()),
        strategy_id=definition.id,
        version_number=1,
        strategy_hash=canonical_strategy_hash(spec),
        strategy_spec=spec.model_dump(mode="json"),
        created_by_user_id=actor.id,
        created_at=now,
    )
    db.add_all([definition, version])
    record_audit_event(
        db, event_type="strategy.saved", outcome="success", actor=actor, request=request,
        resource_type="strategy_definition", resource_id=definition.id,
        details={"strategy_id": definition.id, "strategy_hash": version.strategy_hash, "version_number": 1},
    )
    db.commit()
    db.refresh(definition)
    db.refresh(version)
    return _saved_strategy_definition_response(definition, version)


@router.get("/strategies/{strategy_id}/versions", response_model=SavedStrategyVersionListResponse, tags=["strategies"])
def list_saved_strategy_versions(
    strategy_id: str,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
    limit: int = Query(default=50, ge=1, le=100),
) -> SavedStrategyVersionListResponse:
    definition = db.get(StrategyDefinition, strategy_id)
    if definition is None:
        raise HTTPException(status_code=404, detail={"code": "STRATEGY_NOT_FOUND", "message": "استراتژی ذخیره‌شده پیدا نشد."})
    _ensure_strategy_definition_access(definition, actor)
    versions_query = select(StrategyVersion).where(StrategyVersion.strategy_id == strategy_id).order_by(StrategyVersion.version_number.desc()).limit(limit)
    versions = db.scalars(versions_query).all()
    total = int(db.scalar(select(func.count()).select_from(StrategyVersion).where(StrategyVersion.strategy_id == strategy_id)) or 0)
    return SavedStrategyVersionListResponse(
        strategy_id=strategy_id,
        items=[_saved_strategy_version_response(version) for version in versions],
        total=total,
    )


@router.post("/strategies/{strategy_id}/versions", response_model=SavedStrategyVersionResponse, status_code=status.HTTP_201_CREATED, tags=["strategies"], dependencies=[Depends(require_roles("owner", "analyst"))])
def create_saved_strategy_version(
    strategy_id: str,
    spec: StrategySpec,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> SavedStrategyVersionResponse:
    definition = db.scalar(select(StrategyDefinition).where(StrategyDefinition.id == strategy_id).with_for_update())
    if definition is None:
        raise HTTPException(status_code=404, detail={"code": "STRATEGY_NOT_FOUND", "message": "استراتژی ذخیره‌شده پیدا نشد."})
    _ensure_strategy_definition_access(definition, actor)
    latest_version = int(db.scalar(
        select(func.max(StrategyVersion.version_number)).where(StrategyVersion.strategy_id == strategy_id)
    ) or 0)
    now = datetime.now(UTC)
    version = StrategyVersion(
        id=str(uuid4()), strategy_id=strategy_id, version_number=latest_version + 1,
        strategy_hash=canonical_strategy_hash(spec), strategy_spec=spec.model_dump(mode="json"),
        created_by_user_id=actor.id, created_at=now,
    )
    definition.name = spec.name
    definition.updated_at = now
    db.add(version)
    record_audit_event(
        db, event_type="strategy.version_created", outcome="success", actor=actor, request=request,
        resource_type="strategy_definition", resource_id=strategy_id,
        details={"strategy_id": strategy_id, "strategy_hash": version.strategy_hash, "version_number": version.version_number},
    )
    db.commit()
    db.refresh(version)
    return _saved_strategy_version_response(version)


@router.post("/strategies/validate", response_model=StrategyValidationResponse, tags=["strategies"], dependencies=[Depends(require_roles("owner", "analyst"))])
def validate_strategy(
    spec: StrategySpec,
    request: Request,
    actor: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> StrategyValidationResponse:
    strategy_hash = canonical_strategy_hash(spec)
    record_audit_event(
        db,
        event_type="strategy.validated",
        outcome="success",
        actor=actor,
        request=request,
        resource_type="strategy_spec",
        resource_id=strategy_hash,
        details={"strategy_hash": strategy_hash, "reason_code": "schema_valid"},
    )
    db.commit()
    return StrategyValidationResponse(
        valid=True,
        schema_version=spec.schema_version,
        strategy_hash=strategy_hash,
        strategy=spec,
        implemented_capabilities=[
            "EMA_CROSSOVER", "PRICE_ACTION", "TREND_PULLBACK", "VWAP_MEAN_REVERSION", "ORB_BREAKOUT",
            "MOMENTUM", "LIQUIDITY_SWEEP", "ICT_FVG_MSS", "ICT_EQUAL_HIGHS_LOWS", "ICT_ORDER_BLOCK",
            "ICT_PREMIUM_DISCOUNT", "PREVIOUS_PERIOD_BREAKOUT", "STRATEGY_MIX",
            "EMA_TREND_FILTER", "RSI_RANGE_FILTER", "VWAP_SIDE_FILTER", "SESSION_FILTER", "KILL_ZONE_FILTER", "ATR_FILTERS", "NORMALIZED_EMA_ATR_REGIME_FILTER",
            "FILTER_COMBINATION_ALL_ANY_N_OF_M", "CONFIGURABLE_VWAP_RESET", "PERSISTED_STRATEGY_VERSIONING",
            "NEXT_BAR_OPEN_EXECUTION", "ATR_STOP_LOSS", "ATR_TAKE_PROFIT", "CONSERVATIVE_SAME_BAR_SL_TP",
        ],
        unsupported_capabilities=["VOLUME_PROFILE", "MARKET_PROFILE", "DELTA_FOOTPRINT", "MARKET_DEPTH_HEATMAP", "OPTIONS_GEX", "PINE_SCRIPT_RUNTIME"],
        notes=[
            "اعتبارسنجی موفق فقط ساختار DSL و محدوده اجرای پیاده‌سازی‌شده را تأیید می‌کند، نه سودآوری.",
            "VWAP به real_volume یا tick_volume معتبر نیاز دارد؛ برای CFDها tick_volume جانشین تقریبی است و حجم واقعی بازار نیست.",
            "ICT_FVG_MSS فقط تعریف محدود و آزمون‌پذیر FVG/MSS این نسخه است؛ تمام مفاهیم ICT را پوشش نمی‌دهد.",
            "کد Pine Script یا اسکریپت ناشناس اجرا نمی‌شود؛ اندیکاتورهای داخلی نمودار از API مشخص محاسبه می‌شوند.",
            "این endpoint سودآوری یا مناسب بودن استراتژی را تأیید نمی‌کند.",
        ],
    )
