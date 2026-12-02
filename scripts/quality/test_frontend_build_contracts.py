from __future__ import annotations

import importlib.util
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
CHECKER = ROOT / "scripts/quality/check_frontend_build_contracts.py"
SPEC = importlib.util.spec_from_file_location("check_frontend_build_contracts", CHECKER)
MODULE = importlib.util.module_from_spec(SPEC)
assert SPEC and SPEC.loader
SPEC.loader.exec_module(MODULE)


class FrontendBuildContractTests(unittest.TestCase):
    def test_current_frontend_build_contracts_pass(self) -> None:
        self.assertEqual(MODULE.main(), 0)


if __name__ == "__main__":
    unittest.main()
