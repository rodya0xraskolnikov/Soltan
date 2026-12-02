"""Enforce append-only immutable StrategySpec versions at database level.

Revision ID: 0006_immutable_strategy_versions
Revises: 0005_strategy_versioning
Create Date: 2026-10-27
"""
from alembic import op

revision = "0006_immutable_strategy_versions"
down_revision = "0005_strategy_versioning"
branch_labels = None
depends_on = None


def upgrade() -> None:
    dialect = op.get_bind().dialect.name
    if dialect == "sqlite":
        op.execute(
            """CREATE TRIGGER strategy_versions_no_update
            BEFORE UPDATE ON strategy_versions
            BEGIN
                SELECT RAISE(ABORT, 'strategy_versions is immutable');
            END"""
        )
        op.execute(
            """CREATE TRIGGER strategy_versions_no_delete
            BEFORE DELETE ON strategy_versions
            BEGIN
                SELECT RAISE(ABORT, 'strategy_versions is immutable');
            END"""
        )
    elif dialect == "postgresql":
        op.execute(
            """CREATE FUNCTION reject_strategy_version_mutation() RETURNS trigger AS $$
            BEGIN
                RAISE EXCEPTION 'strategy_versions is immutable' USING ERRCODE = '55000';
            END;
            $$ LANGUAGE plpgsql"""
        )
        op.execute(
            """CREATE TRIGGER strategy_versions_no_update_delete
            BEFORE UPDATE OR DELETE ON strategy_versions
            FOR EACH ROW EXECUTE FUNCTION reject_strategy_version_mutation()"""
        )
        op.execute(
            """CREATE TRIGGER strategy_versions_no_truncate
            BEFORE TRUNCATE ON strategy_versions
            FOR EACH STATEMENT EXECUTE FUNCTION reject_strategy_version_mutation()"""
        )
    else:
        raise RuntimeError(f"Unsupported database dialect for StrategySpec immutability triggers: {dialect}")


def downgrade() -> None:
    dialect = op.get_bind().dialect.name
    if dialect == "sqlite":
        op.execute("DROP TRIGGER IF EXISTS strategy_versions_no_update")
        op.execute("DROP TRIGGER IF EXISTS strategy_versions_no_delete")
    elif dialect == "postgresql":
        op.execute("DROP TRIGGER IF EXISTS strategy_versions_no_truncate ON strategy_versions")
        op.execute("DROP TRIGGER IF EXISTS strategy_versions_no_update_delete ON strategy_versions")
        op.execute("DROP FUNCTION IF EXISTS reject_strategy_version_mutation()")
