from __future__ import annotations

import httpx
import pytest

from mt5_agent.api_client import Mt5ApiClient
from mt5_agent.config import AgentSettings
from mt5_agent.errors import Mt5AgentError


def test_http_api_url_is_restricted_to_loopback() -> None:
    settings = AgentSettings(api_base_url="http://192.0.2.10:8000")
    with pytest.raises(Mt5AgentError) as error:
        settings.validate_api_url()
    assert error.value.code == "INSECURE_API_URL"


def test_remote_https_api_url_is_allowed() -> None:
    AgentSettings(api_base_url="https://api.example.invalid").validate_api_url()


def test_api_base_url_rejects_embedded_credentials_and_paths() -> None:
    for api_url in (
        "https://user:password@api.example.invalid",
        "https://api.example.invalid/api",
        "https://api.example.invalid?token=secret",
        "https://api.example.invalid#fragment",
    ):
        with pytest.raises(Mt5AgentError) as error:
            AgentSettings(api_base_url=api_url).validate_api_url()
        assert error.value.code == "INVALID_CONFIGURATION"


def test_api_origin_rejects_paths_credentials_and_query_parameters() -> None:
    for origin in (
        "https://user:password@web.example.invalid",
        "https://web.example.invalid/app",
        "https://web.example.invalid?debug=1",
        "https://web.example.invalid#fragment",
    ):
        with pytest.raises(Mt5AgentError) as error:
            AgentSettings(api_origin=origin).validate_api_url()
        assert error.value.code == "INVALID_CONFIGURATION"


def test_agent_api_client_performs_cookie_csrf_login_and_snapshot_submit() -> None:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.path == "/api/v1/auth/login":
            return httpx.Response(
                200,
                json={"authenticated": True, "user": {"username": "mt5-agent", "role": "analyst"}},
                headers=[
                    ("set-cookie", "xq_session=00000000-0000-0000-0000-000000000001.secretvalue012345678901234567890; Path=/api/v1; HttpOnly; SameSite=lax"),
                    ("set-cookie", "xq_csrf=csrf-token-value; Path=/; SameSite=lax"),
                ],
            )
        assert request.url.path == "/api/v1/mt5/snapshots"
        assert request.headers.get("origin") == "http://localhost:3000"
        assert request.headers.get("x-csrf-token") == "csrf-token-value"
        assert "xq_session=" in request.headers.get("cookie", "")
        return httpx.Response(201, json={"created": True, "dataset": {"id": "dataset-1"}})

    settings = AgentSettings(
        api_base_url="http://localhost:8000",
        api_origin="http://localhost:3000",
        api_username="mt5-agent",
        api_password="not-printed-secret",
    )
    with httpx.Client(base_url=settings.api_base_url, transport=httpx.MockTransport(handler)) as http_client:
        with Mt5ApiClient(settings, client=http_client) as api_client:
            result = api_client.import_snapshot({"symbol": "XAUUSD", "bars": []})

    assert result["dataset"]["id"] == "dataset-1"
    assert [request.url.path for request in calls] == ["/api/v1/auth/login", "/api/v1/mt5/snapshots"]
    assert "not-printed-secret" not in repr(result)


def test_agent_api_client_publishes_quote_with_cookie_and_csrf() -> None:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.path == "/api/v1/auth/login":
            return httpx.Response(
                200,
                json={"authenticated": True, "user": {"username": "mt5-agent", "role": "analyst"}},
                headers=[
                    ("set-cookie", "xq_session=00000000-0000-0000-0000-000000000001.secretvalue012345678901234567890; Path=/api/v1; HttpOnly; SameSite=lax"),
                    ("set-cookie", "xq_csrf=csrf-token-value; Path=/; SameSite=lax"),
                ],
            )
        assert request.url.path == "/api/v1/mt5/quotes"
        assert request.headers.get("origin") == "http://localhost:3000"
        assert request.headers.get("x-csrf-token") == "csrf-token-value"
        assert "xq_session=" in request.headers.get("cookie", "")
        return httpx.Response(200, json={"symbol": "XAUUSD", "state": "QUOTE_AVAILABLE"})

    settings = AgentSettings(
        api_base_url="http://localhost:8000", api_origin="http://localhost:3000",
        api_username="mt5-agent", api_password="not-printed-secret",
    )
    payload = {"symbol": "XAUUSD", "broker_symbol": "XAUUSD", "timeframe": "M1", "state": "NO_VALID_QUOTE"}
    with httpx.Client(base_url=settings.api_base_url, transport=httpx.MockTransport(handler)) as http_client:
        with Mt5ApiClient(settings, client=http_client) as api_client:
            result = api_client.publish_quote(payload)

    assert result["symbol"] == "XAUUSD"
    assert [request.url.path for request in calls] == ["/api/v1/auth/login", "/api/v1/mt5/quotes"]
    assert "not-printed-secret" not in repr(result)


def test_agent_api_client_reauthenticates_once_after_session_expiry() -> None:
    calls: list[tuple[str, str | None]] = []
    login_count = 0
    quote_count = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal login_count, quote_count
        calls.append((request.url.path, request.headers.get("x-csrf-token")))
        if request.url.path == "/api/v1/auth/login":
            login_count += 1
            csrf = f"csrf-token-{login_count}"
            return httpx.Response(
                200,
                json={"authenticated": True, "user": {"username": "mt5-agent", "role": "analyst"}},
                headers=[
                    ("set-cookie", f"xq_session=00000000-0000-0000-0000-00000000000{login_count}.secretvalue012345678901234567890; Path=/api/v1; HttpOnly; SameSite=lax"),
                    ("set-cookie", f"xq_csrf={csrf}; Path=/; SameSite=lax"),
                ],
            )
        quote_count += 1
        if quote_count == 1:
            return httpx.Response(401, json={"code": "AUTHENTICATION_REQUIRED"})
        assert request.headers.get("x-csrf-token") == "csrf-token-2"
        return httpx.Response(200, json={"symbol": "XAUUSD", "state": "QUOTE_AVAILABLE"})

    settings = AgentSettings(
        api_base_url="http://localhost:8000", api_origin="http://localhost:3000",
        api_username="mt5-agent", api_password="not-printed-secret",
    )
    payload = {"symbol": "XAUUSD", "broker_symbol": "XAUUSD", "timeframe": "M1", "state": "QUOTE_AVAILABLE"}
    with httpx.Client(base_url=settings.api_base_url, transport=httpx.MockTransport(handler)) as http_client:
        with Mt5ApiClient(settings, client=http_client) as api_client:
            result = api_client.publish_quote(payload)

    assert result["symbol"] == "XAUUSD"
    assert login_count == 2
    assert quote_count == 2
    assert calls == [
        ("/api/v1/auth/login", None),
        ("/api/v1/mt5/quotes", "csrf-token-1"),
        ("/api/v1/auth/login", None),
        ("/api/v1/mt5/quotes", "csrf-token-2"),
    ]


def test_agent_api_client_ingests_ticks_with_session_and_csrf() -> None:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.path == "/api/v1/auth/login":
            return httpx.Response(
                200,
                json={"authenticated": True, "user": {"username": "mt5-agent", "role": "analyst"}},
                headers=[
                    ("set-cookie", "xq_session=00000000-0000-0000-0000-000000000001.secretvalue012345678901234567890; Path=/api/v1; HttpOnly; SameSite=lax"),
                    ("set-cookie", "xq_csrf=csrf-token-value; Path=/; SameSite=lax"),
                ],
            )
        assert request.url.path == "/api/v1/mt5/ticks"
        assert request.headers.get("x-csrf-token") == "csrf-token-value"
        return httpx.Response(201, json={"symbol": "XAUUSD", "received_ticks": 1, "inserted_ticks": 1, "duplicate_ticks": 0})

    settings = AgentSettings(
        api_base_url="http://localhost:8000", api_origin="http://localhost:3000",
        api_username="mt5-agent", api_password="not-printed-secret",
    )
    payload = {"symbol": "XAUUSD", "broker_symbol": "XAUUSDm", "ticks": [{"timestamp_utc": "2025-01-01T00:00:00Z"}]}
    with httpx.Client(base_url=settings.api_base_url, transport=httpx.MockTransport(handler)) as http_client:
        with Mt5ApiClient(settings, client=http_client) as api_client:
            result = api_client.ingest_ticks(payload)

    assert result["inserted_ticks"] == 1
    assert [request.url.path for request in calls] == ["/api/v1/auth/login", "/api/v1/mt5/ticks"]
