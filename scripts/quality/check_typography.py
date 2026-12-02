from __future__ import annotations

import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
PACKAGE_PATH = ROOT / "apps/web/package.json"
LAYOUT_PATH = ROOT / "apps/web/app/layout.tsx"
STYLES_PATH = ROOT / "apps/web/app/globals.css"
CHART_PATH = ROOT / "apps/web/components/MarketChart.tsx"
NOTICES_PATH = ROOT / "apps/web/THIRD_PARTY_NOTICES.md"
OPEN_SOURCE_PATH = ROOT / "apps/web/app/open-source/page.tsx"
EXPECTED_FONT_PACKAGE = "@fontsource-variable/vazirmatn"
EXPECTED_FONT_VERSION = "5.3.0"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit(f"Typography contract failed: {message}")


def main() -> None:
    package = json.loads(PACKAGE_PATH.read_text(encoding="utf-8"))
    layout = LAYOUT_PATH.read_text(encoding="utf-8")
    styles = STYLES_PATH.read_text(encoding="utf-8")
    chart = CHART_PATH.read_text(encoding="utf-8")
    notices = NOTICES_PATH.read_text(encoding="utf-8")
    open_source = OPEN_SOURCE_PATH.read_text(encoding="utf-8")

    require(
        package.get("dependencies", {}).get(EXPECTED_FONT_PACKAGE)
        == EXPECTED_FONT_VERSION,
        f"{EXPECTED_FONT_PACKAGE} must be pinned to {EXPECTED_FONT_VERSION}",
    )
    require(
        f'import "{EXPECTED_FONT_PACKAGE}";' in layout,
        "the root layout must import the self-hosted font package",
    )
    require(
        '--font-sans: "Vazirmatn Variable", Vazirmatn, sans-serif;' in styles,
        "Tailwind's sans token must use Vazirmatn Variable",
    )
    require(
        '--font-ui: "Vazirmatn Variable", Vazirmatn, sans-serif;' in styles,
        "the shared UI font token must use Vazirmatn Variable",
    )
    require(
        "font-family: var(--font-ui);" in styles,
        "the root UI must consume the shared font token",
    )
    legacy_font = re.compile(r"\b(?:Arial|Tahoma)\b", re.IGNORECASE)
    require(not legacy_font.search(styles), "global CSS still contains an unsupported legacy UI font")
    require(not legacy_font.search(chart), "chart options still contain an unsupported legacy UI font")
    require(
        "fontFamily:" in chart and "Inter" in chart,
        "the chart canvas must use the Inter-first trading-terminal typography",
    )
    require(
        'font: 400 14px/1 Inter' in styles and 'font: 700 30px/1 Inter' in styles,
        "the reference trading terminal must implement the specified menu and market-price type scale",
    )
    require("SIL Open Font License" in notices, "font license notice is missing")
    require("Vazirmatn Variable" in open_source, "in-app font attribution is missing")
    require(
        'font-family: Consolas, "Cascadia Code", monospace;' in styles,
        "technical code should retain a readable monospace face",
    )
    print("Typography contract: PASS (global Persian font, Inter-first terminal, chart and license notice)")


if __name__ == "__main__":
    main()
