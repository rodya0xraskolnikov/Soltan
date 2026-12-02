"""Regression tests for the Phase 2 design-system source contract."""

from __future__ import annotations

import unittest
from check_phase2_design_system import REQUIRED, ROOT, _contrast_ratio, main


class Phase2DesignSystemTests(unittest.TestCase):
    def test_all_required_design_contracts_are_present(self) -> None:
        self.assertEqual(main(), 0)

    def test_light_and_dark_tokens_are_declared(self) -> None:
        css = (ROOT / "apps/web/app/globals.css").read_text(encoding="utf-8")
        self.assertIn('html[data-theme="dark"]', css)
        self.assertIn('html[data-theme="light"]', css)
        self.assertIn("--text-strong", css)
        self.assertIn("--surface-input", css)

    def test_theme_toggle_is_accessible_and_stateful(self) -> None:
        source = (ROOT / "apps/web/components/terminal/TerminalMarketHeader.tsx").read_text(encoding="utf-8")
        self.assertIn("aria-pressed={theme === \"light\"}", source)
        self.assertIn("aria-label={`Switch to", source)
        self.assertIn("onClick={toggleTheme}", source)

    def test_chart_observers_are_disconnected_on_cleanup(self) -> None:
        source = (ROOT / "apps/web/components/MarketChart.tsx").read_text(encoding="utf-8")
        self.assertGreaterEqual(source.count("themeObserver.disconnect()"), 1)
        self.assertIn("themeObserver.observe(document.documentElement", source)

    def test_phase2_inventory_has_no_duplicate_required_contracts(self) -> None:
        markers = [(path, marker) for path, marker in REQUIRED.values()]
        self.assertEqual(len(markers), len(set(markers)))

    def test_wcag_contrast_helper_matches_known_reference_pair(self) -> None:
        self.assertAlmostEqual(_contrast_ratio("#000000", "#ffffff"), 21.0, places=2)


if __name__ == "__main__":
    unittest.main()
