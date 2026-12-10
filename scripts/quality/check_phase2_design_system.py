#!/usr/bin/env python3
"""Validate the static design-system contract without requiring npm packages."""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CSS_PATH = ROOT / "apps/web/app/globals.css"
THEME_PROVIDER_PATH = ROOT / "apps/web/components/ThemeProvider.tsx"
WORKBENCH_PATH = ROOT / "apps/web/components/QuantWorkbench.tsx"
DASHBOARD_PATH = ROOT / "apps/web/components/terminal/ExecutiveDashboard.tsx"
DASHBOARD_THEME_PATH = ROOT / "apps/web/components/terminal/TerminalGlassTheme.css"
MARKET_HEADER_PATH = ROOT / "apps/web/components/terminal/TerminalMarketHeader.tsx"
SIDEBAR_PATH = ROOT / "apps/web/components/terminal/TerminalSidebar.tsx"
CHART_PATH = ROOT / "apps/web/components/MarketChart.tsx"
LAYOUT_PATH = ROOT / "apps/web/app/layout.tsx"

REQUIRED = {
    "light theme token scope": (CSS_PATH, 'html[data-theme="light"]'),
    "dark theme token scope": (CSS_PATH, 'html[data-theme="dark"]'),
    "reduced motion support": (CSS_PATH, "prefers-reduced-motion: reduce"),
    "keyboard skip link": (CSS_PATH, ".skip-link:focus"),
    "visible keyboard focus": (CSS_PATH, ":focus-visible"),
    "theme provider persisted preference": (THEME_PROVIDER_PATH, "xauusd-quant-workbench-theme"),
    "theme control uses state callback": (MARKET_HEADER_PATH, "onClick={toggleTheme}"),
    "theme control has pressed state": (MARKET_HEADER_PATH, "aria-pressed={theme === \"light\"}"),
    "reference-led terminal navigation": (SIDEBAR_PATH, 'label: "Dashboard"'),
    "flat reference navigation keeps the pictured modules visible": (SIDEBAR_PATH, 'label: "Liquidity Heatmap"'),
    "executive dashboard is separated from the workbench router": (WORKBENCH_PATH, 'import { ExecutiveDashboard }'),
    "executive dashboard has a chart-centric two-column interior": (DASHBOARD_PATH, 'className="qt-exec-center"'),
    "dashboard reference geometry is dimensioned in the shared terminal theme": (DASHBOARD_THEME_PATH, 'grid-template-columns: 302px minmax(0,1fr)'),
    "chart responds to theme changes": (CHART_PATH, 'attributeFilter: ["data-theme"]'),
    "main content skip target": (WORKBENCH_PATH, 'id="main-content"'),
    "theme provider wired at application root": (LAYOUT_PATH, "<ThemeProvider><PersianLocalizationBridge>{children}</PersianLocalizationBridge></ThemeProvider>"),
}


def _contrast_ratio(first: str, second: str) -> float:
    def luminance(color: str) -> float:
        normalized = color.removeprefix("#")
        if len(normalized) != 6:
            raise ValueError(f"expected six-digit hex color, got {color!r}")
        channels = [int(normalized[index:index + 2], 16) / 255 for index in (0, 2, 4)]
        linear = [value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in channels]
        return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]

    light, dark = sorted((luminance(first), luminance(second)), reverse=True)
    return (light + 0.05) / (dark + 0.05)


def _extract_tokens(block: str) -> dict[str, str]:
    return dict(re.findall(r"(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})", block))


def main() -> int:
    errors: list[str] = []
    contents: dict[Path, str] = {}
    for label, (path, marker) in REQUIRED.items():
        if path not in contents:
            contents[path] = path.read_text(encoding="utf-8") if path.is_file() else ""
        if marker not in contents[path]:
            errors.append(f"missing {label}: {path.relative_to(ROOT)} must contain {marker!r}")

    css = contents.get(CSS_PATH, "")
    light_block = re.search(r'html\[data-theme="light"\]\s*\{([^}]*)\}', css, flags=re.S)
    if not light_block:
        errors.append("light theme root token block not found")
    else:
        for token in ("--bg", "--panel", "--line", "--text", "--muted", "--accent", "color-scheme"):
            if token not in light_block.group(1):
                errors.append(f"light theme root token block is missing {token}")

    # Validate semantic text tokens against both primary surfaces using WCAG contrast math.
    dark_match = re.search(r':root,\s*html\[data-theme="dark"\]\s*\{([^}]*)\}', css, flags=re.S)
    theme_blocks = {
        "dark": _extract_tokens(dark_match.group(1)) if dark_match else {},
        "light": _extract_tokens(light_block.group(1)) if light_block else {},
    }
    for theme_name, tokens in theme_blocks.items():
        for text_token in ("--text", "--muted", "--muted-2"):
            text_color = tokens.get(text_token)
            if not text_color:
                errors.append(f"{theme_name} theme is missing color token {text_token}")
                continue
            for surface_token in ("--bg", "--panel"):
                surface_color = tokens.get(surface_token)
                if not surface_color:
                    errors.append(f"{theme_name} theme is missing surface token {surface_token}")
                    continue
                ratio = _contrast_ratio(text_color, surface_color)
                if ratio < 4.5:
                    errors.append(f"{theme_name} {text_token} contrast on {surface_token} is {ratio:.2f}:1 (requires >= 4.5:1)")

    # The source contract intentionally rejects any live-order implementation in the UI.
    workbench = contents.get(WORKBENCH_PATH, "")
    if "order_send(" in workbench:
        errors.append("UI component must not call order_send directly")

    if errors:
        print("Phase 2 design-system check: FAIL")
        for error in errors:
            print(f"- {error}")
        return 1

    print(f"Phase 2 design-system check: PASS ({len(REQUIRED)} required contracts + light-token + semantic contrast contracts)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
