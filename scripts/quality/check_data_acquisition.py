#!/usr/bin/env python3
"""Static acceptance checks for the Phase 2 market-data acquisition boundary."""
from __future__ import annotations

import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
API = ROOT / "services" / "api" / "app"
AGENT = ROOT / "services" / "mt5-agent" / "mt5_agent"


def _route_names() -> set[str]:
    module = ast.parse((API / "routes" / "market_data.py").read_text(encoding="utf-8"))
    expected = {"ingest_mt5_ticks", "market_ticks", "market_tick_candles"}
    names = {
        node.name
        for node in module.body
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        and any(
            isinstance(decorator, ast.Call)
            and isinstance(decorator.func, ast.Attribute)
            and decorator.func.attr in {"get", "post"}
            for decorator in node.decorator_list
        )
    }
    return names & expected


def checks() -> list[str]:
    errors: list[str] = []
    migration = (ROOT / "services" / "api" / "migrations" / "versions" / "0009_mt5_market_ticks.py").read_text(encoding="utf-8")
    model = (API / "models.py").read_text(encoding="utf-8")
    contracts = (AGENT / "providers" / "contracts.py").read_text(encoding="utf-8")
    connector = (AGENT / "connector.py").read_text(encoding="utf-8")
    route_source = (API / "routes" / "market_data.py").read_text(encoding="utf-8")
    aggregator = (API / "domain" / "tick_aggregation.py").read_text(encoding="utf-8")

    if _route_names() != {"ingest_mt5_ticks", "market_ticks", "market_tick_candles"}:
        errors.append("MT5 Tick ingest/query/candle API routes are incomplete")
    if 'down_revision = "0008_mt5_live_candle_volume"' not in migration:
        errors.append("Tick migration is not attached to the current Alembic head")
    if "market_ticks is append-only" not in migration or "market_ticks_no_truncate" not in migration:
        errors.append("Tick table is missing SQLite/PostgreSQL immutability triggers")
    if "uq_market_ticks_provider_symbol_event" not in migration or "ix_market_ticks_provider_symbol_broker_timestamp" not in model:
        errors.append("Tick idempotency/index contract is incomplete")
    if (
        "ck_market_ticks_quote_not_crossed" not in migration
        or "ck_market_ticks_has_price" not in migration
        or "ck_market_ticks_event_hash_sha256" not in migration
    ):
        errors.append("Tick database-level price/quote/event-hash integrity constraints are missing")
    if "MAX_TICKS_PER_SYNC = 5_000" not in connector:
        errors.append("MT5 tick ingestion is missing a bounded batch limit")
    if "HISTORICAL_TICKS" not in contracts or "ORDER_SUBMIT" in contracts:
        errors.append("MT5 provider capabilities must be read-only and explicit")
    if "order_send" in connector:
        errors.append("Read-only MT5 connector must not expose order execution")
    if ".limit(max_aggregation_ticks + 1)" not in route_source:
        errors.append("Tick candle aggregation limit must be enforced in the bounded SELECT")
    if '"ESTIMATED" if price_basis is TickPriceBasis.MID' not in aggregator:
        errors.append("MID-based tick candles must remain classified as estimated")
    if "SOURCE_CLOCK_AHEAD" not in (API / "domain" / "tick_data.py").read_text(encoding="utf-8"):
        errors.append("Tick source clock quality detection is missing")
    if "out_of_order=is_out_of_order" not in route_source:
        errors.append("Out-of-order batch ticks are not persisted with quality flags")
    return errors


def main() -> int:
    errors = checks()
    if errors:
        print("PHASE 2 DATA ACQUISITION: FAIL")
        for error in errors:
            print(f"- {error}")
        return 1
    print("PHASE 2 DATA ACQUISITION: PASS — bounded, provenance-aware, idempotent, append-only MT5 tick pipeline.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
