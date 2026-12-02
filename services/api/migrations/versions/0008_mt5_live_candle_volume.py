"""Persist broker-reported volume and spread for the live forming candle.

Revision ID: 0008_mt5_live_candle_volume
Revises: 0007_mt5_live_quote_stream
Create Date: 2026-10-31
"""
from alembic import op
import sqlalchemy as sa

revision = "0008_mt5_live_candle_volume"
down_revision = "0007_mt5_live_quote_stream"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("mt5_live_quotes", sa.Column("current_bar_tick_volume", sa.Integer(), nullable=True))
    op.add_column("mt5_live_quotes", sa.Column("current_bar_real_volume", sa.Integer(), nullable=True))
    op.add_column("mt5_live_quotes", sa.Column("current_bar_spread", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("mt5_live_quotes", "current_bar_spread")
    op.drop_column("mt5_live_quotes", "current_bar_real_volume")
    op.drop_column("mt5_live_quotes", "current_bar_tick_volume")
