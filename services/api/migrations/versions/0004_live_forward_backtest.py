"""Persist read-only MT5 closed-bar forward simulations.

Revision ID: 0004_live_forward_backtest
Revises: 0003_append_only_audit_events
Create Date: 2026-10-26
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_live_forward_backtest"
down_revision = "0003_append_only_audit_events"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "live_backtest_sessions",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("created_by_user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("symbol", sa.String(length=32), nullable=False),
        sa.Column("timeframe", sa.String(length=8), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("strategy_name", sa.String(length=200), nullable=False),
        sa.Column("strategy_hash", sa.String(length=64), nullable=False),
        sa.Column("strategy_spec", sa.JSON(), nullable=False),
        sa.Column("execution_model", sa.JSON(), nullable=False),
        sa.Column("state", sa.JSON(), nullable=False),
        sa.Column("base_dataset_id", sa.String(length=36), sa.ForeignKey("datasets.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("latest_dataset_id", sa.String(length=36), sa.ForeignKey("datasets.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("dataset_hash_at_start", sa.String(length=64), nullable=False),
        sa.Column("last_processed_bar_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_snapshot_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("error_message", sa.String(length=500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("stopped_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('RUNNING', 'STOPPED', 'NEEDS_RECONCILIATION', 'ERROR')", name="ck_live_backtest_sessions_status"),
    )
    op.create_index("ix_live_backtest_sessions_status_symbol", "live_backtest_sessions", ["status", "symbol", "timeframe"])
    op.create_index("ix_live_backtest_sessions_created_by", "live_backtest_sessions", ["created_by_user_id", "created_at"])
    op.create_table(
        "live_backtest_trades",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("session_id", sa.String(length=36), sa.ForeignKey("live_backtest_sessions.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("direction", sa.String(length=8), nullable=False),
        sa.Column("entry_time_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("exit_time_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("entry_price", sa.Numeric(24, 10), nullable=False),
        sa.Column("exit_price", sa.Numeric(24, 10), nullable=False),
        sa.Column("quantity_lots", sa.Numeric(18, 8), nullable=False),
        sa.Column("gross_pnl", sa.Numeric(24, 8), nullable=False),
        sa.Column("commission", sa.Numeric(24, 8), nullable=False),
        sa.Column("net_pnl", sa.Numeric(24, 8), nullable=False),
        sa.Column("duration_bars", sa.Integer(), nullable=False),
        sa.Column("exit_reason", sa.String(length=48), nullable=False),
        sa.UniqueConstraint("session_id", "sequence", name="uq_live_backtest_trades_session_sequence"),
    )
    op.create_index("ix_live_backtest_trades_session_id", "live_backtest_trades", ["session_id"])


def downgrade() -> None:
    op.drop_index("ix_live_backtest_trades_session_id", table_name="live_backtest_trades")
    op.drop_table("live_backtest_trades")
    op.drop_index("ix_live_backtest_sessions_created_by", table_name="live_backtest_sessions")
    op.drop_index("ix_live_backtest_sessions_status_symbol", table_name="live_backtest_sessions")
    op.drop_table("live_backtest_sessions")
