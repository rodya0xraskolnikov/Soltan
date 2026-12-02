"""Unit tests for the Compose environment-template parser."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from check_compose_env_example import parse_env_example, validate_compose_environment


class ParseEnvExampleTests(unittest.TestCase):
    def test_parses_comments_blank_lines_and_values_with_equals(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / ".env.example"
            path.write_text(
                "# local values\n\nAPP_ENV=development\nTOKEN=left=right\n",
                encoding="utf-8",
            )

            values, errors = parse_env_example(path)

        self.assertEqual(values, {"APP_ENV": "development", "TOKEN": "left=right"})
        self.assertEqual(errors, [])

    def test_reports_malformed_duplicate_and_empty_entries(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / ".env.example"
            path.write_text(
                "not-an-assignment\nAPP_ENV=development\nAPP_ENV=test\nEMPTY=\n",
                encoding="utf-8",
            )

            values, errors = parse_env_example(path)

        self.assertEqual(values, {"APP_ENV": "development"})
        self.assertEqual(len(errors), 3)
        self.assertIn("expected KEY=VALUE", errors[0])
        self.assertIn("duplicate key APP_ENV", errors[1])
        self.assertIn("EMPTY must have a non-empty example value", errors[2])

    def test_rejects_invalid_environment_variable_names(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            path = Path(temporary_directory) / ".env.example"
            path.write_text("lowercase=value\n1STARTS_WITH_NUMBER=value\n", encoding="utf-8")

            values, errors = parse_env_example(path)

        self.assertEqual(values, {})
        self.assertEqual(len(errors), 2)
        self.assertTrue(all("invalid environment variable name" in error for error in errors))

    def test_detects_missing_compose_variables(self) -> None:
        errors = validate_compose_environment("image: example\nenv: ${REQUIRED_VALUE}", {})

        self.assertEqual(len(errors), 1)
        self.assertIn("REQUIRED_VALUE", errors[0])

    def test_rejects_unsafe_database_password_example(self) -> None:
        errors = validate_compose_environment(
            "DATABASE_URL=postgresql://user:${POSTGRES_PASSWORD}@db/app",
            {"POSTGRES_PASSWORD": "contains@reserved/characters"},
        )

        self.assertEqual(len(errors), 1)
        self.assertIn("must be URL-safe", errors[0])


if __name__ == "__main__":
    unittest.main()
