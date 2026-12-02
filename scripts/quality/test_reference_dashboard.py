"""Unit test wrapper for screenshot-led dashboard acceptance checks."""
import unittest
from check_reference_dashboard import main

class ReferenceDashboardTests(unittest.TestCase):
    def test_reference_dashboard_contracts(self) -> None:
        self.assertEqual(main(), 0)

if __name__ == "__main__":
    unittest.main()
