import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import inspect

from app.config import Settings, get_settings
from app.main import create_app
from auth_helpers import authenticate_client


def test_schema_auto_creation_is_disabled_by_default(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("AUTO_CREATE_SCHEMA", raising=False)
    settings = Settings(_env_file=None)
    assert settings.auto_create_schema is False


def test_production_rejects_automatic_schema_creation() -> None:
    with pytest.raises(ValidationError, match="AUTO_CREATE_SCHEMA must be false in production"):
        Settings(
            _env_file=None,
            app_env="production",
            database_url="postgresql+psycopg://quant:example@localhost/quant_intelligence",
            auto_create_schema=True,
        )


def test_wildcard_cors_origin_is_rejected() -> None:
    with pytest.raises(ValidationError, match="CORS_ORIGINS must list explicit trusted origins"):
        Settings(_env_file=None, cors_origins="*")


def test_schema_auto_creation_is_rejected_outside_test_environment() -> None:
    with pytest.raises(ValidationError, match="AUTO_CREATE_SCHEMA may only be enabled when APP_ENV=test"):
        Settings(_env_file=None, app_env="development", auto_create_schema=True)


def test_app_does_not_create_schema_outside_alembic_by_default(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("AUTO_CREATE_SCHEMA", raising=False)
    get_settings.cache_clear()
    app = create_app(
        database_url=f"sqlite:///{tmp_path / 'migration-authority.db'}",
        enable_demo_fixture=False,
    )
    try:
        with TestClient(app) as client:
            response = client.get("/api/v1/health")
            assert response.status_code == 200
            assert inspect(app.state.engine).get_table_names() == []
    finally:
        app.state.engine.dispose()
        get_settings.cache_clear()


def test_production_app_rejects_explicit_schema_auto_creation(
    tmp_path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CORS_ORIGINS", "https://localhost")
    monkeypatch.delenv("AUTO_CREATE_SCHEMA", raising=False)
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="Schema auto-creation is forbidden in production"):
            create_app(
                database_url=f"sqlite:///{tmp_path / 'production.db'}",
                create_schema=True,
                enable_demo_fixture=False,
            )
    finally:
        get_settings.cache_clear()


def test_production_requires_https_cors_origins() -> None:
    with pytest.raises(ValidationError, match="Production CORS_ORIGINS must use HTTPS origins only"):
        Settings(_env_file=None, app_env="production", cors_origins="http://localhost:3000")


def test_runtime_configuration_errors_do_not_echo_database_credentials(monkeypatch: pytest.MonkeyPatch) -> None:
    secret = "must-never-appear-in-errors"
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CORS_ORIGINS", "http://invalid-origin.local")
    monkeypatch.setenv("DATABASE_URL", f"postgresql+psycopg://operator:{secret}@db.example/quant")
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError) as error:
            get_settings()
        assert secret not in str(error.value)
        assert "DATABASE_URL" not in str(error.value)
    finally:
        get_settings.cache_clear()


def test_test_runner_ignores_developer_dotenv_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("QUANTTRADE_TESTING", "1")
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.delenv("AUTO_CREATE_SCHEMA", raising=False)
    get_settings.cache_clear()
    try:
        settings = get_settings()
        assert settings.app_env == "test"
        assert settings.auto_create_schema is False
        assert settings.database_url == "sqlite://"
    finally:
        get_settings.cache_clear()
