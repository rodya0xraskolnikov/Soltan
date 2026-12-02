"""Export the API's OpenAPI and StrategySpec schemas as reviewable snapshots."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
API_DIR = ROOT / "services" / "api"
CONTRACT_DIR = ROOT / "packages" / "contracts"

sys.path.insert(0, str(API_DIR))

from app.domain.strategy import ExecutionModel, StrategySpec  # noqa: E402
from app.main import app  # noqa: E402


def _canonical_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, indent=2, sort_keys=True) + "\n"


def _artifacts() -> dict[Path, str]:
    openapi = app.openapi()
    strategy_schema = StrategySpec.model_json_schema()
    execution_schema = ExecutionModel.model_json_schema()
    return {
        CONTRACT_DIR / "openapi.v1.json": _canonical_json(openapi),
        CONTRACT_DIR / "strategy-spec.v1.schema.json": _canonical_json(strategy_schema),
        CONTRACT_DIR / "execution-model.v1.schema.json": _canonical_json(execution_schema),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="Fail if committed contract snapshots differ from current source schemas.",
    )
    args = parser.parse_args()
    mismatches: list[str] = []

    for path, expected in _artifacts().items():
        if args.check:
            if not path.is_file() or path.read_text(encoding="utf-8") != expected:
                mismatches.append(path.relative_to(ROOT).as_posix())
        else:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(expected, encoding="utf-8")
            print(f"Wrote {path.relative_to(ROOT)}")

    if mismatches:
        print("Contract snapshots are stale:")
        for mismatch in mismatches:
            print(f"  - {mismatch}")
        print("Run: PYTHONPATH=services/api python scripts/export_contracts.py")
        return 1
    if args.check:
        print("Contract snapshots are up to date.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
