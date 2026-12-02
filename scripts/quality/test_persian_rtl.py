from __future__ import annotations

import unittest

from check_persian_rtl import ROOT, DICTIONARY, HEADER, LAYOUT, LOCALIZER, STYLES, WORKBENCH


class PersianRtlContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.layout = LAYOUT.read_text(encoding="utf-8")
        cls.workbench = WORKBENCH.read_text(encoding="utf-8")
        cls.header = HEADER.read_text(encoding="utf-8")
        cls.styles = STYLES.read_text(encoding="utf-8")
        cls.localizer = LOCALIZER.read_text(encoding="utf-8")
        cls.dictionary = DICTIONARY.read_text(encoding="utf-8")

    def test_document_and_shell_are_rtl(self) -> None:
        self.assertIn('<html lang="fa" dir="rtl">', self.layout)
        self.assertIn('className="app-frame reference-terminal" dir="rtl"', self.workbench)
        self.assertIn('id="main-content" dir="rtl"', self.workbench)

    def test_global_bridge_handles_dynamic_content(self) -> None:
        self.assertIn("PersianLocalizationBridge", self.layout)
        self.assertIn("MutationObserver", self.localizer)
        self.assertIn("faLabel", self.localizer)
        self.assertIn("translatedTextValues", self.localizer)
        self.assertIn("translatedAttributeValues", self.localizer)

    def test_chart_surfaces_are_excluded_from_translation(self) -> None:
        for selector in (".ict-chart-panel", ".reference-chart-panel", ".chart-shell", ".ma-chart", ".ma-mini-chart", ".ma-sparkline", ".ma-profile-plot", ".qd-chart-svg-wrap", "canvas", "svg"):
            self.assertIn(selector, self.localizer)
        self.assertIn("direction: ltr", self.styles)
        self.assertIn(".reference-terminal { direction: rtl; }", self.styles)

    def test_navigation_and_header_move_to_rtl_side(self) -> None:
        self.assertIn('className="terminal-market-header" dir="rtl"', self.header)
        self.assertIn("inset: 102px 18px 18px auto !important", self.styles)
        self.assertIn("margin: 0 240px 0 0 !important", self.styles)
        self.assertIn("padding: 17px 0 26px 18px", self.styles)

    def test_all_primary_navigation_items_have_persian_labels(self) -> None:
        navigation = (
            "Dashboard", "Live Trading", "Advanced Chart", "Market Analysis", "ICT Analysis", "Price Action",
            "Volume Profile", "Market Profile", "Order Flow", "Footprint", "Liquidity Heatmap", "News Intelligence",
            "Economic Calendar", "Market Sentiment", "Strategy Center", "Signal Center", "Backtesting", "Optimization",
            "Paper Trading", "MetaTrader 5", "Trade Journal", "Risk Management", "AI Analyst", "Settings",
        )
        for item in navigation:
            with self.subTest(item=item):
                self.assertIn(f'"{item}"', self.dictionary)

    def test_dictionary_covers_main_application_sections(self) -> None:
        for source, target in (
            ("Market Analysis", "تحلیل بازار"),
            ("ICT Analysis", "تحلیل ICT"),
            ("Market Structure", "ساختار بازار"),
            ("Trade Ideas", "ایده‌های معاملاتی"),
            ("Save Layout", "ذخیره چیدمان"),
        ):
            self.assertIn(f'"{source}"', self.dictionary)
            self.assertIn(target, self.dictionary)


    def test_glass_layout_uses_consistent_spacing_and_elevation_tokens(self) -> None:
        for token in ("--qt-radius-sm", "--qt-radius-md", "--qt-radius-lg", "--qt-shadow-shell", "--qt-shadow-panel", "--qt-shadow-card", "--qt-shadow-floating", "--qt-glass-surface"):
            with self.subTest(token=token):
                self.assertIn(token, self.styles)
        self.assertIn("gap: 1px", self.styles)
        self.assertIn("margin-top: 10px", self.styles)
        self.assertIn("backdrop-filter: blur(22px) saturate(138%)", self.styles)

    def test_desktop_shell_keeps_outer_margin_and_sidebar_gutter_separate(self) -> None:
        self.assertIn("right: 18px !important", self.styles)
        self.assertIn("width: 208px", self.styles)
        self.assertIn("padding: 17px 0 26px 18px", self.styles)
        self.assertIn("margin: 0 88px 0 0 !important; padding: 12px 0 22px 12px", self.styles)
        self.assertIn("margin: 0 82px 0 0 !important; padding: 12px 0 22px 10px", self.styles)


if __name__ == "__main__":
    unittest.main()
