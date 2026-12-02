"""Operator CLI for initial local account provisioning and password rotation."""

from __future__ import annotations

import argparse
import getpass
import json
import re
import sys
from datetime import UTC, datetime
from uuid import uuid4

from pydantic import ValidationError
from sqlalchemy import desc, select, update
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from .auth import PASSWORD_MIN_LENGTH, hash_password
from .audit import record_audit_event
from .config import get_settings
from .db import make_engine
from .models import AuditEvent, AuthSession, User

USERNAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9_.-]{2,63}$")
ROLES = ("owner", "analyst", "viewer")


def _validate_password(password: str) -> str:
    if len(password) < PASSWORD_MIN_LENGTH or len(password) > 256:
        raise ValueError(f"Password must be {PASSWORD_MIN_LENGTH}-256 characters long.")
    if password.strip() != password:
        raise ValueError("Leading or trailing whitespace is not allowed in passwords.")
    return password


def _password_from_prompt() -> str:
    password = getpass.getpass("New password (hidden): ")
    confirmation = getpass.getpass("Confirm password (hidden): ")
    if password != confirmation:
        raise ValueError("Passwords do not match.")
    return _validate_password(password)


def create_user(session: Session, username: str, role: str, password: str) -> User:
    normalized = username.strip().lower()
    if not USERNAME_PATTERN.fullmatch(normalized):
        raise ValueError("Username must be 3-64 characters: lowercase letters, digits, dot, underscore or hyphen.")
    if role not in ROLES:
        raise ValueError(f"Unsupported role. Choose one of: {', '.join(ROLES)}.")
    _validate_password(password)
    if session.scalar(select(User.id).where(User.username == normalized)) is not None:
        raise ValueError(f"User '{normalized}' already exists.")

    now = datetime.now(UTC)
    user = User(
        id=str(uuid4()),
        username=normalized,
        password_hash=hash_password(password),
        role=role,
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    session.add(user)
    record_audit_event(
        session,
        event_type="identity.user_created",
        outcome="success",
        actor_username="operator-cli",
        resource_type="user",
        resource_id=user.id,
        details={"target_role": role},
    )
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise ValueError("Unable to create user; the username may already exist.") from exc
    session.refresh(user)
    return user


def set_password(session: Session, username: str, password: str) -> None:
    normalized = username.strip().lower()
    _validate_password(password)
    user = session.scalar(select(User).where(User.username == normalized))
    if user is None:
        raise ValueError(f"User '{normalized}' does not exist.")

    now = datetime.now(UTC)
    user.password_hash = hash_password(password)
    user.updated_at = now
    session.execute(
        update(AuthSession)
        .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    record_audit_event(
        session,
        event_type="identity.password_rotated",
        outcome="success",
        actor_username="operator-cli",
        resource_type="user",
        resource_id=user.id,
    )
    session.commit()


def audit_tail(session: Session, limit: int) -> list[dict[str, object]]:
    if not 1 <= limit <= 500:
        raise ValueError("Audit limit must be between 1 and 500.")
    events = session.scalars(
        select(AuditEvent).order_by(desc(AuditEvent.created_at), desc(AuditEvent.id)).limit(limit)
    ).all()
    return [
        {
            "id": event.id,
            "created_at": event.created_at.isoformat(),
            "event_type": event.event_type,
            "outcome": event.outcome,
            "actor_user_id": event.actor_user_id,
            "actor_username": event.actor_username,
            "actor_role": event.actor_role,
            "request_id": event.request_id,
            "resource_type": event.resource_type,
            "resource_id": event.resource_id,
            "details": event.details,
        }
        for event in events
    ]


def main() -> int:
    parser = argparse.ArgumentParser(description="Local account administration for XAUUSD Quant Intelligence")
    subparsers = parser.add_subparsers(dest="command", required=True)

    create_parser = subparsers.add_parser("create-user", help="Create an account")
    create_parser.add_argument("--username", required=True)
    create_parser.add_argument("--role", choices=ROLES, default="owner")

    password_parser = subparsers.add_parser("set-password", help="Change a user's password and revoke active sessions")
    password_parser.add_argument("--username", required=True)

    audit_parser = subparsers.add_parser("audit-tail", help="Read recent sanitized audit events")
    audit_parser.add_argument("--limit", type=int, default=50)

    args = parser.parse_args()
    try:
        password = _password_from_prompt() if args.command in {"create-user", "set-password"} else None
        settings = get_settings()
        engine = make_engine(settings.database_url)
        try:
            with Session(engine) as session:
                if args.command == "create-user":
                    assert password is not None
                    user = create_user(session, args.username, args.role, password)
                    print(f"Created user '{user.username}' with role '{user.role}'.")
                elif args.command == "set-password":
                    assert password is not None
                    set_password(session, args.username, password)
                    print(f"Password changed and active sessions revoked for '{args.username.strip().lower()}'.")
                else:
                    print(json.dumps(audit_tail(session, args.limit), ensure_ascii=False, indent=2))
        finally:
            engine.dispose()
    except (ValueError, OSError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    except SQLAlchemyError:
        print(
            "ERROR: Database operation failed. Check DATABASE_URL and database logs; credentials are not displayed.",
            file=sys.stderr,
        )
        return 2
    except (ValidationError, RuntimeError) as exc:
        # get_settings sanitizes validation errors so no database URL or password is exposed.
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
