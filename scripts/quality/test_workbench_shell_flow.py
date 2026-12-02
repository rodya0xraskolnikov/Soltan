from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[2]
CSS = (ROOT / "apps/web/app/globals.css").read_text(encoding="utf-8")
WORKBENCH = (ROOT / "apps/web/components/QuantWorkbench.tsx").read_text(encoding="utf-8")


def blocks(selector: str) -> list[str]:
    escaped = re.escape(selector)
    return re.findall(rf"{escaped}\s*\{{([^{{}}]*)\}}", CSS, flags=re.S)


class WorkbenchShellFlowTests(unittest.TestCase):
    def test_brand_and_sidebar_are_out_of_normal_document_flow(self) -> None:
        brand = blocks(".reference-terminal .reference-top-brand")
        sidebar = blocks(".reference-terminal .terminal-sidebar")
        self.assertTrue(any(re.search(r"\bposition\s*:\s*fixed\b", block) for block in brand))
        self.assertTrue(any(re.search(r"\bposition\s*:\s*fixed\b", block) for block in sidebar))
        self.assertIsNone(re.search(
            r"\.reference-terminal\s+\.reference-top-brand\s*,\s*"
            r"\.reference-terminal\s+\.terminal-market-header\s*,\s*"
            r"\.reference-terminal\s+\.terminal-sidebar\s*\{[^}]*position\s*:\s*relative",
            CSS,
            flags=re.S,
        ))

    def test_only_market_header_uses_relative_position_for_its_edge_highlight(self) -> None:
        header = blocks(".reference-terminal .terminal-market-header")
        self.assertTrue(any(re.search(r"\bposition\s*:\s*relative\b", block) for block in header))

    def test_desktop_sidebar_is_aligned_below_brand_and_has_fixed_rail_geometry(self) -> None:
        brand = blocks(".reference-terminal .reference-top-brand")
        sidebar = blocks(".reference-terminal .terminal-sidebar")
        self.assertTrue(any("top: 17px" in block and "width: 208px" in block and "height: 74px" in block for block in brand))
        self.assertTrue(any("inset: 102px 18px 18px auto" in block and "width: 208px" in block for block in sidebar))

    def test_responsive_breakpoints_keep_navigation_fixed_or_hide_it_on_mobile(self) -> None:
        self.assertIn("@media (max-width: 1439px) and (min-width: 1200px)", CSS)
        self.assertIn("@media (max-width: 1199px) and (min-width: 768px)", CSS)
        self.assertRegex(
            CSS,
            r"@media\s*\(max-width:\s*767px\)[\s\S]*?\.reference-terminal\s+\.terminal-sidebar\s*\{[^}]*display:\s*none",
        )

    def test_every_real_page_renders_inside_the_single_main_area(self) -> None:
        self.assertIn('<main className="main-area">', WORKBENCH)
        for page in ("dashboard", "live-trading", "market-analysis", "ict-analysis", "price-action"):
            self.assertIn(f'activePage === "{page}"', WORKBENCH)
        self.assertIn('className={`page-content reference-page-content', WORKBENCH)


if __name__ == "__main__":
    unittest.main(verbosity=2)
