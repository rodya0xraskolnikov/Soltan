from __future__ import annotations

import os
import sqlite3
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path


def test_strategy_versions_are_database_append_only_after_migrations(tmp_path: Path) -> None:
    project_root = Path(__file__).resolve().parents[3]
    database_path = tmp_path / "strategy-version-migrations.db"
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{database_path.as_posix()}"
    env["APP_ENV"] = "test"
    env["PYTHONPATH"] = os.pathsep.join(
        [str(project_root / "services" / "api"), str(project_root / "services" / "mt5-agent")]
    )

    result = subprocess.run(
        [sys.executable, "-m", "alembic", "-c", "services/api/alembic.ini", "upgrade", "head"],
        cwd=project_root,
        env=env,
        capture_output=True,
        text=True,
        timeout=45,
        check=False,
    )
    assert result.returncode == 0, f"Alembic upgrade failed:\n{result.stdout}\n{result.stderr}"

    now = datetime.now(UTC).isoformat()
    with sqlite3.connect(database_path) as connection:
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute(
            "INSERT INTO users(id, username, password_hash, role, is_active, created_at, updated_at, last_login_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, NULL)",
            ("owner-id", "migration-owner", "test-hash", "owner", 1, now, now),
        )
        connection.execute(
            "INSERT INTO strategy_definitions(id, created_by_user_id, name, created_at, updated_at) "
            "VALUES (?, ?, ?, ?, ?)",
            ("strategy-id", "owner-id", "Migration strategy", now, now),
        )
        connection.execute(
            "INSERT INTO strategy_versions(id, strategy_id, version_number, strategy_hash, strategy_spec, created_by_user_id, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("version-id", "strategy-id", 1, "a" * 64, "{}", "owner-id", now),
        )
        connection.commit()

        mutations = [
            "UPDATE strategy_versions SET strategy_hash='b' WHERE id='version-id'",
            "DELETE FROM strategy_versions WHERE id='version-id'",
            "DELETE FROM strategy_definitions WHERE id='strategy-id'",
        ]
        for statement in mutations:
            try:
                connection.execute(statement)
                connection.commit()
            except sqlite3.IntegrityError:
                connection.rollback()
            else:
                raise AssertionError(f"Database accepted forbidden StrategyVersion mutation: {statement}")
