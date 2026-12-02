import hashlib

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import _get_or_reset_attempt, hash_password, normalize_utc, verify_password
from app.main import create_app
from app.models import AuditEvent, AuthLoginAttempt, AuthSession
from auth_helpers import TEST_ORIGIN, TEST_PASSWORD, provision_user


def test_unauthenticated_data_routes_are_rejected_but_health_is_public(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'auth.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        assert client.get("/api/v1/health").status_code == 200
        assert client.get("/api/v1/ready").status_code == 200

        response = client.get("/api/v1/datasets")
        assert response.status_code == 401
        assert response.json()["code"] == "AUTHENTICATION_REQUIRED"

        status_response = client.get("/api/v1/status")
        assert status_response.status_code == 401


def test_login_sets_http_only_session_and_csrf_cookie_then_logout_revokes_session(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'auth-flow.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        user = provision_user(app, username="auth_flow_owner", role="owner")
        response = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN},
            json={"username": user.username.upper(), "password": TEST_PASSWORD},
        )
        assert response.status_code == 200, response.text
        assert response.json()["user"]["role"] == "owner"
        assert client.cookies.get("xq_session")
        assert client.cookies.get("xq_csrf")

        cookies = response.headers.get_list("set-cookie")
        session_cookie = next(value for value in cookies if value.startswith("xq_session="))
        csrf_cookie = next(value for value in cookies if value.startswith("xq_csrf="))
        assert "httponly" in session_cookie.lower()
        assert "httponly" not in csrf_cookie.lower()
        assert "path=/;" in csrf_cookie.lower()
        assert "samesite=lax" in session_cookie.lower()

        raw_session_cookie = client.cookies.get("xq_session")
        raw_csrf_cookie = client.cookies.get("xq_csrf")
        assert raw_session_cookie and raw_csrf_cookie
        session_id, session_secret = raw_session_cookie.split(".", 1)
        with Session(app.state.engine) as db:
            stored_session = db.get(AuthSession, session_id)
            assert stored_session is not None
            assert stored_session.token_hash == hashlib.sha256(session_secret.encode("utf-8")).hexdigest()
            assert stored_session.csrf_token_hash == hashlib.sha256(raw_csrf_cookie.encode("utf-8")).hexdigest()
            assert session_secret != stored_session.token_hash

        me = client.get("/api/v1/auth/me")
        assert me.status_code == 200
        assert me.json()["user"]["username"] == user.username
        assert me.headers["cache-control"] == "no-store"
        assert me.headers["x-content-type-options"] == "nosniff"
        assert me.headers["referrer-policy"] == "no-referrer"

        no_csrf = client.post("/api/v1/datasets/demo", headers={"Origin": TEST_ORIGIN})
        assert no_csrf.status_code == 403
        assert no_csrf.json()["code"] == "CSRF_VALIDATION_FAILED"
        with Session(app.state.engine) as db:
            assert db.scalar(
                select(AuditEvent.id).where(AuditEvent.event_type == "security.csrf_rejected")
            ) is not None

        client.headers.update({"Origin": TEST_ORIGIN, "X-CSRF-Token": client.cookies.get("xq_csrf")})
        logout = client.post("/api/v1/auth/logout")
        assert logout.status_code == 204
        assert client.get("/api/v1/auth/me").status_code == 401
        assert client.get("/api/v1/datasets").status_code == 401


def test_viewer_can_read_but_cannot_import_or_run_compute_routes(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'viewer.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        user = provision_user(app, role="viewer")
        login = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN},
            json={"username": user.username, "password": TEST_PASSWORD},
        )
        assert login.status_code == 200
        client.headers.update({"Origin": TEST_ORIGIN, "X-CSRF-Token": client.cookies.get("xq_csrf")})

        assert client.get("/api/v1/datasets").status_code == 200
        response = client.post("/api/v1/datasets/demo")
        assert response.status_code == 403
        assert response.json()["code"] == "INSUFFICIENT_ROLE"

        response = client.post("/api/v1/strategies/validate", json={})
        assert response.status_code == 403
        assert response.json()["code"] == "INSUFFICIENT_ROLE"
        with Session(app.state.engine) as db:
            denied = db.scalars(
                select(AuditEvent).where(AuditEvent.event_type == "security.authorization_denied")
            ).all()
            assert len(denied) == 2


def test_auth_rejects_untrusted_origin(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'origin.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/login",
            headers={"Origin": "https://evil.example"},
            json={"username": "unknown_user", "password": "incorrect-but-long-enough"},
        )
        assert response.status_code == 403
        assert response.json()["code"] == "UNTRUSTED_ORIGIN"
        with Session(app.state.engine) as db:
            assert db.scalar(
                select(AuditEvent.id).where(AuditEvent.event_type == "security.origin_rejected")
            ) is not None


def test_login_throttling_blocks_repeated_failures(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'throttle.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        user = provision_user(app, username="throttle_owner")
        for attempt in range(8):
            response = client.post(
                "/api/v1/auth/login",
                headers={"Origin": TEST_ORIGIN},
                json={"username": user.username, "password": f"wrong-password-{attempt}"},
            )
        assert response.status_code == 429
        assert response.json()["code"] == "LOGIN_RATE_LIMITED"
        assert response.headers.get("retry-after")

        blocked = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN},
            json={"username": user.username, "password": TEST_PASSWORD},
        )
        assert blocked.status_code == 429
        with Session(app.state.engine) as db:
            rate_limit_events = db.scalars(
                select(AuditEvent).where(AuditEvent.event_type == "auth.login_rate_limited")
            ).all()
            assert len(rate_limit_events) == 1


def test_password_hashing_is_salted_and_verifiable() -> None:
    first = hash_password("an-appropriate-password")
    second = hash_password("an-appropriate-password")
    assert first != second
    assert verify_password("an-appropriate-password", first)
    assert not verify_password("wrong-password", first)
    assert not verify_password("an-appropriate-password", "pbkdf2_sha256$999999999999$bad$bad")


def test_inactive_account_cannot_login(tmp_path) -> None:
    from sqlalchemy.orm import Session

    app = create_app(database_url=f"sqlite:///{tmp_path / 'inactive.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        user = provision_user(app, username="inactive_account")
        with Session(app.state.engine) as session:
            stored = session.get(type(user), user.id)
            assert stored is not None
            stored.is_active = False
            session.commit()

        response = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN},
            json={"username": user.username, "password": TEST_PASSWORD},
        )
        assert response.status_code == 401
        assert response.json()["code"] == "INVALID_CREDENTIALS"
        assert "xq_session" not in client.cookies


def test_openapi_declares_cookie_auth_for_protected_routes(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'openapi-auth.db'}", create_schema=True, enable_demo_fixture=False)
    openapi = app.openapi()
    schemes = openapi["components"]["securitySchemes"]
    assert schemes["SessionCookie"] == {"type": "apiKey", "in": "cookie", "name": "xq_session"}
    assert "security" not in openapi["paths"]["/api/v1/health"]["get"]
    assert openapi["paths"]["/api/v1/datasets"]["get"]["security"] == [{"SessionCookie": []}]
    assert "security" not in openapi["paths"]["/api/v1/auth/login"]["post"]


def test_rate_limit_cooldown_is_not_shortened_by_window_boundary(tmp_path) -> None:
    from datetime import UTC, datetime, timedelta
    from sqlalchemy.orm import Session

    from app.db import make_engine
    from app.models import Base

    engine = make_engine(f"sqlite:///{tmp_path / 'rate-window.db'}")
    Base.metadata.create_all(engine)
    now = datetime.now(UTC)
    try:
        with Session(engine) as session:
            attempt = AuthLoginAttempt(
                key_hash="a" * 64,
                window_started_at=now - timedelta(minutes=14, seconds=59),
                failure_count=8,
                blocked_until=now + timedelta(minutes=10),
                updated_at=now,
            )
            session.add(attempt)
            session.commit()
            reset = _get_or_reset_attempt(session, attempt.key_hash, now)
            assert reset.failure_count == 8
            assert reset.blocked_until is not None
            assert normalize_utc(reset.blocked_until) > now
    finally:
        engine.dispose()


def test_validation_error_does_not_echo_password_input(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'redact-validation.db'}", create_schema=True, enable_demo_fixture=False)
    secret_value = "x" * 257
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN},
            json={"username": "redaction_user", "password": secret_value},
        )
    assert response.status_code == 422
    assert secret_value not in response.text
    assert "input" not in response.json()["details"][0]


def test_non_ascii_request_id_is_replaced_with_safe_identifier(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'request-id.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        response = client.get("/api/v1/health", headers={"X-Request-ID": b"caf\xe9"})
    assert response.status_code == 200
    request_id = response.headers["x-request-id"]
    assert request_id != "café"
    assert request_id.isascii()
    assert all(character.isalnum() or character in "-_." for character in request_id)


def test_non_ascii_csrf_header_is_rejected_without_server_error(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'csrf-unicode.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        user = provision_user(app, username="csrf_unicode_owner", role="owner")
        login = client.post(
            "/api/v1/auth/login",
            headers={"Origin": TEST_ORIGIN},
            json={"username": user.username, "password": TEST_PASSWORD},
        )
        assert login.status_code == 200
        response = client.post(
            "/api/v1/datasets/demo",
            headers={"Origin": TEST_ORIGIN, "X-CSRF-Token": b"\xe9"},
        )
    assert response.status_code == 403
    assert response.json()["code"] == "CSRF_VALIDATION_FAILED"
