"""Validate the Phase 1 feature inventory and its required delivery contracts."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
MATRIX_PATH = ROOT / "docs/phase-01/feature-matrix.json"
SUMMARY_PATH = ROOT / "docs/phase-01/feature-matrix.md"
REQUIRED_UI_STATES = {"loading", "empty", "error", "stale", "disabled"}
VALID_STATUSES = {
    "WORKING",
    "DESIGNED_ONLY",
    "DISABLED_DATA_UNAVAILABLE",
    "BLOCKED",
}
VALID_PRIORITIES = {"MUST", "SHOULD", "LATER", "OUT_OF_SCOPE"}
VALID_RELEASES = {
    "MVP_CORE",
    "RELEASE_V1",
    "DEMO_RELEASE_V1",
    "CONDITIONAL",
    "POST_V1",
    "LIVE_POST_V1",
}
REQUIRED_FEATURE_FIELDS = {
    "id",
    "name",
    "priority",
    "release",
    "capability_status",
    "status_meaning",
    "owner",
    "phase",
    "inputs",
    "output",
    "evidence",
    "refs",
    "tests",
    "acceptance",
    "note",
    "ui_states",
}
REQUIRED_LIST_FIELDS = {"inputs", "refs", "tests", "acceptance"}
FEATURE_ID_PATTERN = re.compile(r"^[A-Z]+-\d{3}$")


def _is_non_empty_text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def validate_matrix(payload: Any, summary_markdown: str | None = None) -> list[str]:
    """Return all schema and policy violations found in a feature matrix."""
    errors: list[str] = []
    if not isinstance(payload, dict):
        return ["top-level JSON value must be an object"]

    for field in ("schema_version", "title", "updated_on"):
        if not _is_non_empty_text(payload.get(field)):
            errors.append(f"top-level field {field!r} must be a non-empty string")

    features = payload.get("features")
    if not isinstance(features, list) or not features:
        errors.append("features must be a non-empty array")
        return errors

    ids: set[str] = set()
    for index, feature in enumerate(features):
        location = f"features[{index}]"
        if not isinstance(feature, dict):
            errors.append(f"{location} must be an object")
            continue

        missing = REQUIRED_FEATURE_FIELDS - feature.keys()
        if missing:
            errors.append(f"{location} missing required fields: {', '.join(sorted(missing))}")

        feature_id = feature.get("id")
        if not _is_non_empty_text(feature_id):
            errors.append(f"{location}.id must be a non-empty string")
        else:
            if not FEATURE_ID_PATTERN.fullmatch(feature_id):
                errors.append(f"{location}.id has invalid format: {feature_id!r}")
            if feature_id in ids:
                errors.append(f"duplicate feature id: {feature_id}")
            ids.add(feature_id)

        for field in ("name", "owner", "phase", "output", "evidence", "status_meaning", "note"):
            if field in feature and not _is_non_empty_text(feature[field]):
                errors.append(f"{location}.{field} must be a non-empty string")

        if feature.get("priority") not in VALID_PRIORITIES:
            errors.append(f"{location}.priority is invalid: {feature.get('priority')!r}")
        if feature.get("release") not in VALID_RELEASES:
            errors.append(f"{location}.release is invalid: {feature.get('release')!r}")
        if feature.get("capability_status") not in VALID_STATUSES:
            errors.append(
                f"{location}.capability_status is invalid: {feature.get('capability_status')!r}"
            )

        for field in REQUIRED_LIST_FIELDS:
            values = feature.get(field)
            if not isinstance(values, list) or not values:
                errors.append(f"{location}.{field} must be a non-empty array")
            elif any(not _is_non_empty_text(value) for value in values):
                errors.append(f"{location}.{field} must contain only non-empty strings")

        states = feature.get("ui_states")
        if not isinstance(states, dict):
            errors.append(f"{location}.ui_states must be an object")
        else:
            missing_states = REQUIRED_UI_STATES - states.keys()
            if missing_states:
                errors.append(
                    f"{location}.ui_states missing: {', '.join(sorted(missing_states))}"
                )
            for state_name, state_description in states.items():
                if not _is_non_empty_text(state_description):
                    errors.append(f"{location}.ui_states.{state_name} must be non-empty")

        if feature.get("release") == "LIVE_POST_V1":
            if feature.get("capability_status") == "WORKING":
                errors.append(f"{location}: LIVE_POST_V1 cannot be reported as WORKING")

        if feature_id == "EXEC-002":
            if feature.get("priority") != "OUT_OF_SCOPE":
                errors.append("EXEC-002 must remain OUT_OF_SCOPE in this roadmap")
            if feature.get("capability_status") != "BLOCKED":
                errors.append("EXEC-002 must remain BLOCKED until a separately approved phase")
            if feature.get("release") != "LIVE_POST_V1":
                errors.append("EXEC-002 must target LIVE_POST_V1")

        if feature.get("capability_status") == "DISABLED_DATA_UNAVAILABLE":
            searchable = " ".join(
                str(feature.get(field, "")) for field in ("inputs", "evidence", "note", "acceptance")
            ).lower()
            if not any(token in searchable for token in ("data", "داده", "provider", "feed", "منبع")):
                errors.append(
                    f"{location}: DISABLED_DATA_UNAVAILABLE needs an explicit data/source dependency"
                )

    if len(ids) != len(features):
        # Duplicate IDs are reported above; this summary keeps the inventory count explicit.
        errors.append(f"feature IDs must be unique ({len(ids)} unique for {len(features)} rows)")

    if summary_markdown is not None:
        for feature_id in sorted(ids):
            if f"`{feature_id}`" not in summary_markdown:
                errors.append(f"human-readable feature matrix omits {feature_id}")

    return errors


def main() -> int:
    try:
        payload = json.loads(MATRIX_PATH.read_text(encoding="utf-8"))
        summary = SUMMARY_PATH.read_text(encoding="utf-8")
    except (OSError, json.JSONDecodeError) as exc:
        print(f"PHASE-1 SCOPE CHECK: FAIL — {exc}", file=sys.stderr)
        return 1

    errors = validate_matrix(payload, summary)
    if errors:
        print("PHASE-1 SCOPE CHECK: FAIL")
        for error in errors:
            print(f"- {error}")
        return 1

    print(
        "PHASE-1 SCOPE CHECK: PASS — "
        f"{len(payload['features'])} features; owner/data/contract/states/tests/DoD validated."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
