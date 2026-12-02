#!/usr/bin/env python3
"""Regression checks for frontend strict typing, lint and production build setup."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "apps/web"


def main() -> int:
    package = json.loads((WEB / "package.json").read_text(encoding="utf-8"))
    lock = json.loads((WEB / "package-lock.json").read_text(encoding="utf-8"))
    workbench = (WEB / "components/QuantWorkbench.tsx").read_text(encoding="utf-8")
    live_workspace = (WEB / "components/terminal/LiveTradingWorkspace.tsx").read_text(encoding="utf-8")
    market_chart = (WEB / "components/MarketChart.tsx").read_text(encoding="utf-8")
    market_data = (WEB / "lib/market-data.ts").read_text(encoding="utf-8")
    shared_types = (WEB / "lib/types.ts").read_text(encoding="utf-8")
    eslint = (WEB / "eslint.config.mjs").read_text(encoding="utf-8")
    next_config = (WEB / "next.config.ts").read_text(encoding="utf-8")
    third_party_notices = (WEB / "THIRD_PARTY_NOTICES.md").read_text(encoding="utf-8")

    expected_package = "4.1.1"
    lock_package = lock.get("packages", {}).get("node_modules/@mathieuc/tradingview", {})
    lock_ws = lock.get("packages", {}).get("node_modules/ws", {})
    checks = {
        "TradingView data route dependency is explicitly pinned": package.get("dependencies", {}).get("@mathieuc/tradingview") == expected_package,
        "package lock contains the exact TradingView package": lock_package.get("version") == expected_package and lock_package.get("resolved", "").endswith("tradingview-4.1.1.tgz"),
        "package lock contains the websocket runtime dependency": lock_ws.get("version") == "8.22.1" and lock_package.get("dependencies", {}).get("ws") == "^8.18.0",
        "TradingView API routes use the declared data subpath": all('@mathieuc/tradingview/data' in (WEB / route).read_text(encoding="utf-8") for route in ("app/api/tradingview/candles/route.ts", "app/api/tradingview/watchlist/route.ts")),
        "legacy research workspace is feature-gated, not a hard-coded dead branch": 'NEXT_PUBLIC_ENABLE_RESEARCH_WORKSPACE === "true"' in workbench and "{false ? (" not in workbench,
        "optional strategy parameters are normalized before enumeration": "Object.entries(component.parameters ?? {})" in workbench and "const momentumParameters = momentumComponent?.parameters;" in workbench,
        "live quote bars are converted to API decimal-string contracts": "toLiveMarketBar" in workbench and "toLiveMarketBar" in live_workspace and "String(bar.real_volume)" in market_data and "String(bar.tick_volume)" in market_data,
        "chart history ref declares a void callback contract": "onLoadOlderHistory: () => void;" in market_chart,
        "Lightweight Charts marker plugin keeps its time generic": "ISeriesMarkersPluginApi<Time>" in market_chart and "type Time" in market_chart,
        "Lightweight Charts line widths preserve their literal union": "width: 1 as const" in market_chart,
        "backtest response keeps optional nested strategy components optional": "export type BacktestRun = Omit<ApiBacktestRun, \"execution_model\">" in shared_types and "BacktestRunListResponse = Omit<components[\"schemas\"][\"BacktestRunListResponse\"], \"items\">" in shared_types,
        "all forming MT5 candles use the canonical string serializer": workbench.count("toLiveMarketBar(") >= 2 and "toLiveMarketBar(liveQuote.current_bar)" in live_workspace,
        "lightweight chart is rendered only with a selected dataset": "chartEngine === \"LIGHTWEIGHT\" && selectedDataset ?" in workbench,
        "ESLint uses Next's supported ESLint 9 flat configuration": 'from "eslint/config"' in eslint and 'eslint-config-next/core-web-vitals' in eslint and 'eslint-config-next/typescript' in eslint and "FlatCompat" not in eslint,
        "Turbopack root is explicitly set to the frontend package": "turbopack:" in next_config and "fileURLToPath(import.meta.url)" in next_config and "root: appRoot" in next_config,
        "community TradingView adapter is documented as unofficial with its license": "@mathieuc/tradingview" in third_party_notices and "License: ISC" in third_party_notices and "unofficial" in third_party_notices,
    }

    failed = [name for name, passed in checks.items() if not passed]
    if failed:
        print("Frontend build contracts: FAIL")
        for name in failed:
            print(f"- {name}")
        return 1
    print(f"Frontend build contracts: PASS ({len(checks)} contracts)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
