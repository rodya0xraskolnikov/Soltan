#!/usr/bin/env python3
"""Keep FastAPI route ownership split by domain and preserve the public API facade."""
from __future__ import annotations

import ast
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
APP = ROOT / "services" / "api" / "app"
EXPECTED_ROUTES = {
    "operations.py": {"health", "ready", "system_status"},
    "market_data.py": {
        "instruments",
        "mt5_snapshot_status",
        "import_mt5_snapshot",
        "list_datasets",
        "import_dataset",
        "load_demo_dataset",
        "get_dataset",
        "ingest_mt5_quote",
        "get_latest_mt5_quote",
        "stream_mt5_quotes",
        "market_bars_range",
        "market_bars",
        "market_indicators",
        "ingest_mt5_ticks",
        "market_ticks",
        "market_tick_candles",
    },
    "strategies.py": {
        "list_saved_strategies",
        "save_strategy_definition",
        "list_saved_strategy_versions",
        "create_saved_strategy_version",
        "validate_strategy",
    },
    "backtests.py": {
        "create_backtest",
        "list_backtests",
        "get_backtest",
        "get_backtest_trades",
        "get_backtest_equity",
    },
    "forward.py": {
        "get_strategy_signals",
        "create_live_backtest",
        "list_live_backtests",
        "get_live_backtest",
        "ingest_live_backtest_snapshot",
        "stop_live_backtest",
        "list_live_backtest_trades",
    },
}


def route_functions(path: Path) -> set[str]:
    module = ast.parse(path.read_text(encoding="utf-8"))
    return {
        node.name
        for node in module.body
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        and any(
            isinstance(decorator, ast.Call)
            and isinstance(decorator.func, ast.Attribute)
            and decorator.func.attr in {"get", "post", "put", "patch", "delete"}
            for decorator in node.decorator_list
        )
    }


def main() -> int:
    errors: list[str] = []
    facade = APP / "api.py"
    facade_lines = len(facade.read_text(encoding="utf-8").splitlines())
    if facade_lines > 80:
        errors.append(f"api.py must remain a small router facade (found {facade_lines} lines)")

    for file_name, expected in EXPECTED_ROUTES.items():
        path = APP / "routes" / file_name
        if not path.is_file():
            errors.append(f"missing domain router: {file_name}")
            continue
        actual = route_functions(path)
        if actual != expected:
            errors.append(
                f"{file_name} route ownership mismatch; missing={sorted(expected-actual)}, "
                f"unexpected={sorted(actual-expected)}"
            )

    if not (APP / "api_support.py").is_file():
        errors.append("shared API serialization/persistence helpers are missing")

    if errors:
        print("API ROUTER BOUNDARIES: FAIL")
        for error in errors:
            print(f"- {error}")
        return 1

    count = sum(len(routes) for routes in EXPECTED_ROUTES.values())
    print(f"API ROUTER BOUNDARIES: PASS — {count} routes in {len(EXPECTED_ROUTES)} domain routers.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
