from __future__ import annotations

import os
from dataclasses import dataclass, field
from urllib.parse import urlparse

from .errors import Mt5AgentError


DEFAULT_API_URL = "http://localhost:8000"
DEFAULT_ORIGIN = "http://localhost:3000"
MAX_SYNC_BARS = 20_000


@dataclass(frozen=True, slots=True)
class AgentSettings:
    api_base_url: str = DEFAULT_API_URL
    api_origin: str = DEFAULT_ORIGIN
    api_username: str | None = None
    api_password: str | None = field(default=None, repr=False)
    terminal_path: str | None = None
    max_bars: int = 10_000
    max_quote_age_seconds: int = 60
    timeout_seconds: float = 15.0

    @classmethod
    def from_environment(cls) -> "AgentSettings":
        raw_max_bars = os.getenv("MT5_AGENT_MAX_BARS", "10000")
        try:
            max_bars = int(raw_max_bars)
        except ValueError as exc:
            raise Mt5AgentError("INVALID_CONFIGURATION", "MT5_AGENT_MAX_BARS باید عدد صحیح باشد.") from exc
        raw_quote_age = os.getenv("MT5_AGENT_MAX_QUOTE_AGE_SECONDS", "60")
        try:
            max_quote_age = int(raw_quote_age)
        except ValueError as exc:
            raise Mt5AgentError("INVALID_CONFIGURATION", "MT5_AGENT_MAX_QUOTE_AGE_SECONDS باید عدد صحیح باشد.") from exc
        if not 1 <= max_quote_age <= 3600:
            raise Mt5AgentError("INVALID_CONFIGURATION", "MT5_AGENT_MAX_QUOTE_AGE_SECONDS باید بین 1 و 3600 باشد.")
        if not 2 <= max_bars <= MAX_SYNC_BARS:
            raise Mt5AgentError(
                "INVALID_CONFIGURATION",
                f"MT5_AGENT_MAX_BARS باید بین 2 و {MAX_SYNC_BARS} باشد.",
            )

        settings = cls(
            api_base_url=os.getenv("MT5_API_BASE_URL", DEFAULT_API_URL).rstrip("/"),
            api_origin=os.getenv("MT5_API_ORIGIN", DEFAULT_ORIGIN).rstrip("/"),
            api_username=os.getenv("MT5_API_USERNAME") or None,
            api_password=os.getenv("MT5_API_PASSWORD") or None,
            terminal_path=os.getenv("MT5_TERMINAL_PATH") or None,
            max_bars=max_bars,
            max_quote_age_seconds=max_quote_age,
        )
        settings.validate_api_url()
        return settings

    def validate_api_url(self) -> None:
        parsed = urlparse(self.api_base_url)
        if (
            parsed.scheme not in {"http", "https"}
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path not in {"", "/"}
            or parsed.query
            or parsed.fragment
        ):
            raise Mt5AgentError(
                "INVALID_CONFIGURATION",
                "MT5_API_BASE_URL باید URL ریشه HTTP(S) بدون credential، مسیر، query یا fragment باشد.",
            )
        if parsed.scheme == "http" and parsed.hostname.lower() not in {"localhost", "127.0.0.1", "::1"}:
            raise Mt5AgentError(
                "INSECURE_API_URL",
                "ارسال گذرواژه از HTTP غیرمحلی ممنوع است؛ برای مقصد راه دور از HTTPS استفاده کنید.",
            )
        origin = urlparse(self.api_origin)
        if (
            origin.scheme not in {"http", "https"}
            or not origin.hostname
            or not origin.netloc
            or origin.username is not None
            or origin.password is not None
            or origin.path not in {"", "/"}
            or origin.query
            or origin.fragment
        ):
            raise Mt5AgentError(
                "INVALID_CONFIGURATION",
                "MT5_API_ORIGIN باید فقط شامل scheme و host باشد و credential/path/query/fragment نداشته باشد.",
            )

    def require_api_credentials(self) -> tuple[str, str]:
        if not self.api_username or not self.api_password:
            raise Mt5AgentError(
                "API_CREDENTIALS_REQUIRED",
                "برای همگام‌سازی باید MT5_API_USERNAME و MT5_API_PASSWORD در محیط تنظیم شوند.",
            )
        return self.api_username, self.api_password
