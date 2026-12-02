"""API router composition and backwards-compatible helper exports."""
from __future__ import annotations

from fastapi import APIRouter

from .api_support import (
    _latest_mt5_snapshot,
    _live_quote_response,
)
from .routes.backtests import router as backtests_router
from .routes.forward import router as forward_router
from .routes.market_data import router as market_data_router
from .routes.operations import public_router, router as operations_router
from .routes.strategies import router as strategies_router

router = APIRouter(prefix="/api/v1")
router.include_router(operations_router)
router.include_router(market_data_router)
router.include_router(strategies_router)
router.include_router(backtests_router)
router.include_router(forward_router)

__all__ = ["public_router", "router", "_latest_mt5_snapshot", "_live_quote_response"]
