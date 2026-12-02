"""Unit tests for required Phase 1 scope coverage and release safety rules."""

from __future__ import annotations

import copy
import json
import unittest
from pathlib import Path

from check_phase1_scope import validate_matrix

ROOT = Path(__file__).resolve().parents[2]
MATRIX_PATH = ROOT / "docs/phase-01/feature-matrix.json"
SUMMARY_PATH = ROOT / "docs/phase-01/feature-matrix.md"


class Phase1ScopeValidatorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.payload = json.loads(MATRIX_PATH.read_text(encoding="utf-8"))
        cls.summary = SUMMARY_PATH.read_text(encoding="utf-8")

    def test_current_inventory_passes_contract_and_summary_checks(self) -> None:
        self.assertEqual(validate_matrix(self.payload, self.summary), [])

    def test_duplicate_feature_ids_are_rejected(self) -> None:
        payload = copy.deepcopy(self.payload)
        payload["features"].append(copy.deepcopy(payload["features"][0]))
        errors = validate_matrix(payload, self.summary)
        self.assertTrue(any("duplicate feature id" in error for error in errors))

    def test_missing_owner_is_rejected(self) -> None:
        payload = copy.deepcopy(self.payload)
        del payload["features"][0]["owner"]
        errors = validate_matrix(payload, self.summary)
        self.assertTrue(any("missing required fields: owner" in error for error in errors))

    def test_missing_stale_state_is_rejected(self) -> None:
        payload = copy.deepcopy(self.payload)
        del payload["features"][0]["ui_states"]["stale"]
        errors = validate_matrix(payload, self.summary)
        self.assertTrue(any("ui_states missing: stale" in error for error in errors))

    def test_unknown_status_is_rejected(self) -> None:
        payload = copy.deepcopy(self.payload)
        payload["features"][0]["capability_status"] = "PASS"
        errors = validate_matrix(payload, self.summary)
        self.assertTrue(any("capability_status is invalid" in error for error in errors))

    def test_live_execution_cannot_be_marked_working_or_in_scope(self) -> None:
        payload = copy.deepcopy(self.payload)
        live_feature = next(item for item in payload["features"] if item["id"] == "EXEC-002")
        live_feature["priority"] = "MUST"
        live_feature["capability_status"] = "WORKING"
        errors = validate_matrix(payload, self.summary)
        self.assertTrue(any("EXEC-002 must remain OUT_OF_SCOPE" in error for error in errors))
        self.assertTrue(any("EXEC-002 must remain BLOCKED" in error for error in errors))

    def test_empty_acceptance_criteria_are_rejected(self) -> None:
        payload = copy.deepcopy(self.payload)
        payload["features"][0]["acceptance"] = []
        errors = validate_matrix(payload, self.summary)
        self.assertTrue(any("features[0].acceptance must be a non-empty array" in error for error in errors))

    def test_summary_must_include_every_feature(self) -> None:
        errors = validate_matrix(self.payload, self.summary.replace("`PLAT-001`", "`PLAT-X01`"))
        self.assertTrue(any("human-readable feature matrix omits PLAT-001" in error for error in errors))


if __name__ == "__main__":
    unittest.main()
