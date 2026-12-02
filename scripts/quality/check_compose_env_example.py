"""Check that the documented local env template covers Compose variables.

This is intentionally a small standard-library check. It does not parse or execute
Compose, read the user's real .env file, or validate secret values.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COMPOSE_FILE = ROOT / "docker-compose.yml"
ENV_EXAMPLE_FILE = ROOT / ".env.example"
ENV_KEY_PATTERN = re.compile(r"^[A-Z][A-Z0-9_]*$")
COMPOSE_VARIABLE_PATTERN = re.compile(r"\$\{([A-Z][A-Z0-9_]*)")
URL_SAFE_PASSWORD_PATTERN = re.compile(r"^[A-Za-z0-9._~-]+$")


def parse_env_example(path: Path) -> tuple[dict[str, str], list[str]]:
    """Read simple KEY=VALUE entries, reporting malformed and duplicate keys."""
    values: dict[str, str] = {}
    errors: list[str] = []

    for line_number, raw_line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if "=" not in line:
            errors.append(f"{path.name}:{line_number}: expected KEY=VALUE")
            continue

        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if not ENV_KEY_PATTERN.fullmatch(key):
            errors.append(f"{path.name}:{line_number}: invalid environment variable name")
            continue
        if key in values:
            errors.append(f"{path.name}:{line_number}: duplicate key {key}")
            continue
        if not value:
            errors.append(f"{path.name}:{line_number}: {key} must have a non-empty example value")
            continue
        values[key] = value

    return values, errors


def validate_compose_environment(compose_text: str, env_values: dict[str, str]) -> list[str]:
    """Return environment-template issues relative to the Compose configuration."""
    errors: list[str] = []
    referenced_keys = set(COMPOSE_VARIABLE_PATTERN.findall(compose_text))
    missing_keys = sorted(referenced_keys - env_values.keys())
    if missing_keys:
        errors.append(".env.example is missing Compose variable(s): " + ", ".join(missing_keys))

    password = env_values.get("POSTGRES_PASSWORD")
    if password and not URL_SAFE_PASSWORD_PATTERN.fullmatch(password):
        errors.append(
            "POSTGRES_PASSWORD example must be URL-safe because docker-compose.yml embeds it in DATABASE_URL"
        )
    return errors


def main() -> int:
    missing_files = [path.name for path in (COMPOSE_FILE, ENV_EXAMPLE_FILE) if not path.is_file()]
    if missing_files:
        print("FAIL: required project file(s) missing: " + ", ".join(missing_files), file=sys.stderr)
        return 1

    env_values, errors = parse_env_example(ENV_EXAMPLE_FILE)
    compose_text = COMPOSE_FILE.read_text(encoding="utf-8")
    errors.extend(validate_compose_environment(compose_text, env_values))

    if errors:
        for error in errors:
            print(f"FAIL: {error}", file=sys.stderr)
        return 1

    print(
        "PASS: .env.example is syntactically valid, covers all variables referenced by Compose, "
        "and uses a URL-safe local password placeholder."
    )
    print("NOTE: this check does not run Docker Compose or validate a real .env file.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
