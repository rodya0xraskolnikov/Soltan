from __future__ import annotations

import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.audit import record_audit_event
from app.db import make_engine
from app.main import create_app
from app.models import AuditEvent, Base, MarketTick
from auth_helpers import TEST_ORIGIN, TEST_PASSWORD, authenticate_client, provision_user

PROJECT_ROOT = Path(__file__).resolve().parents[3]


def test_login_logout_and_failed_login_are_audited_without_secret_material(tmp_path: Path) -> None:
    app = create_app(
        database_url=f"sqlite:///{tmp_path / 'audit-auth.db'}",
        create_schema=True,
        enable_demo_fixture=False,
    )
    secret_password_attempt = "definitely-not-the-correct-secret-123"
    with TestClient(app) as client:
        user = provision_user(app, username="audit_test_owner")
        failed = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN},
            json={"username": user.username, "password": secret_password_attempt},
        )
        assert failed.status_code == 401

        login = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN, "X-Request-ID": "audit-login-001"},
            json={"username": user.username, "password": TEST_PASSWORD},
        )
        assert login.status_code == 200, login.text
        client.headers.update(
            {"Origin": TEST_ORIGIN, "X-CSRF-Token": client.cookies.get("xq_csrf", "")}
        )
        assert client.post("/api/v1/auth/logout").status_code == 204

    with Session(app.state.engine) as session:
        events = session.scalars(select(AuditEvent).order_by(AuditEvent.created_at.asc())).all()
        event_types = [event.event_type for event in events]
        assert "auth.login_failed" in event_types
        assert "auth.login_succeeded" in event_types
        assert "auth.logout" in event_types

        login_success = next(event for event in events if event.event_type == "auth.login_succeeded")
        assert login_success.actor_user_id == user.id
        assert login_success.request_id == "audit-login-001"
        assert login_success.resource_type == "session"

        serialized_events = json.dumps(
            [
                {
                    "event_type": event.event_type,
                    "details": event.details,
                    "actor_username": event.actor_username,
                    "resource_id": event.resource_id,
                }
                for event in events
            ]
        )
        assert secret_password_attempt not in serialized_events
        assert client.cookies.get("xq_session") is None


def test_audit_details_are_allowlisted_and_event_names_are_validated(tmp_path: Path) -> None:
    engine = make_engine(f"sqlite:///{tmp_path / 'audit-sanitize.db'}")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as session:
            event = record_audit_event(
                session,
                event_type="auth.login_failed",
                outcome="failure",
                actor_username="operator-cli",
                details={
                    "reason_code": "invalid_credentials",
                    "status_code": 401,
                    "password": "must-not-be-recorded",
                    "session_token": "must-not-be-recorded",
                },
            )
            session.commit()
            stored = session.get(AuditEvent, event.id)
            assert stored is not None
            assert stored.details == {"reason_code": "invalid_credentials", "status_code": 401}
            with pytest.raises(ValueError, match="Unsupported audit event type"):
                record_audit_event(session, event_type="typo.event", outcome="success")
    finally:
        engine.dispose()


def test_audit_table_is_append_only_after_alembic_migration(tmp_path: Path) -> None:
    database_file = tmp_path / "audit-migration.db"
    env = {
        **os.environ,
        "APP_ENV": "test",
        "AUTO_CREATE_SCHEMA": "false",
        "DATABASE_URL": f"sqlite:///{database_file.as_posix()}",
        "PYTHONPATH": str(PROJECT_ROOT / "services" / "api"),
    }
    migrated = subprocess.run(
        [sys.executable, "-m", "alembic", "-c", "services/api/alembic.ini", "upgrade", "head"],
        cwd=PROJECT_ROOT,
        env=env,
        check=False,
        capture_output=True,
        text=True,
    )
    assert migrated.returncode == 0, f"Migration failed:\n{migrated.stdout}\n{migrated.stderr}"

    migrated_app = create_app(
        database_url=f"sqlite:///{database_file.as_posix()}",
        create_schema=False,
        enable_demo_fixture=False,
    )
    with TestClient(migrated_app) as client:
        ready = client.get("/api/v1/ready")
        assert ready.status_code == 200, ready.text

    engine = make_engine(f"sqlite:///{database_file.as_posix()}")
    event_id = str(uuid4())
    try:
        with Session(engine) as session:
            session.add(
                AuditEvent(
                    id=event_id,
                    created_at=datetime.now(UTC),
                    event_type="auth.login_succeeded",
                    outcome="success",
                    actor_username="migration-test",
                    details={},
                )
            )
            session.commit()

            with pytest.raises(IntegrityError, match="audit_events is append-only"):
                session.execute(
                    update(AuditEvent).where(AuditEvent.id == event_id).values(outcome="failure")
                )
                session.commit()
            session.rollback()

            with pytest.raises(IntegrityError, match="audit_events is append-only"):
                session.execute(delete(AuditEvent).where(AuditEvent.id == event_id))
                session.commit()
            session.rollback()

            unchanged = session.get(AuditEvent, event_id)
            assert unchanged is not None
            assert unchanged.outcome == "success"
    finally:
        engine.dispose()


def test_market_tick_table_is_append_only_after_alembic_migration(tmp_path: Path) -> None:
    database_file = tmp_path / "market-tick-migration.db"
    env = {
        **os.environ,
        "APP_ENV": "test",
        "AUTO_CREATE_SCHEMA": "false",
        "DATABASE_URL": f"sqlite:///{database_file.as_posix()}",
        "PYTHONPATH": str(PROJECT_ROOT / "services" / "api"),
    }
    migrated = subprocess.run(
        [sys.executable, "-m", "alembic", "-c", "services/api/alembic.ini", "upgrade", "head"],
        cwd=PROJECT_ROOT,
        env=env,
        check=False,
        capture_output=True,
        text=True,
    )
    assert migrated.returncode == 0, f"Migration failed:\n{migrated.stdout}\n{migrated.stderr}"

    engine = make_engine(f"sqlite:///{database_file.as_posix()}")
    tick_id: int | None = None
    try:
        with Session(engine) as session:
            invalid_tick = MarketTick(
                provider_id="mt5_terminal",
                symbol="XAUUSD",
                broker_symbol="XAUUSDm",
                event_hash="b" * 64,
                timestamp_utc=datetime(2025, 1, 1, tzinfo=UTC),
                received_at=datetime.now(UTC),
                bid=Decimal("2348.70"),
                ask=Decimal("2348.60"),
                last=None,
                volume=None,
                volume_real=None,
                flags=2,
                data_classification="BROKER_REPORTED",
                quality_flags=["TEST_INVALID_CROSSED_QUOTE"],
            )
            session.add(invalid_tick)
            with pytest.raises(IntegrityError, match="ck_market_ticks_quote_not_crossed"):
                session.commit()
            session.rollback()

            invalid_hash_tick = MarketTick(
                provider_id="mt5_terminal",
                symbol="XAUUSD",
                broker_symbol="XAUUSDm",
                event_hash="not-a-sha256",
                timestamp_utc=datetime(2025, 1, 1, tzinfo=UTC),
                received_at=datetime.now(UTC),
                bid=Decimal("2348.60"),
                ask=Decimal("2348.62"),
                last=None,
                volume=None,
                volume_real=None,
                flags=2,
                data_classification="BROKER_REPORTED",
                quality_flags=[],
            )
            session.add(invalid_hash_tick)
            with pytest.raises(IntegrityError, match="ck_market_ticks_event_hash_sha256"):
                session.commit()
            session.rollback()

            tick = MarketTick(
                provider_id="mt5_terminal",
                symbol="XAUUSD",
                broker_symbol="XAUUSDm",
                event_hash="a" * 64,
                timestamp_utc=datetime(2025, 1, 1, tzinfo=UTC),
                received_at=datetime.now(UTC),
                bid=Decimal("2348.60"),
                ask=Decimal("2348.62"),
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

            with pytest.raises(IntegrityError, match="market_ticks is append-only"):
                session.execute(
                    update(MarketTick).where(MarketTick.id == tick_id).values(last=Decimal("2348.61"))
                )
                session.commit()
            session.rollback()

            with pytest.raises(IntegrityError, match="market_ticks is append-only"):
                session.execute(delete(MarketTick).where(MarketTick.id == tick_id))
                session.commit()
            session.rollback()

            unchanged = session.get(MarketTick, tick_id)
            assert unchanged is not None
            assert unchanged.last is None
    finally:
        engine.dispose()
