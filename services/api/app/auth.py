"""Cookie-based authentication, server-side sessions, CSRF validation, and local RBAC."""

from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response, Security, status
from fastapi.security import APIKeyCookie
from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .audit import record_audit_event
from .config import Settings, get_settings
from .db import get_db
from .models import AuthLoginAttempt, AuthSession, User

SESSION_COOKIE = "xq_session"
CSRF_COOKIE = "xq_csrf"
USERNAME_PATTERN = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,63}$")
PASSWORD_HASH_SCHEME = "pbkdf2_sha256"
PASSWORD_HASH_ITERATIONS = 600_000
PASSWORD_MIN_LENGTH = 12
LOGIN_WINDOW = timedelta(minutes=15)
LOGIN_BLOCK_DURATION = timedelta(minutes=15)
MAX_LOGIN_FAILURES = 8
LOGIN_ATTEMPT_RETENTION = timedelta(days=2)
ROLE_VALUES = ("owner", "analyst", "viewer")
SESSION_COOKIE_SCHEME = APIKeyCookie(name=SESSION_COOKIE, scheme_name="SessionCookie", auto_error=False)

Db = Annotated[Session, Depends(get_db)]


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=3, max_length=64)
    password: SecretStr = Field(min_length=1, max_length=256)

    @field_validator("username")
    @classmethod
    def normalize_username(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not USERNAME_PATTERN.fullmatch(normalized):
            raise ValueError("نام کاربری باید ۳ تا ۶۴ نویسه و فقط شامل حروف لاتین، عدد، نقطه، خط تیره یا زیرخط باشد.")
        return normalized


class UserResponse(BaseModel):
    id: str
    username: str
    role: Literal["owner", "analyst", "viewer"]


class AuthResponse(BaseModel):
    authenticated: bool = True
    user: UserResponse
    expires_at: datetime


def _b64encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).decode("ascii").rstrip("=")


def _b64decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def hash_password(password: str) -> str:
    """Hash a password with salted PBKDF2-HMAC-SHA256 using a versioned format."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PASSWORD_HASH_ITERATIONS, dklen=32
    )
    return f"{PASSWORD_HASH_SCHEME}${PASSWORD_HASH_ITERATIONS}${_b64encode(salt)}${_b64encode(digest)}"


def verify_password(password: str, encoded_hash: str) -> bool:
    """Verify an encoded password hash without allowing unbounded iteration parameters."""
    try:
        scheme, iteration_text, encoded_salt, encoded_digest = encoded_hash.split("$", 3)
        iterations = int(iteration_text)
        if scheme != PASSWORD_HASH_SCHEME or not 100_000 <= iterations <= 1_000_000:
            return False
        salt = _b64decode(encoded_salt)
        expected_digest = _b64decode(encoded_digest)
        if len(salt) != 16 or len(expected_digest) != 32:
            return False
        actual_digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, iterations, dklen=32
        )
        return hmac.compare_digest(actual_digest, expected_digest)
    except (ValueError, TypeError, UnicodeError):
        return False


# Used for unknown usernames so the failure path still performs a password hash check.
_DUMMY_PASSWORD_HASH = hash_password("not-a-real-user-password")


def normalize_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


def _error(status_code: int, code: str, message: str, *, headers: dict[str, str] | None = None) -> HTTPException:
    return HTTPException(
        status_code=status_code,
        detail={"code": code, "message": message, "details": []},
        headers=headers,
    )


def _trusted_origin(request: Request, settings: Settings, *, required: bool) -> None:
    origin = request.headers.get("origin")
    if not origin and required:
        raise _error(status.HTTP_403_FORBIDDEN, "ORIGIN_REQUIRED", "درخواست مرورگر باید Origin معتبر داشته باشد.")
    if origin and origin not in settings.allowed_origins:
        raise _error(status.HTTP_403_FORBIDDEN, "UNTRUSTED_ORIGIN", "مبدأ درخواست مورد اعتماد نیست.")


def _session_cookie_value(session_id: str, secret: str) -> str:
    return f"{session_id}.{secret}"


def _parse_session_cookie(raw_value: str | None) -> tuple[str, str] | None:
    if not raw_value or "." not in raw_value or len(raw_value) > 200:
        return None
    session_id, secret = raw_value.split(".", 1)
    if not secret or len(secret) < 32:
        return None
    try:
        # Reject malformed IDs before querying the database.
        from uuid import UUID

        return str(UUID(session_id)), secret
    except (ValueError, AttributeError):
        return None


def _session_secret_hash(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def _csrf_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _client_attempt_key(request: Request) -> str:
    # Do not trust X-Forwarded-For; the deployment must explicitly configure trusted proxy handling.
    peer = request.client.host if request.client else "unknown-client"
    return hashlib.sha256(peer.encode("utf-8")).hexdigest()


def _get_or_reset_attempt(db: Session, key_hash: str, now: datetime) -> AuthLoginAttempt:
    statement = select(AuthLoginAttempt).where(AuthLoginAttempt.key_hash == key_hash).with_for_update()
    attempt = db.scalar(statement)
    if attempt is None:
        candidate = AuthLoginAttempt(
            key_hash=key_hash,
            window_started_at=now,
            failure_count=0,
            blocked_until=None,
            updated_at=now,
        )
        try:
            # Savepoint lets a concurrent insert win without poisoning the request transaction.
            with db.begin_nested():
                db.add(candidate)
                db.flush()
            return candidate
        except IntegrityError:
            attempt = db.scalar(statement)
            if attempt is None:
                raise

    blocked_until = normalize_utc(attempt.blocked_until) if attempt.blocked_until else None
    # An active cooldown takes precedence over the rolling failure window; do not let
    # a window boundary shorten a block imposed near the end of that window.
    if blocked_until is not None and blocked_until > now:
        return attempt
    if now - normalize_utc(attempt.window_started_at) >= LOGIN_WINDOW:
        attempt.window_started_at = now
        attempt.failure_count = 0
        attempt.blocked_until = None
    attempt.updated_at = now
    return attempt


def _ensure_login_allowed(db: Session, request: Request, now: datetime) -> AuthLoginAttempt:
    key_hash = _client_attempt_key(request)
    attempt = _get_or_reset_attempt(db, key_hash, now)
    blocked_until = normalize_utc(attempt.blocked_until) if attempt.blocked_until else None
    if blocked_until and blocked_until > now:
        retry_after = max(1, int((blocked_until - now).total_seconds()))
        db.commit()
        raise _error(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "LOGIN_RATE_LIMITED",
            "تعداد تلاش‌های ورود بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید.",
            headers={"Retry-After": str(retry_after)},
        )
    return attempt


def get_current_user(
    request: Request,
    db: Db,
    raw_session_cookie: Annotated[str | None, Security(SESSION_COOKIE_SCHEME)],
) -> User:
    parsed = _parse_session_cookie(raw_session_cookie)
    if parsed is None:
        raise _error(status.HTTP_401_UNAUTHORIZED, "AUTHENTICATION_REQUIRED", "برای ادامه وارد حساب شوید.")

    session_id, session_secret = parsed
    auth_session = db.get(AuthSession, session_id)
    if auth_session is None or auth_session.revoked_at is not None:
        raise _error(status.HTTP_401_UNAUTHORIZED, "SESSION_INVALID", "نشست معتبر نیست؛ دوباره وارد شوید.")
    if not hmac.compare_digest(auth_session.token_hash, _session_secret_hash(session_secret)):
        raise _error(status.HTTP_401_UNAUTHORIZED, "SESSION_INVALID", "نشست معتبر نیست؛ دوباره وارد شوید.")
    if normalize_utc(auth_session.expires_at) <= datetime.now(UTC):
        raise _error(status.HTTP_401_UNAUTHORIZED, "SESSION_EXPIRED", "نشست منقضی شده؛ دوباره وارد شوید.")

    user = db.get(User, auth_session.user_id)
    if user is None or not user.is_active:
        raise _error(status.HTTP_401_UNAUTHORIZED, "ACCOUNT_INACTIVE", "این حساب فعال نیست.")

    request.state.auth_session = auth_session
    request.state.auth_user = user
    # Touch the session at most once per five minutes to limit unnecessary database writes.
    last_seen = normalize_utc(auth_session.last_seen_at)
    if datetime.now(UTC) - last_seen >= timedelta(minutes=5):
        auth_session.last_seen_at = datetime.now(UTC)
        db.commit()
    return user


def require_authenticated_user(
    request: Request,
    user: Annotated[User, Depends(get_current_user)],
    db: Db,
) -> User:
    if request.method.upper() in {"POST", "PUT", "PATCH", "DELETE"}:
        settings = get_settings()
        try:
            _trusted_origin(request, settings, required=True)
        except HTTPException as exc:
            detail = exc.detail if isinstance(exc.detail, dict) else {}
            record_audit_event(
                db,
                event_type="security.origin_rejected",
                outcome="denied",
                actor=user,
                request=request,
                resource_type="api_endpoint",
                resource_id=request.url.path,
                details={"reason_code": str(detail.get("code", "untrusted_origin")), "status_code": exc.status_code},
            )
            db.commit()
            raise
        csrf_cookie = request.cookies.get(CSRF_COOKIE, "")
        csrf_header = request.headers.get("x-csrf-token", "")
        auth_session: AuthSession = request.state.auth_session
        if (
            not csrf_cookie
            or not csrf_header
            or not hmac.compare_digest(csrf_cookie.encode("utf-8"), csrf_header.encode("utf-8"))
        ):
            record_audit_event(
                db,
                event_type="security.csrf_rejected",
                outcome="denied",
                actor=user,
                request=request,
                resource_type="api_endpoint",
                resource_id=request.url.path,
                details={"reason_code": "cookie_header_mismatch", "status_code": 403},
            )
            db.commit()
            raise _error(status.HTTP_403_FORBIDDEN, "CSRF_VALIDATION_FAILED", "اعتبارسنجی CSRF ناموفق بود.")
        if not hmac.compare_digest(_csrf_hash(csrf_cookie), auth_session.csrf_token_hash):
            record_audit_event(
                db,
                event_type="security.csrf_rejected",
                outcome="denied",
                actor=user,
                request=request,
                resource_type="api_endpoint",
                resource_id=request.url.path,
                details={"reason_code": "session_token_mismatch", "status_code": 403},
            )
            db.commit()
            raise _error(status.HTTP_403_FORBIDDEN, "CSRF_VALIDATION_FAILED", "اعتبارسنجی CSRF ناموفق بود.")
    return user


def require_roles(*roles: str):
    allowed_roles = frozenset(roles)
    if not allowed_roles or not allowed_roles.issubset(ROLE_VALUES):
        raise ValueError("require_roles needs one or more supported roles")

    def dependency(
        request: Request,
        db: Db,
        user: Annotated[User, Depends(get_current_user)],
    ) -> User:
        if user.role not in allowed_roles:
            record_audit_event(
                db,
                event_type="security.authorization_denied",
                outcome="denied",
                actor=user,
                request=request,
                resource_type="api_endpoint",
                resource_id=request.url.path,
                details={"reason_code": "insufficient_role", "status_code": 403},
            )
            db.commit()
            raise _error(status.HTTP_403_FORBIDDEN, "INSUFFICIENT_ROLE", "نقش حساب برای این عملیات مجاز نیست.")
        return user

    return dependency


def _set_session_cookies(
    response: Response,
    *,
    session_value: str,
    csrf_value: str,
    settings: Settings,
    max_age_seconds: int,
) -> None:
    cookie_options = {
        "secure": settings.app_env == "production",
        "samesite": "lax",
        "path": "/api/v1",
        "max_age": max_age_seconds,
    }
    response.set_cookie(SESSION_COOKIE, session_value, httponly=True, **cookie_options)
    csrf_options = {**cookie_options, "path": "/"}
    response.set_cookie(CSRF_COOKIE, csrf_value, httponly=False, **csrf_options)


auth_router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])


@auth_router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Db) -> AuthResponse:
    settings = get_settings()
    try:
        _trusted_origin(request, settings, required=True)
    except HTTPException as exc:
        detail = exc.detail if isinstance(exc.detail, dict) else {}
        record_audit_event(
            db,
            event_type="security.origin_rejected",
            outcome="denied",
            actor_username=payload.username,
            request=request,
            resource_type="api_endpoint",
            resource_id=request.url.path,
            details={"reason_code": str(detail.get("code", "untrusted_origin")), "status_code": exc.status_code},
        )
        db.commit()
        raise
    now = datetime.now(UTC)
    username = payload.username
    # Record the transition into cooldown below, but do not create an audit row for every
    # request during an active cooldown; doing so would let an attacker grow audit storage.
    attempt = _ensure_login_allowed(db, request, now)
    user = db.scalar(select(User).where(User.username == username))
    password = payload.password.get_secret_value()
    password_valid = verify_password(password, user.password_hash if user else _DUMMY_PASSWORD_HASH)

    if user is None or not password_valid or not user.is_active:
        attempt.failure_count += 1
        attempt.updated_at = now
        blocked = attempt.failure_count >= MAX_LOGIN_FAILURES
        if blocked:
            attempt.blocked_until = now + LOGIN_BLOCK_DURATION
        db.execute(delete(AuthLoginAttempt).where(AuthLoginAttempt.updated_at < now - LOGIN_ATTEMPT_RETENTION))
        record_audit_event(
            db,
            event_type="auth.login_rate_limited" if blocked else "auth.login_failed",
            outcome="denied" if blocked else "failure",
            actor_username=username,
            request=request,
            details={"reason_code": "invalid_credentials", "status_code": 429 if blocked else 401},
        )
        db.commit()
        if blocked:
            raise _error(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "LOGIN_RATE_LIMITED",
                "تعداد تلاش‌های ورود بیش از حد مجاز است؛ کمی بعد دوباره تلاش کنید.",
                headers={"Retry-After": str(int(LOGIN_BLOCK_DURATION.total_seconds()))},
            )
        raise _error(status.HTTP_401_UNAUTHORIZED, "INVALID_CREDENTIALS", "نام کاربری یا گذرواژه نادرست است.")

    secret = secrets.token_urlsafe(32)
    csrf_token = secrets.token_urlsafe(32)
    expires_at = now + timedelta(hours=settings.auth_session_ttl_hours)
    auth_session = AuthSession(
        id=str(uuid4()),
        user_id=user.id,
        token_hash=_session_secret_hash(secret),
        csrf_token_hash=_csrf_hash(csrf_token),
        created_at=now,
        expires_at=expires_at,
        last_seen_at=now,
    )
    user.last_login_at = now
    db.add(auth_session)
    db.delete(attempt)
    # Prune expired/revoked sessions during successful sign-in to bound storage growth.
    db.execute(
        delete(AuthSession).where(
            (AuthSession.expires_at < now) | (AuthSession.revoked_at.is_not(None))
        )
    )
    record_audit_event(
        db,
        event_type="auth.login_succeeded",
        outcome="success",
        actor=user,
        request=request,
        resource_type="session",
        resource_id=auth_session.id,
        details={"session_ttl_hours": settings.auth_session_ttl_hours},
    )
    db.commit()

    max_age = int(settings.auth_session_ttl_hours * 60 * 60)
    _set_session_cookies(
        response,
        session_value=_session_cookie_value(auth_session.id, secret),
        csrf_value=csrf_token,
        settings=settings,
        max_age_seconds=max_age,
    )
    return AuthResponse(
        user=UserResponse(id=user.id, username=user.username, role=user.role),
        expires_at=expires_at,
    )


@auth_router.get("/me", response_model=AuthResponse)
def current_session(user: Annotated[User, Depends(get_current_user)], request: Request) -> AuthResponse:
    auth_session: AuthSession = request.state.auth_session
    return AuthResponse(
        user=UserResponse(id=user.id, username=user.username, role=user.role),
        expires_at=auth_session.expires_at,
    )


@auth_router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    request: Request,
    user: Annotated[User, Depends(require_authenticated_user)],
    db: Db,
) -> Response:
    auth_session: AuthSession = request.state.auth_session
    auth_session.revoked_at = datetime.now(UTC)
    record_audit_event(
        db,
        event_type="auth.logout",
        outcome="success",
        actor=user,
        request=request,
        resource_type="session",
        resource_id=auth_session.id,
    )
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/api/v1", secure=get_settings().app_env == "production", httponly=True, samesite="lax")
    response.delete_cookie(CSRF_COOKIE, path="/", secure=get_settings().app_env == "production", httponly=False, samesite="lax")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
