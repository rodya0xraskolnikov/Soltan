import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import ValidationError, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "XAUUSD Quant Intelligence API"
    app_env: Literal["development", "test", "production"] = "development"
    database_url: str = "sqlite:///./.local/dev.db"
    # Alembic is the single schema-migration authority. Settings allow auto-create only in APP_ENV=test.
    auto_create_schema: bool = False
    enable_demo_fixture: bool = True
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    max_csv_upload_bytes: int = 25 * 1024 * 1024
    max_csv_rows: int = 200_000
    max_backtest_bars: int = 100_000
    max_mt5_snapshot_bars: int = 20_000
    auth_session_ttl_hours: int = 12
    max_quote_age_seconds: int = 15

    @model_validator(mode="after")
    def validate_runtime_safety(self) -> "Settings":
        if self.auto_create_schema and self.app_env == "production":
            raise ValueError("AUTO_CREATE_SCHEMA must be false in production; apply Alembic migrations explicitly.")
        if self.auto_create_schema and self.app_env != "test":
            raise ValueError("AUTO_CREATE_SCHEMA may only be enabled when APP_ENV=test; use Alembic otherwise.")
        if "*" in self.allowed_origins:
            raise ValueError("CORS_ORIGINS must list explicit trusted origins; wildcard origins are not allowed.")
        if not self.allowed_origins:
            raise ValueError("CORS_ORIGINS must contain at least one trusted origin.")
        if self.app_env == "production" and any(not origin.startswith("https://") for origin in self.allowed_origins):
            raise ValueError("Production CORS_ORIGINS must use HTTPS origins only.")
        if not 1 <= self.max_quote_age_seconds <= 3600:
            raise ValueError("MAX_QUOTE_AGE_SECONDS must be between 1 and 3600.")
        if not 1 <= self.auth_session_ttl_hours <= 168:
            raise ValueError("AUTH_SESSION_TTL_HOURS must be between 1 and 168.")
        return self

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def project_root(self) -> Path:
        return PROJECT_ROOT


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    try:
        # pytest must never load a developer's local .env (which may point at a real database).
        settings = Settings(_env_file=None) if os.getenv("QUANTTRADE_TESTING") == "1" else Settings()
        return settings
    except ValidationError as exc:
        # Pydantic's default error rendering may include DATABASE_URL and other values.
        # Expose field paths/messages only; never serialize the rejected input values.
        safe_details = "; ".join(
            f"{'.'.join(str(part) for part in error.get('loc', ())) or 'settings'}: {error.get('msg', 'Invalid value')}"
            for error in exc.errors()
        )
        raise RuntimeError(f"Invalid application configuration: {safe_details}") from None
