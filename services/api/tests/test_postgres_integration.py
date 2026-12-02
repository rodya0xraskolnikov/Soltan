"""PostgreSQL smoke tests used by CI after Alembic has migrated the test database."""
from __future__ import annotations

import os
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, text, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.db import make_engine
from app.main import create_app
from app.models import AuditEvent, Dataset, MarketTick, User
from auth_helpers import authenticate_client

POSTGRES_URL = os.getenv("TEST_POSTGRES_URL")
pytestmark = pytest.mark.skipif(
    not POSTGRES_URL,
    reason="TEST_POSTGRES_URL is only provided in the PostgreSQL integration job",
)


def test_postgres_migration_and_dataset_round_trip() -> None:
    assert POSTGRES_URL is not None
    app = create_app(
        database_url=POSTGRES_URL,
        create_schema=False,
        enable_demo_fixture=False,
    )
    dataset_id: str | None = None
    user_id: str | None = None
    try:
        with TestClient(app) as client:
            user = authenticate_client(app, client)
            user_id = user.id
            ready = client.get("/api/v1/ready")
            assert ready.status_code == 200, ready.text
            assert ready.json() == {"status": "ready", "database": "connected"}

            payload = (
                "timestamp_utc,open,high,low,close,is_closed\n"
                "2025-01-01T00:00:00Z,10,11,9,10,true\n"
                "2025-01-01T00:01:00Z,10,12,9.5,11,true\n"
            ).encode("utf-8")
            response = client.post(
                "/api/v1/datasets/import",
                files={"file": ("postgres-smoke.csv", payload, "text/csv")},
                data={
                    "name": "PostgreSQL migration smoke test",
                    "symbol": "XAUUSD",
                    "timeframe": "M1",
                    "source_timezone": "UTC",
                    "classification": "SYNTHETIC",
                    "source_label": "CI-only synthetic integration fixture",
                    "assume_all_closed": "false",
                },
            )
            assert response.status_code == 201, response.text
            dataset = response.json()
            dataset_id = dataset["id"]
            assert dataset["bar_count"] == 2
            assert len(dataset["canonical_sha256"]) == 64

            bars = client.get(f"/api/v1/market/bars?dataset_id={dataset_id}&limit=10")
            assert bars.status_code == 200, bars.text
            assert len(bars.json()["items"]) == 2
    finally:
        # Keep the ephemeral CI database clean even if an assertion fails.
        if dataset_id or user_id:
            session = app.state.session_factory()
            try:
                if dataset_id:
                    dataset = session.get(Dataset, dataset_id)
                    if dataset is not None:
                        session.delete(dataset)
                if user_id:
                    user = session.get(User, user_id)
                    if user is not None:
                        session.delete(user)
                session.commit()
            finally:
                session.close()
        app.state.engine.dispose()


def test_postgres_audit_events_reject_update_delete_and_truncate() -> None:
    assert POSTGRES_URL is not None
    engine = make_engine(POSTGRES_URL)
    event_id = str(uuid4())
    try:
        with Session(engine) as session:
            session.add(
                AuditEvent(
                    id=event_id,
                    created_at=datetime.now(UTC),
                    event_type="auth.login_succeeded",
                    outcome="success",
                    actor_username="postgres-trigger-test",
                    details={},
                )
            )
            session.commit()

            with pytest.raises(SQLAlchemyError, match="audit_events is append-only"):
                session.execute(
                    update(AuditEvent).where(AuditEvent.id == event_id).values(outcome="failure")
                )
                session.commit()
            session.rollback()

            with pytest.raises(SQLAlchemyError, match="audit_events is append-only"):
                session.execute(delete(AuditEvent).where(AuditEvent.id == event_id))
                session.commit()
            session.rollback()

            with pytest.raises(SQLAlchemyError, match="audit_events is append-only"):
                session.execute(text("TRUNCATE TABLE audit_events"))
                session.commit()
            session.rollback()

            stored = session.scalar(select(AuditEvent).where(AuditEvent.id == event_id))
            assert stored is not None
            assert stored.outcome == "success"
    finally:
        engine.dispose()


def test_postgres_market_ticks_are_append_only() -> None:
    assert POSTGRES_URL is not None
    engine = make_engine(POSTGRES_URL)
    tick_id: int | None = None
    try:
        with Session(engine) as session:
            tick = MarketTick(
                provider_id="mt5_terminal",
                symbol="XAUUSD",
                broker_symbol="XAUUSDm",
                event_hash=uuid4().hex + uuid4().hex,
                timestamp_utc=datetime.now(UTC),
                received_at=datetime.now(UTC),
                bid="2348.60",
                ask="2348.62",
                last=None,
                volume=None,
                volume_real=None,
                flags=2,
                data_classification="BROKER_REPORTED",
                quality_flags=["LAST_PRICE_UNAVAILABLE"],
            )
            session.add(tick)
            session.commit()
            tick_id = tick.id

            with pytest.raises(SQLAlchemyError, match="market_ticks is append-only"):
                session.execute(
                    update(MarketTick).where(MarketTick.id == tick_id).values(last="2348.61")
                )
                session.commit()
            session.rollback()

            with pytest.raises(SQLAlchemyError, match="market_ticks is append-only"):
                session.execute(delete(MarketTick).where(MarketTick.id == tick_id))
                session.commit()
            session.rollback()

            with pytest.raises(SQLAlchemyError, match="market_ticks is append-only"):
                session.execute(text("TRUNCATE TABLE market_ticks"))
                session.commit()
            session.rollback()

            stored = session.get(MarketTick, tick_id)
            assert stored is not None
            assert stored.last is None
    finally:
        engine.dispose()
