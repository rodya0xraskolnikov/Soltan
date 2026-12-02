"""Initial market-data and backtest schema.

Revision ID: 0001_initial
Revises:
Create Date: 2026-10-17
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "datasets",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("symbol", sa.String(length=32), nullable=False),
        sa.Column("timeframe", sa.String(length=8), nullable=False),
        sa.Column("classification", sa.String(length=32), nullable=False),
        sa.Column("source_label", sa.String(length=200), nullable=False),
        sa.Column("source_timezone", sa.String(length=64), nullable=False),
        sa.Column("raw_sha256", sa.String(length=64), nullable=False),
        sa.Column("canonical_sha256", sa.String(length=64), nullable=False),
        sa.Column("bar_count", sa.Integer(), nullable=False),
        sa.Column("start_time_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_time_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("quality_status", sa.String(length=24), nullable=False),
        sa.Column("quality_summary", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_datasets_symbol_timeframe", "datasets", ["symbol", "timeframe"])

    op.create_table(
        "market_bars",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("dataset_id", sa.String(length=36), sa.ForeignKey("datasets.id", ondelete="CASCADE"), nullable=False),
        sa.Column("timestamp_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("open", sa.Numeric(24, 10), nullable=False),
        sa.Column("high", sa.Numeric(24, 10), nullable=False),
        sa.Column("low", sa.Numeric(24, 10), nullable=False),
        sa.Column("close", sa.Numeric(24, 10), nullable=False),
        sa.Column("tick_volume", sa.Numeric(28, 8), nullable=True),
        sa.Column("real_volume", sa.Numeric(28, 8), nullable=True),
        sa.Column("spread", sa.Numeric(24, 10), nullable=True),
        sa.Column("is_closed", sa.Boolean(), nullable=True),
        sa.UniqueConstraint("dataset_id", "timestamp_utc", name="uq_market_bars_dataset_timestamp"),
    )
    op.create_index("ix_market_bars_dataset_timestamp", "market_bars", ["dataset_id", "timestamp_utc"])

    op.create_table(
        "backtest_runs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("dataset_id", sa.String(length=36), sa.ForeignKey("datasets.id"), nullable=False),
        sa.Column("strategy_name", sa.String(length=200), nullable=False),
        sa.Column("strategy_hash", sa.String(length=64), nullable=False),
        sa.Column("dataset_hash", sa.String(length=64), nullable=False),
        sa.Column("engine_version", sa.String(length=32), nullable=False),
        sa.Column("strategy_spec", sa.JSON(), nullable=False),
        sa.Column("execution_model", sa.JSON(), nullable=False),
        sa.Column("metrics", sa.JSON(), nullable=False),
        sa.Column("bar_count", sa.Integer(), nullable=False),
        sa.Column("trade_count", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_backtest_runs_dataset_id", "backtest_runs", ["dataset_id"])

    op.create_table(
        "backtest_trades",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("run_id", sa.String(length=36), sa.ForeignKey("backtest_runs.id", ondelete="CASCADE"), nullable=False),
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
        sa.UniqueConstraint("run_id", "sequence", name="uq_backtest_trades_run_sequence"),
    )
    op.create_index("ix_backtest_trades_run_id", "backtest_trades", ["run_id"])

    op.create_table(
        "backtest_equity_points",
        sa.Column("id", sa.Integer(), autoincrement=True, primary_key=True),
        sa.Column("run_id", sa.String(length=36), sa.ForeignKey("backtest_runs.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("timestamp_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("equity", sa.Numeric(24, 8), nullable=False),
        sa.Column("drawdown", sa.Numeric(24, 8), nullable=False),
        sa.Column("drawdown_pct", sa.Numeric(16, 8), nullable=False),
        sa.UniqueConstraint("run_id", "sequence", name="uq_backtest_equity_run_sequence"),
    )
    op.create_index("ix_backtest_equity_run_sequence", "backtest_equity_points", ["run_id", "sequence"])


def downgrade() -> None:
    op.drop_index("ix_backtest_equity_run_sequence", table_name="backtest_equity_points")
    op.drop_table("backtest_equity_points")
    op.drop_index("ix_backtest_trades_run_id", table_name="backtest_trades")
    op.drop_table("backtest_trades")
    op.drop_index("ix_backtest_runs_dataset_id", table_name="backtest_runs")
    op.drop_table("backtest_runs")
    op.drop_index("ix_market_bars_dataset_timestamp", table_name="market_bars")
    op.drop_table("market_bars")
    op.drop_index("ix_datasets_symbol_timeframe", table_name="datasets")
    op.drop_table("datasets")
