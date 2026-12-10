"""Unit test wrapper for Executive Dashboard acceptance checks."""
import sys
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
from check_reference_dashboard import main

class ReferenceDashboardTests(unittest.TestCase):
    def test_executive_dashboard_contracts(self) -> None:
        self.assertEqual(main(), 0)

if __name__ == "__main__":
    unittest.main()
