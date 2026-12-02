from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import hash_password, verify_password
from app.cli import audit_tail, create_user, set_password
from app.models import AuditEvent, AuthSession, User


def test_operator_can_create_unique_users_and_duplicate_is_rejected(tmp_path) -> None:
    from app.db import make_engine
    from app.models import Base

    engine = make_engine(f"sqlite:///{tmp_path / 'cli-create.db'}")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as session:
            user = create_user(session, "Analysis.User", "analyst", "long-test-password-123")
            assert user.username == "analysis.user"
            assert user.role == "analyst"
            assert user.password_hash != "long-test-password-123"
            assert verify_password("long-test-password-123", user.password_hash)
            create_event = session.scalar(
                select(AuditEvent).where(
                    AuditEvent.event_type == "identity.user_created",
                    AuditEvent.resource_id == user.id,
                )
            )
            assert create_event is not None
            assert create_event.details["target_role"] == "analyst"
            with pytest.raises(ValueError, match="already exists"):
                create_user(session, "ANALYSIS.USER", "viewer", "another-test-password-123")
    finally:
        engine.dispose()


def test_password_rotation_revokes_existing_sessions(tmp_path) -> None:
    from app.db import make_engine
    from app.models import Base

    engine = make_engine(f"sqlite:///{tmp_path / 'cli-password.db'}")
    Base.metadata.create_all(engine)
    now = datetime.now(UTC)
    try:
        with Session(engine) as session:
            user = User(
                id=str(uuid4()),
                username="password_owner",
                password_hash=hash_password("original-password-123"),
                role="owner",
                is_active=True,
                created_at=now,
                updated_at=now,
            )
            session.add(user)
            session.flush()
            auth_session = AuthSession(
                id=str(uuid4()),
                user_id=user.id,
                token_hash="1" * 64,
                csrf_token_hash="2" * 64,
                created_at=now,
                expires_at=now + timedelta(hours=3),
                last_seen_at=now,
            )
            session.add(auth_session)
            session.commit()

            set_password(session, user.username, "replacement-password-456")
            session.refresh(user)
            session.refresh(auth_session)

            assert verify_password("replacement-password-456", user.password_hash)
            assert not verify_password("original-password-123", user.password_hash)
            assert auth_session.revoked_at is not None
            assert session.scalar(select(AuthSession.id).where(AuthSession.revoked_at.is_(None))) is None
            assert session.scalar(
                select(AuditEvent.id).where(
                    AuditEvent.event_type == "identity.password_rotated",
                    AuditEvent.resource_id == user.id,
                )
            ) is not None
    finally:
        engine.dispose()


def test_operator_password_policy_rejects_short_password(tmp_path) -> None:
    from app.db import make_engine
    from app.models import Base

    engine = make_engine(f"sqlite:///{tmp_path / 'cli-policy.db'}")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as session, pytest.raises(ValueError, match="12-256"):
            create_user(session, "test_owner", "owner", "short")
    finally:
        engine.dispose()


def test_audit_tail_returns_bounded_safe_event_summaries(tmp_path) -> None:
    from app.db import make_engine
    from app.models import Base

    engine = make_engine(f"sqlite:///{tmp_path / 'audit-tail.db'}")
    Base.metadata.create_all(engine)
    now = datetime.now(UTC)
    try:
        with Session(engine) as session:
            for index in range(3):
                session.add(
                    AuditEvent(
                        id=str(uuid4()),
                        created_at=now + timedelta(seconds=index),
                        event_type="auth.login_succeeded",
                        outcome="success",
                        actor_username="operator-cli",
                        details={"session_ttl_hours": 12},
                    )
                )
            session.commit()
            events = audit_tail(session, 2)
            assert len(events) == 2
            assert events[0]["created_at"] > events[1]["created_at"]
            assert events[0]["details"] == {"session_ttl_hours": 12}
            with pytest.raises(ValueError, match="between 1 and 500"):
                audit_tail(session, 0)
    finally:
        engine.dispose()


def test_operator_rejects_password_with_leading_or_trailing_whitespace(tmp_path) -> None:
    from app.db import make_engine
    from app.models import Base

    engine = make_engine(f"sqlite:///{tmp_path / 'cli-whitespace.db'}")
    Base.metadata.create_all(engine)
    try:
        with Session(engine) as session, pytest.raises(ValueError, match="whitespace"):
            create_user(session, "trimmed_owner", "owner", "  valid-password-123  ")
    finally:
        engine.dispose()
