from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAYOUT = ROOT / "apps/web/app/layout.tsx"
WORKBENCH = ROOT / "apps/web/components/QuantWorkbench.tsx"
HEADER = ROOT / "apps/web/components/terminal/TerminalMarketHeader.tsx"
STYLES = ROOT / "apps/web/app/globals.css"
LOCALIZER = ROOT / "apps/web/components/PersianLocalizationBridge.tsx"
DICTIONARY = ROOT / "apps/web/lib/i18n-fa.ts"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(f"Persian RTL contract failed: {message}")


def main() -> None:
    layout = LAYOUT.read_text(encoding="utf-8")
    workbench = WORKBENCH.read_text(encoding="utf-8")
    header = HEADER.read_text(encoding="utf-8")
    styles = STYLES.read_text(encoding="utf-8")
    localizer = LOCALIZER.read_text(encoding="utf-8")
    dictionary = DICTIONARY.read_text(encoding="utf-8")

    require('<html lang="fa" dir="rtl">' in layout, "document language/direction must be Persian RTL")
    require("PersianLocalizationBridge" in layout, "global Persian localization bridge must wrap the application")
    require('className="app-frame reference-terminal" dir="rtl"' in workbench, "workbench shell must declare RTL")
    require('data-active-page={activePage}' in workbench and '.reference-terminal[data-active-page="dashboard"]' in styles, "compact dashboard styling must be route-scoped")
    require('id="main-content" dir="rtl"' in workbench, "main application content must declare RTL")
    require('className="terminal-market-header" dir="rtl"' in header, "global market header must declare RTL")
    require("MutationObserver" in localizer and "faLabel" in localizer, "dynamic and initial UI copy must be localized")
    require("translatedTextValues" in localizer and "translatedAttributeValues" in localizer, "DOM localization must be idempotent under MutationObserver")
    require('["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT"]' in localizer, "native select options must remain localizable")
    for selector in [".ict-chart-panel", ".reference-chart-panel", ".chart-shell", ".ma-chart", ".ma-mini-chart", ".ma-sparkline", ".ma-profile-plot", ".qd-chart-svg-wrap", "canvas", "svg"]:
        require(selector in localizer, f"chart exclusion is missing for {selector}")
    require(".reference-terminal { direction: rtl; }" in styles, "application shell CSS direction must be RTL")
    require("margin: 0 240px 0 0 !important" in styles, "desktop content gutter must reserve the right navigation rail")
    require("inset: 102px 18px 18px auto !important" in styles, "navigation sidebar must align to the 18px outer margin")
    require("padding: 17px 0 26px 18px" in styles, "desktop content must keep a single 18px outer gutter and a 14px rail gap")
    require("direction: ltr" in styles, "financial chart surfaces must explicitly remain LTR")
    require("Save Layout" in dictionary and "ذخیره چیدمان" in dictionary, "common toolbar labels must be translated")
    require("Market Structure" in dictionary and "ساختار بازار" in dictionary, "ICT terminology must be translated")
    require("Trade Ideas" in dictionary and "ایده‌های معاملاتی" in dictionary, "trade table navigation must be translated")
    navigation_labels = [
        "Dashboard", "Live Trading", "Advanced Chart", "Market Analysis", "ICT Analysis", "Price Action",
        "Volume Profile", "Market Profile", "Order Flow", "Footprint", "Liquidity Heatmap", "News Intelligence",
        "Economic Calendar", "Market Sentiment", "Strategy Center", "Signal Center", "Backtesting", "Optimization",
        "Paper Trading", "MetaTrader 5", "Trade Journal", "Risk Management", "AI Analyst", "Settings",
    ]
    for item in navigation_labels:
        require(f'"{item}"' in dictionary, f"navigation label is missing from Persian dictionary: {item}")

    # Guard against accidental duplicate translation keys in either dictionary.
    for section in ("const labels:", "const extraLabels:"):
        start = dictionary.index(section)
        end = dictionary.index("\n};", start)
        keys = re.findall(r'^\s*"((?:[^"\\]|\\.)*)"\s*:', dictionary[start:end], re.MULTILINE)
        require(len(keys) == len(set(keys)), f"duplicate keys found in {section}")

    print("Persian RTL contract: PASS (document, shell, localizer, chart LTR boundaries, core copy)")


if __name__ == "__main__":
    main()
