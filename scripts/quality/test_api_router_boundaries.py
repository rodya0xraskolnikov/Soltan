"""Automated regression tests for domain-based API route ownership."""
from __future__ import annotations

import unittest

from check_api_router_boundaries import EXPECTED_ROUTES, route_functions, APP


class ApiRouterBoundaryTests(unittest.TestCase):
    def test_every_domain_router_owns_only_its_declared_routes(self) -> None:
        for file_name, expected in EXPECTED_ROUTES.items():
            with self.subTest(router=file_name):
                self.assertEqual(route_functions(APP / "routes" / file_name), expected)

    def test_api_module_remains_a_small_composition_facade(self) -> None:
        source = (APP / "api.py").read_text(encoding="utf-8")
        self.assertLessEqual(len(source.splitlines()), 80)
        self.assertIn("include_router", source)

    def test_route_modules_do_not_change_api_version_prefix(self) -> None:
        source = (APP / "api.py").read_text(encoding="utf-8")
        self.assertIn('APIRouter(prefix="/api/v1")', source)
        operations = (APP / "routes" / "operations.py").read_text(encoding="utf-8")
        self.assertIn('APIRouter(prefix="/api/v1", tags=["operations-public"])', operations)


if __name__ == "__main__":
    unittest.main()
