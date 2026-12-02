"""Safe, append-only audit event creation for security and important domain actions."""

from __future__ import annotations

import math
import re
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Literal
from uuid import uuid4

from sqlalchemy.orm import Session

from .models import AuditEvent, User

if TYPE_CHECKING:
    from fastapi import Request

AuditOutcome = Literal["success", "failure", "denied"]

AUDIT_EVENT_TYPES = frozenset(
    {
        "auth.login_succeeded",
        "auth.login_failed",
        "auth.login_rate_limited",
        "auth.logout",
        "security.origin_rejected",
        "security.csrf_rejected",
        "security.authorization_denied",
        "identity.user_created",
        "identity.password_rotated",
        "dataset.imported",
        "dataset.demo_loaded",
        "strategy.validated",
        "strategy.saved",
        "strategy.version_created",
        "backtest.completed",
        "provider.mt5_snapshot_imported",
        "provider.mt5_snapshot_reused",
        "provider.mt5_ticks_ingested",
        "strategy.signals_calculated",
        "live_forward.started",
        "live_forward.advanced",
        "live_forward.reconciliation_required",
        "live_forward.stopped",
    }
)

# Intentionally narrow: never pass arbitrary request payloads, passwords, tokens, cookies,
# uploaded CSV rows, or raw provider responses into the audit log.
_ALLOWED_DETAIL_KEYS = frozenset(
    {
        "reason_code",
        "target_role",
        "classification",
        "symbol",
        "timeframe",
        "bar_count",
        "dataset_hash",
        "strategy_hash",
        "strategy_id",
        "version_number",
        "engine_version",
        "trade_count",
        "session_ttl_hours",
        "status_code",
        "terminal_version",
        "broker_symbol",
        "dataset_id",
        "processed_closed_bars",
        "newly_closed_trades",
        "order_execution",
        "mode",
        "last_processed_bar_utc",
        "marker_count",
        "provider_id",
        "received_ticks",
        "inserted_ticks",
        "duplicate_ticks",
        "out_of_order_ticks",
        "first_timestamp_utc",
        "last_timestamp_utc",
        "data_classification",
    }
)
_SAFE_TEXT = re.compile(r"[^\x20-\x7E]")


def _safe_snapshot(value: str | None, *, limit: int) -> str | None:
    if not value:
        return None
    return _SAFE_TEXT.sub("?", value)[:limit]


def _safe_details(details: dict[str, object] | None) -> dict[str, str | int | float | bool | None]:
    result: dict[str, str | int | float | bool | None] = {}
    for key, value in (details or {}).items():
        if key not in _ALLOWED_DETAIL_KEYS:
            continue
        if value is None or isinstance(value, (bool, int)):
            result[key] = value
        elif isinstance(value, float) and math.isfinite(value):
            result[key] = value
        elif isinstance(value, str):
            result[key] = _safe_snapshot(value, limit=200)
    return result


def record_audit_event(
    db: Session,
    *,
    event_type: str,
    outcome: AuditOutcome,
    actor: User | None = None,
    actor_username: str | None = None,
    request: Request | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    details: dict[str, object] | None = None,
) -> AuditEvent:
    """Stage a sanitized audit event in the caller's transaction.

    The caller owns commit/rollback so the event can be committed atomically with the
    operation it records. Unknown event types fail fast to avoid silent audit gaps caused
    by typos; unapproved detail keys are discarded defensively.
    """
    if event_type not in AUDIT_EVENT_TYPES:
        raise ValueError(f"Unsupported audit event type: {event_type}")
    if outcome not in {"success", "failure", "denied"}:
        raise ValueError("Unsupported audit outcome")

    request_id = getattr(getattr(request, "state", None), "request_id", None) if request else None
    event = AuditEvent(
        id=str(uuid4()),
        created_at=datetime.now(UTC),
        event_type=event_type,
        outcome=outcome,
        actor_user_id=actor.id if actor else None,
        actor_username=_safe_snapshot(actor.username if actor else actor_username, limit=64),
        actor_role=_safe_snapshot(actor.role, limit=16) if actor else None,
        request_id=_safe_snapshot(request_id, limit=100),
        resource_type=_safe_snapshot(resource_type, limit=64),
        resource_id=_safe_snapshot(resource_id, limit=128),
        details=_safe_details(details),
    )
    db.add(event)
    return event
