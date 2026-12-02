from __future__ import annotations

from typing import Any

import httpx

from .config import AgentSettings
from .errors import Mt5AgentError


class Mt5ApiClient:
    """Authenticate as a least-privilege API user and submit one immutable snapshot."""

    def __init__(self, settings: AgentSettings, *, client: httpx.Client | None = None) -> None:
        self._settings = settings
        self._client = client or httpx.Client(
            base_url=settings.api_base_url,
            timeout=httpx.Timeout(settings.timeout_seconds, connect=min(5.0, settings.timeout_seconds)),
            follow_redirects=False,
        )
        self._owns_client = client is None
        self._authenticated = False

    def __enter__(self) -> "Mt5ApiClient":
        return self

    def __exit__(self, exc_type, exc, traceback) -> None:
        if self._owns_client:
            self._client.close()

    def authenticate(self) -> None:
        username, password = self._settings.require_api_credentials()
        try:
            response = self._client.post(
                "/api/v1/auth/login",
                headers={"Origin": self._settings.api_origin},
                json={"username": username, "password": password},
            )
        except httpx.HTTPError as exc:
            raise Mt5AgentError(
                "API_UNREACHABLE",
                "اتصال به API برقرار نشد؛ URL، سرویس و شبکه محلی را بررسی کنید.",
            ) from exc
        if response.status_code != 200:
            code = _response_code(response)
            raise Mt5AgentError(
                "API_AUTHENTICATION_FAILED",
                f"ورود Agent به API ناموفق بود (HTTP {response.status_code}; code={code or 'UNKNOWN'}).",
            )
        csrf = self._client.cookies.get("xq_csrf")
        if not csrf:
            raise Mt5AgentError("API_CSRF_COOKIE_MISSING", "API پس از ورود، کوکی CSRF صادر نکرد.")
        self._csrf_token = csrf
        self._authenticated = True

    def _post_authenticated(self, path: str, payload: dict[str, Any]) -> httpx.Response:
        """POST with one safe re-authentication attempt when the session expires."""
        if not self._authenticated:
            self.authenticate()

        def send() -> httpx.Response:
            return self._client.post(
                path,
                headers={"Origin": self._settings.api_origin, "X-CSRF-Token": self._csrf_token},
                json=payload,
            )

        response = send()
        if response.status_code == 401:
            self._authenticated = False
            self.authenticate()
            response = send()
        return response

    def publish_quote(self, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            response = self._post_authenticated("/api/v1/mt5/quotes", payload)
        except httpx.HTTPError as exc:
            raise Mt5AgentError(
                "API_QUOTE_SUBMISSION_FAILED",
                "ارسال Quote به API ناموفق بود؛ اتصال و آمادگی API را بررسی کنید.",
            ) from exc
        if response.status_code not in {200, 201}:
            code = _response_code(response)
            raise Mt5AgentError(
                "API_QUOTE_REJECTED",
                f"API Quote را نپذیرفت (HTTP {response.status_code}; code={code or 'UNKNOWN'}).",
            )
        try:
            result = response.json()
        except ValueError as exc:
            raise Mt5AgentError("API_INVALID_RESPONSE", "API پاسخ JSON معتبر برنگرداند.") from exc
        if not isinstance(result, dict) or result.get("symbol") != payload.get("symbol", "").upper():
            raise Mt5AgentError("API_INVALID_RESPONSE", "ساختار پاسخ Quote با قرارداد مورد انتظار سازگار نیست.")
        return result

    def import_snapshot(self, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            response = self._post_authenticated("/api/v1/mt5/snapshots", payload)
        except httpx.HTTPError as exc:
            raise Mt5AgentError(
                "API_SNAPSHOT_SUBMISSION_FAILED",
                "ارسال Snapshot به API ناموفق بود؛ اتصال و آمادگی API را بررسی کنید.",
            ) from exc
        if response.status_code not in {200, 201}:
            code = _response_code(response)
            raise Mt5AgentError(
                "API_SNAPSHOT_REJECTED",
                f"API Snapshot را نپذیرفت (HTTP {response.status_code}; code={code or 'UNKNOWN'}).",
            )
        try:
            result = response.json()
        except ValueError as exc:
            raise Mt5AgentError("API_INVALID_RESPONSE", "API پاسخ JSON معتبر برنگرداند.") from exc
        if not isinstance(result, dict) or not isinstance(result.get("dataset"), dict):
            raise Mt5AgentError("API_INVALID_RESPONSE", "ساختار پاسخ Snapshot با قرارداد مورد انتظار سازگار نیست.")
        return result


    def ingest_ticks(self, payload: dict[str, Any]) -> dict[str, Any]:
        try:
            response = self._post_authenticated("/api/v1/mt5/ticks", payload)
        except httpx.HTTPError as exc:
            raise Mt5AgentError(
                "API_TICK_SUBMISSION_FAILED",
                "ارسال Batch تیک به API ناموفق بود؛ اتصال و آمادگی API را بررسی کنید.",
            ) from exc
        if response.status_code not in {200, 201}:
            code = _response_code(response)
            raise Mt5AgentError(
                "API_TICKS_REJECTED",
                f"API تیک‌ها را نپذیرفت (HTTP {response.status_code}; code={code or 'UNKNOWN'}).",
            )
        try:
            result = response.json()
        except ValueError as exc:
            raise Mt5AgentError("API_INVALID_RESPONSE", "API پاسخ JSON معتبر برنگرداند.") from exc
        if (
            not isinstance(result, dict)
            or result.get("symbol") != payload.get("symbol", "").upper()
            or result.get("received_ticks") != len(payload.get("ticks", []))
        ):
            raise Mt5AgentError("API_INVALID_RESPONSE", "ساختار پاسخ Batch تیک با قرارداد مورد انتظار سازگار نیست.")
        return result


def _response_code(response: httpx.Response) -> str | None:
    try:
        payload = response.json()
    except ValueError:
        return None
    if not isinstance(payload, dict):
        return None
    value = payload.get("code")
    if not value and isinstance(payload.get("detail"), dict):
        value = payload["detail"].get("code")
    if isinstance(value, str):
        return "".join(character for character in value if character.isalnum() or character in "_.-")[:80]
    return None
