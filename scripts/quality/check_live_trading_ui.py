#!/usr/bin/env python3
"""Static acceptance checks for the Live Trading execution workspace."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILES = {
    "workbench": ROOT / "apps/web/components/QuantWorkbench.tsx",
    "workspace": ROOT / "apps/web/components/terminal/LiveTradingWorkspace.tsx",
    "sidebar": ROOT / "apps/web/components/terminal/TerminalSidebar.tsx",
    "header": ROOT / "apps/web/components/terminal/TerminalMarketHeader.tsx",
    "toolbar": ROOT / "apps/web/components/terminal/ReferenceChartToolbar.tsx",
    "css": ROOT / "apps/web/app/globals.css",
    "scope": ROOT / "docs/adr/ADR-004-no-live-execution.md",
    "agent": ROOT / "docs/adr/ADR-006-windows-mt5-readonly-agent.md",
}


def main() -> int:
    source = {key: path.read_text(encoding="utf-8") for key, path in FILES.items()}
    workspace = source["workspace"]
    refresh_start = source["workbench"].find("const refreshSystem = useCallback")
    refresh_end = source["workbench"].find("const refreshSavedStrategies = useCallback", refresh_start)
    refresh_system = source["workbench"][refresh_start:refresh_end] if refresh_start >= 0 and refresh_end > refresh_start else ""
    checks = {
        "Live Trading remains a first-class page state alongside integrated analysis workspaces": 'useState<' in source["workbench"] and all(f'"{page}"' in source["workbench"] for page in ("dashboard", "live-trading", "market-analysis", "ict-analysis", "price-action", "volume-profile")) and 'activePage === "live-trading"' in source["workbench"] and 'activePage === "market-analysis"' in source["workbench"] and 'activePage === "price-action"' in source["workbench"],
        "sidebar selects Live Trading as the active navigation item": 'activeItem={activePage}' in source["workbench"] and 'id: "live-trading", label: "Live Trading"' in source["sidebar"],
        "sidebar reports market feed and snapshot independently instead of overstating MT5 connectivity": 'marketFeedState={liveFeedConnection}' in source["workbench"] and 'MT5 market snapshot available' in source["sidebar"] and 'Live quote transport connected' in source["sidebar"] and 'All Systems Online' not in source["sidebar"],
        "instrument status is fetched once as part of refreshSystem Promise.all": 'instrumentPayload] = await Promise.all([' in refresh_system and 'apiFetch<InstrumentStatus[]>("/api/v1/instruments").catch(() => [])' in refresh_system and refresh_system.count("instrumentPayload] = await Promise.all([") == 1 and "const instrumentPayload =" not in refresh_system,
        "shared chart toolbar remains available on Live Trading": 'publishLabel={activePage === "live-trading" ? "Save" : "Publish"}' in source["workbench"] and "ReferenceChartToolbar" in source["workbench"],
        "global market header rejects stale and invalid quotes": "quoteAge <= 5" in source["header"] and "quoteAsk >= quoteBid" in source["header"],
        "workspace reuses the existing market chart engine": "<MarketChart" in workspace and "<ReferenceChartOverlays" in workspace,
        "all requested order types are modeled": all(f'id: "{kind}"' in workspace for kind in ("market", "limit", "stop", "stop_limit", "oco")),
        "buy and sell sides are interactive and OCO is modeled as paired legs": 'setSide("buy")' in workspace and 'setSide("sell")' in workspace and '"OCO · BUY + SELL"' in workspace and 'disabled={orderType === "oco"}' in workspace,
        "lot presets and numeric volume controls exist": all(f'"{value}"' in workspace for value in ("0.01", "0.05", "0.10", "0.50", "1.00")) and ('aria-label="Order volume in lots"' in workspace or 'aria-label="حجم سفارش به لات"' in workspace),
        "SL and TP controls are independently enabled and validated": 'checked={stopEnabled}' in workspace and 'checked={targetEnabled}' in workspace and "price is missing or invalid" in workspace,
        "pending order prices and deviation are validated": all(value in workspace for value in ("valid positive limit price", "valid positive stop trigger price", "valid positive stop trigger and limit prices", "valid positive prices for both OCO legs", "Maximum deviation must be zero or a positive number")),
        "market orders require a fresh non-replay quote": 'orderType === "market" && !validLiveQuote' in workspace and 'age <= 5' in workspace and 'quote.state !== "QUOTE_AVAILABLE"' in workspace,
        "basic pending trigger placement is checked against Bid/Ask": "pendingPriceDirectionInvalid" in workspace and "ocoDirectionInvalid" in workspace,
        "trade plan Entry, SL, TP levels are draggable and keyboard adjustable": "TradePlanOverlay" in workspace and "setPointerCapture" in workspace and 'event.key === "ArrowUp"' in workspace,
        "order preview is explicit and send remains disabled": ('ORDER REVIEW · NOT SUBMITTED' in workspace or 'بررسی سفارش · ارسال نشده' in workspace) and 'Confirm &amp; Send' in workspace and 'disabled title="Live execution is not implemented in this release"' in workspace,
        "live order submission is not implemented by current architecture": "live order submission is out of scope" in source["scope"].lower() and "order_send" in source["scope"] and "order placement" in source["agent"].lower(),
        "draft is persisted locally and restored without broker transmission": "quantumtrade-live-order-draft-v1" in workspace and "LOCAL_DRAFT_NOT_SUBMITTED" in workspace and "Draft Saved Locally" in workspace,
        "journal notes are saved locally and labeled unsynchronized": "quantumtrade-live-journal-v1" in workspace and ("not synchronized" in workspace or "همگام‌سازی نشده است" in workspace),
        "Market Depth is explicitly unavailable with current MT5 Agent": "Level 2 feed unavailable" in workspace and "does not publish market depth" in workspace,
        "account positions and balance are not fabricated": ("MT5 account positions are not exposed" in workspace or "موقعیت‌های حساب MT5" in workspace) and '<strong>—</strong>' in workspace and ("Equity curve unavailable" in workspace or "منحنی ارزش حساب در دسترس نیست" in workspace),
        "risk and margin are not falsely calculated in the browser": "Financial risk and margin are deliberately not calculated in the browser" in workspace and "const monetaryRisk: number | null = null" in workspace and "const rewardRisk: number | null = null" in workspace and "مارجین موردنیاز" in workspace,
        "Escape closes Order Preview": 'event.key === "Escape"' in workspace and 'window.addEventListener("keydown"' in workspace,
        "desktop and responsive layout styles exist": ".live-trading-main-grid" in source["css"] and all(value in source["css"] for value in ("@media (min-width: 1440px)", "@media (max-width: 1023px)", "@media (max-width: 760px)")),
    }
    failures = [name for name, passed in checks.items() if not passed]
    if failures:
        print("Live Trading UI acceptance: FAIL")
        for name in failures:
            print(f"- {name}")
        return 1
    print(f"Live Trading UI acceptance: PASS ({len(checks)} contracts)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
