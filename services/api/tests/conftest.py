"""Isolate API tests from workstation .env files and external databases."""

import os

# These values are established before test modules import app.main (which creates
# the module-level FastAPI application during collection).
os.environ["QUANTTRADE_TESTING"] = "1"
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["AUTO_CREATE_SCHEMA"] = "false"
