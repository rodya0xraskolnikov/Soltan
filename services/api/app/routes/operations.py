"""HTTP routes for health, readiness and runtime capability reporting."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from ..api_support import Db, _latest_mt5_snapshot
from ..config import get_settings
from ..schemas import SystemStatusResponse

router = APIRouter()
public_router = APIRouter(prefix="/api/v1", tags=["operations-public"])


@public_router.get("/health", tags=["operations"])
def health() -> dict[str, str]:
    return {"status": "ok", "service": "api", "mode": "local-research"}


@public_router.get("/ready", tags=["operations"])
def ready(request: Request, db: Db) -> dict[str, str]:
    db.execute(text("SELECT 1"))
    if not request.app.state.schema_created_by_metadata:
        try:
            revisions = list(db.scalars(text("SELECT version_num FROM alembic_version")).all())
        except SQLAlchemyError:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "DATABASE_SCHEMA_NOT_READY",
                    "message": "ساختار پایگاه داده آماده نیست؛ Migrationهای Alembic را اجرا کنید.",
                },
            ) from None
        if revisions != [request.app.state.expected_migration_head]:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail={
                    "code": "DATABASE_SCHEMA_NOT_READY",
                    "message": "نسخه Schema با این نسخه برنامه سازگار نیست؛ وضعیت Migrationها را بررسی کنید.",
                },
            )
    return {"status": "ready", "database": "connected"}


@router.get("/status", response_model=SystemStatusResponse, tags=["operations"])
def system_status(request: Request, db: Db) -> SystemStatusResponse:
    db.execute(text("SELECT 1"))
    settings = get_settings()
    return SystemStatusResponse(
        app_env=settings.app_env,
        product_mode="RESEARCH_BACKTEST_PAPER_ONLY",
        database="CONNECTED",
        csv_import="AVAILABLE",
        mt5_agent=(
            "SNAPSHOT_AVAILABLE_NOT_LIVE_CONNECTION"
            if _latest_mt5_snapshot(db) is not None
            else "NOT_CONFIGURED"
        ),
        ai_provider="NOT_CONFIGURED",
        live_execution="DISABLED_BY_SCOPE",
        synthetic_demo_fixture="ENABLED" if request.app.state.enable_demo_fixture else "DISABLED",
        supported_strategy_modules=[
            "EMA_CROSSOVER", "PRICE_ACTION", "TREND_PULLBACK", "VWAP_MEAN_REVERSION", "ORB_BREAKOUT",
            "MOMENTUM", "LIQUIDITY_SWEEP", "ICT_FVG_MSS", "ICT_EQUAL_HIGHS_LOWS", "ICT_ORDER_BLOCK",
            "ICT_PREMIUM_DISCOUNT", "PREVIOUS_PERIOD_BREAKOUT", "STRATEGY_MIX",
        ],
        data_conditional_modules={
            "VOLUME_PROFILE": "DISABLED_DATA_UNAVAILABLE",
            "MARKET_PROFILE": "DISABLED_DATA_UNAVAILABLE",
            "DELTA_FOOTPRINT": "DISABLED_DATA_UNAVAILABLE",
            "MARKET_DEPTH_HEATMAP": "DISABLED_DATA_UNAVAILABLE",
            "OPTIONS_GEX": "DISABLED_DATA_UNAVAILABLE",
            "PINE_SCRIPT_RUNTIME": "UNSUPPORTED_BY_LIGHTWEIGHT_CHARTS_RUNTIME",
            "TRADINGVIEW_ADVANCED_CHART": "DISABLED_LICENSED_LIBRARY_REQUIRED",
            "FOREX_FACTORY_EVENT_INGESTION": "DISABLED_LICENSE_REQUIRED",
        },
    )
