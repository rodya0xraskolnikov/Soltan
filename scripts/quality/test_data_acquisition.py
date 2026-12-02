from __future__ import annotations

import unittest

from check_data_acquisition import checks


class DataAcquisitionAcceptanceTests(unittest.TestCase):
    def test_tick_pipeline_obeys_phase_two_safety_contracts(self) -> None:
        self.assertEqual(checks(), [])


if __name__ == "__main__":
    unittest.main()
