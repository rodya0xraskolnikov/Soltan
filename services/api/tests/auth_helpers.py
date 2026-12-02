from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import User

TEST_ORIGIN = "http://localhost:3000"
TEST_PASSWORD = "a-strong-test-password-123"


def provision_user(app, *, role: str = "owner", username: str | None = None, password: str = TEST_PASSWORD) -> User:
    user = User(
        id=str(uuid4()),
        username=username or f"test_{uuid4().hex[:12]}",
        password_hash=hash_password(password),
        role=role,
        is_active=True,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )
    with Session(app.state.engine) as session:
        session.add(user)
        session.commit()
        session.refresh(user)
    return user


def login_client(client: TestClient, *, username: str, password: str = TEST_PASSWORD) -> None:
    client.headers.update({"Origin": TEST_ORIGIN})
    response = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200, response.text
    csrf_token = client.cookies.get("xq_csrf")
    assert csrf_token
    client.headers.update({"X-CSRF-Token": csrf_token})


def authenticate_client(app, client: TestClient, *, role: str = "owner") -> User:
    user = provision_user(app, role=role)
    login_client(client, username=user.username)
    return user
