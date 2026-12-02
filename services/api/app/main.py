import re
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import uuid4

from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker
from starlette.exceptions import HTTPException as StarletteHTTPException

from .api import public_router, router
from .auth import auth_router, require_authenticated_user
from .config import get_settings
from .db import make_engine
from .domain.market_data import DataImportError
from .models import Base

_REQUEST_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,100}$")


def _expected_migration_head(project_root: Path) -> str:
    """Resolve the single Alembic head shipped with this application build."""
    alembic_config = Config(str(project_root / "services" / "api" / "alembic.ini"))
    head = ScriptDirectory.from_config(alembic_config).get_current_head()
    if not head:
        raise RuntimeError("No Alembic migration head is configured.")
    return head


def create_app(
    database_url: str | None = None,
    *,
    create_schema: bool | None = None,
    enable_demo_fixture: bool | None = None,
) -> FastAPI:
    settings = get_settings()
    effective_database_url = database_url or settings.database_url
    should_create_schema = settings.auto_create_schema if create_schema is None else create_schema
    if settings.app_env == "production" and should_create_schema:
        raise RuntimeError(
            "Schema auto-creation is forbidden in production; apply Alembic migrations before startup."
        )
    effective_demo = settings.enable_demo_fixture if enable_demo_fixture is None else enable_demo_fixture
    engine: Engine = make_engine(effective_database_url)
    session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False, class_=Session)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if should_create_schema:
            Base.metadata.create_all(bind=engine)
        yield
        engine.dispose()

    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description=(
            "Local-first XAU/USD research and backtesting API. Live order execution is outside this release. "
            "Uploaded market data remains user-supplied unless its provenance is independently established."
        ),
        openapi_url="/api/v1/openapi.json",
        docs_url="/api/v1/docs",
        redoc_url=None,
        lifespan=lifespan,
    )
    app.state.engine = engine
    app.state.session_factory = session_factory
    app.state.enable_demo_fixture = effective_demo
    app.state.schema_created_by_metadata = should_create_schema
    app.state.expected_migration_head = _expected_migration_head(settings.project_root)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-Request-ID", "X-CSRF-Token"],
        expose_headers=["X-Request-ID"],
    )

    @app.middleware("http")
    async def add_request_id(request: Request, call_next):
        supplied = request.headers.get("x-request-id", "").strip()
        request_id = supplied if _REQUEST_ID_PATTERN.fullmatch(supplied) else str(uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        if request.url.path.startswith("/api/v1/"):
            # API responses include user/session state and research data; never cache them in browsers or proxies.
            response.headers["Cache-Control"] = "no-store"
            response.headers["Pragma"] = "no-cache"
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["Referrer-Policy"] = "no-referrer"
        return response

    @app.exception_handler(DataImportError)
    async def data_import_error_handler(request: Request, exc: DataImportError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "code": exc.code,
                "message": str(exc),
                "details": exc.details,
                "request_id": getattr(request.state, "request_id", None),
            },
        )

    @app.exception_handler(RequestValidationError)
    async def request_validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Pydantic errors may include the original input value. Never echo request values
        # into API responses; this is especially important for password and credential fields.
        safe_errors = [
            {
                "loc": list(error.get("loc", ())),
                "msg": str(error.get("msg", "Invalid value")),
                "type": str(error.get("type", "value_error")),
            }
            for error in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content={
                "code": "REQUEST_VALIDATION_ERROR",
                "message": "ساختار یا مقدار ورودی معتبر نیست.",
                "details": jsonable_encoder(safe_errors, custom_encoder={Exception: str}),
                "request_id": getattr(request.state, "request_id", None),
            },
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_error_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = exc.detail
        if isinstance(detail, dict) and "code" in detail:
            code = detail.get("code", "HTTP_ERROR")
            message = detail.get("message", "درخواست انجام نشد.")
            details = detail.get("details", [])
        else:
            code = "HTTP_ERROR"
            message = str(detail)
            details = []
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "code": code,
                "message": message,
                "details": details,
                "request_id": getattr(request.state, "request_id", None),
            },
            headers=exc.headers,
        )

    app.include_router(public_router)
    app.include_router(auth_router)
    app.include_router(router, dependencies=[Depends(require_authenticated_user)])
    return app


app = create_app()
