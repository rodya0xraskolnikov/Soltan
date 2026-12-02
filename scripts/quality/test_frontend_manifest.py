"""Unit tests for frontend dependency reproducibility checks."""
from __future__ import annotations

import json
import unittest
from pathlib import Path
from unittest.mock import patch

from check_frontend_manifest import check_root_lock_consistency, validate


class FrontendManifestTests(unittest.TestCase):
    def test_committed_manifest_is_consistent(self) -> None:
        self.assertEqual(validate(), [])

    def test_rejects_missing_lockfile(self) -> None:
        with patch("check_frontend_manifest.WEB_LOCK", Path("/missing/package-lock.json")):
            errors = validate()
        self.assertTrue(any("No such file" in error for error in errors))

    def test_rejects_orphan_root_lockfile(self) -> None:
        errors = check_root_lock_consistency(has_package=False, has_lock=True)
        self.assertEqual(len(errors), 1)
        self.assertIn("orphan", errors[0])

    def test_rejects_root_package_without_lockfile(self) -> None:
        errors = check_root_lock_consistency(has_package=True, has_lock=False)
        self.assertEqual(len(errors), 1)
        self.assertIn("missing", errors[0])

    def test_lockfile_root_dependencies_match_manifest(self) -> None:
        package = json.loads(Path("apps/web/package.json").read_text(encoding="utf-8"))
        lock = json.loads(Path("apps/web/package-lock.json").read_text(encoding="utf-8"))
        self.assertEqual(package["dependencies"], lock["packages"][""]["dependencies"])
        self.assertEqual(package["devDependencies"], lock["packages"][""]["devDependencies"])


if __name__ == "__main__":
    unittest.main()
