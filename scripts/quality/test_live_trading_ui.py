"""Unit test wrapper for Live Trading UI acceptance checks."""
import unittest
from check_live_trading_ui import main


class LiveTradingUITests(unittest.TestCase):
    def test_live_trading_contracts(self) -> None:
        self.assertEqual(main(), 0)


if __name__ == "__main__":
    unittest.main()
