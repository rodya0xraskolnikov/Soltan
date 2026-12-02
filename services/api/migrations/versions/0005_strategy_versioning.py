"""Persist immutable versioned StrategySpec definitions.

Revision ID: 0005_strategy_versioning
Revises: 0004_live_forward_backtest
Create Date: 2026-10-27
"""
from alembic import op
import sqlalchemy as sa

revision = "0005_strategy_versioning"
down_revision = "0004_live_forward_backtest"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "strategy_definitions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("created_by_user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_strategy_definitions_owner_updated", "strategy_definitions", ["created_by_user_id", "updated_at"])
    op.create_table(
        "strategy_versions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("strategy_id", sa.String(length=36), sa.ForeignKey("strategy_definitions.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("strategy_hash", sa.String(length=64), nullable=False),
        sa.Column("strategy_spec", sa.JSON(), nullable=False),
        sa.Column("created_by_user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("strategy_id", "version_number", name="uq_strategy_versions_family_version"),
    )
    op.create_index("ix_strategy_versions_family_version", "strategy_versions", ["strategy_id", "version_number"])


def downgrade() -> None:
    op.drop_index("ix_strategy_versions_family_version", table_name="strategy_versions")
    op.drop_table("strategy_versions")
    op.drop_index("ix_strategy_definitions_owner_updated", table_name="strategy_definitions")
    op.drop_table("strategy_definitions")
