#!/usr/bin/env python3
"""Validate the committed frontend manifest and lockfile as one reproducible unit."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
WEB_PACKAGE = ROOT / "apps" / "web" / "package.json"
WEB_LOCK = ROOT / "apps" / "web" / "package-lock.json"
ROOT_PACKAGE = ROOT / "package.json"
ROOT_LOCK = ROOT / "package-lock.json"
NVMRC = ROOT / ".nvmrc"
PYTHON_VERSION = ROOT / ".python-version"
API_PYPROJECT = ROOT / "services" / "api" / "pyproject.toml"
AGENT_PYPROJECT = ROOT / "services" / "mt5-agent" / "pyproject.toml"


def _read_json(path: Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise ValueError(f"{path.relative_to(ROOT)} must contain a JSON object")
    return payload


def validate() -> list[str]:
    errors: list[str] = []
    try:
        package = _read_json(WEB_PACKAGE)
        lock = _read_json(WEB_LOCK)
        lock_root = lock.get("packages", {}).get("")
        if not isinstance(lock_root, dict):
            errors.append("apps/web/package-lock.json must contain the root package entry")
            lock_root = {}

        for field in ("name", "version"):
            if package.get(field) != lock.get(field):
                errors.append(
                    f"frontend package {field} does not match package-lock top-level metadata"
                )
            if package.get(field) != lock_root.get(field):
                errors.append(f"frontend package {field} does not match package-lock root entry")

        for field in ("dependencies", "devDependencies", "optionalDependencies"):
            expected = package.get(field, {})
            actual = lock_root.get(field, {})
            if expected != actual:
                errors.append(f"frontend {field} differ from the committed lockfile root entry")

        engines = package.get("engines", {})
        if not isinstance(engines, dict):
            errors.append("frontend package engines must be an object")
            engines = {}
        node_range = str(engines.get("node", ""))
        npm_range = str(engines.get("npm", ""))
        if not node_range or not re.search(r"(?:\^|>=)22", node_range):
            errors.append("frontend Node.js engine must explicitly require Node 22 or newer")
        if not npm_range or not re.search(r"(?:\^|>=)10", npm_range):
            errors.append("frontend npm engine must explicitly require npm 10 or newer")
        if lock_root.get("engines") != engines:
            errors.append("frontend engines differ from the package-lock root entry")

        node_major = NVMRC.read_text(encoding="utf-8").strip()
        if node_major != "22":
            errors.append(".nvmrc must pin the supported Node.js major version 22")

        python_version = PYTHON_VERSION.read_text(encoding="utf-8").strip()
        if python_version != "3.13":
            errors.append(".python-version must pin the supported Python minor version 3.13")

        for path in (API_PYPROJECT, AGENT_PYPROJECT):
            content = path.read_text(encoding="utf-8")
            if 'requires-python = ">=3.13,<3.14"' not in content:
                errors.append(
                    f"{path.relative_to(ROOT)} must constrain Python to the 3.13 minor series"
                )

        errors.extend(check_root_lock_consistency(ROOT_PACKAGE.exists(), ROOT_LOCK.exists()))
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        errors.append(str(exc))
    return errors


def check_root_lock_consistency(has_package: bool, has_lock: bool) -> list[str]:
    """Require root package metadata to be paired; disallow stray lockfiles."""
    if has_package and not has_lock:
        return ["root package.json exists but root package-lock.json is missing"]
    if not has_package and has_lock:
        return ["orphan root package-lock.json exists without a root package.json"]
    return []


def main() -> int:
    errors = validate()
    if errors:
        print("FRONTEND MANIFEST CHECK: FAIL")
        for error in errors:
            print(f"- {error}")
        return 1
    print(
        "FRONTEND MANIFEST CHECK: PASS — package.json/lockfile, Node 22, npm 10 and Python 3.13 aligned."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
