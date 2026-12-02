"""Persist the latest read-only MT5 quote and forming broker candle.

Revision ID: 0007_mt5_live_quote_stream
Revises: 0006_immutable_strategy_versions
Create Date: 2026-10-31
"""
from alembic import op
import sqlalchemy as sa

revision = "0007_mt5_live_quote_stream"
down_revision = "0006_immutable_strategy_versions"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "mt5_live_quotes",
        sa.Column("symbol", sa.String(length=32), primary_key=True),
        sa.Column("timeframe", sa.String(length=8), primary_key=True),
        sa.Column("broker_symbol", sa.String(length=64), nullable=False),
        sa.Column("terminal_version", sa.String(length=100), nullable=True),
        sa.Column("state", sa.String(length=24), nullable=False),
        sa.Column("timestamp_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("bid", sa.Numeric(24, 10), nullable=True),
        sa.Column("ask", sa.Numeric(24, 10), nullable=True),
        sa.Column("last", sa.Numeric(24, 10), nullable=True),
        sa.Column("spread_price", sa.Numeric(24, 10), nullable=True),
        sa.Column("age_seconds_at_ingest", sa.Integer(), nullable=True),
        sa.Column("current_bar_timestamp_utc", sa.DateTime(timezone=True), nullable=True),
        sa.Column("current_bar_open", sa.Numeric(24, 10), nullable=True),
        sa.Column("current_bar_high", sa.Numeric(24, 10), nullable=True),
        sa.Column("current_bar_low", sa.Numeric(24, 10), nullable=True),
        sa.Column("current_bar_close", sa.Numeric(24, 10), nullable=True),
        sa.Column("current_bar_is_closed", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.CheckConstraint(
            "state IN ('QUOTE_AVAILABLE', 'STALE', 'NO_VALID_QUOTE')",
            name="ck_mt5_live_quotes_state",
        ),
    )
    op.create_index("ix_mt5_live_quotes_received_at", "mt5_live_quotes", ["received_at"])


def downgrade() -> None:
    op.drop_index("ix_mt5_live_quotes_received_at", table_name="mt5_live_quotes")
    op.drop_table("mt5_live_quotes")
