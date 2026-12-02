"""Unit-test wrapper for the ICT Analysis page contracts."""
import unittest
from check_ict_analysis import main


class ICTAnalysisTests(unittest.TestCase):
    def test_ict_analysis_contracts(self) -> None:
        self.assertEqual(main(), 0)


if __name__ == "__main__":
    unittest.main()
