"""Persist bounded, idempotent broker-reported MT5 tick batches.

Revision ID: 0009_mt5_market_ticks
Revises: 0008_mt5_live_candle_volume
Create Date: 2026-11-06
"""
from alembic import op
import sqlalchemy as sa

revision = "0009_mt5_market_ticks"
down_revision = "0008_mt5_live_candle_volume"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "market_ticks",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("provider_id", sa.String(length=40), nullable=False),
        sa.Column("symbol", sa.String(length=32), nullable=False),
        sa.Column("broker_symbol", sa.String(length=64), nullable=False),
        sa.Column("terminal_version", sa.String(length=100), nullable=True),
        sa.Column("event_hash", sa.String(length=64), nullable=False),
        sa.Column("timestamp_utc", sa.DateTime(timezone=True), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("bid", sa.Numeric(24, 10), nullable=True),
        sa.Column("ask", sa.Numeric(24, 10), nullable=True),
        sa.Column("last", sa.Numeric(24, 10), nullable=True),
        sa.Column("volume", sa.Numeric(28, 8), nullable=True),
        sa.Column("volume_real", sa.Numeric(28, 8), nullable=True),
        sa.Column("flags", sa.Integer(), nullable=False),
        sa.Column("data_classification", sa.String(length=32), nullable=False),
        sa.Column("quality_flags", sa.JSON(), nullable=False),
        sa.CheckConstraint(
            "data_classification = 'BROKER_REPORTED'",
            name="ck_market_ticks_classification",
        ),
        sa.CheckConstraint("flags >= 0", name="ck_market_ticks_flags_non_negative"),
        sa.CheckConstraint("length(event_hash) = 64", name="ck_market_ticks_event_hash_sha256"),
        sa.CheckConstraint("bid IS NULL OR bid > 0", name="ck_market_ticks_bid_positive"),
        sa.CheckConstraint("ask IS NULL OR ask > 0", name="ck_market_ticks_ask_positive"),
        sa.CheckConstraint("last IS NULL OR last > 0", name="ck_market_ticks_last_positive"),
        sa.CheckConstraint("ask IS NULL OR bid IS NULL OR ask >= bid", name="ck_market_ticks_quote_not_crossed"),
        sa.CheckConstraint("volume IS NULL OR volume >= 0", name="ck_market_ticks_volume_non_negative"),
        sa.CheckConstraint("volume_real IS NULL OR volume_real >= 0", name="ck_market_ticks_real_volume_non_negative"),
        sa.CheckConstraint("bid IS NOT NULL OR ask IS NOT NULL OR last IS NOT NULL", name="ck_market_ticks_has_price"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "provider_id", "symbol", "event_hash",
            name="uq_market_ticks_provider_symbol_event",
        ),
    )
    op.create_index(
        "ix_market_ticks_symbol_timestamp",
        "market_ticks",
        ["symbol", "timestamp_utc"],
    )
    op.create_index(
        "ix_market_ticks_provider_symbol_timestamp",
        "market_ticks",
        ["provider_id", "symbol", "timestamp_utc"],
    )
    op.create_index(
        "ix_market_ticks_provider_symbol_broker_timestamp",
        "market_ticks",
        ["provider_id", "symbol", "broker_symbol", "timestamp_utc"],
    )

    dialect = op.get_bind().dialect.name
    if dialect == "sqlite":
        op.execute(
            """CREATE TRIGGER market_ticks_no_update
            BEFORE UPDATE ON market_ticks
            BEGIN
                SELECT RAISE(ABORT, 'market_ticks is append-only');
            END"""
        )
        op.execute(
            """CREATE TRIGGER market_ticks_no_delete
            BEFORE DELETE ON market_ticks
            BEGIN
                SELECT RAISE(ABORT, 'market_ticks is append-only');
            END"""
        )
    elif dialect == "postgresql":
        op.execute(
            """CREATE FUNCTION reject_market_tick_mutation() RETURNS trigger AS $$
            BEGIN
                RAISE EXCEPTION 'market_ticks is append-only' USING ERRCODE = '55000';
            END;
            $$ LANGUAGE plpgsql"""
        )
        op.execute(
            """CREATE TRIGGER market_ticks_no_update_delete
            BEFORE UPDATE OR DELETE ON market_ticks
            FOR EACH ROW EXECUTE FUNCTION reject_market_tick_mutation()"""
        )
        op.execute(
            """CREATE TRIGGER market_ticks_no_truncate
            BEFORE TRUNCATE ON market_ticks
            FOR EACH STATEMENT EXECUTE FUNCTION reject_market_tick_mutation()"""
        )
    else:
        raise RuntimeError(f"Unsupported database dialect for market tick immutability: {dialect}")


def downgrade() -> None:
    dialect = op.get_bind().dialect.name
    if dialect == "sqlite":
        op.execute("DROP TRIGGER IF EXISTS market_ticks_no_update")
        op.execute("DROP TRIGGER IF EXISTS market_ticks_no_delete")
    elif dialect == "postgresql":
        op.execute("DROP TRIGGER IF EXISTS market_ticks_no_truncate ON market_ticks")
        op.execute("DROP TRIGGER IF EXISTS market_ticks_no_update_delete ON market_ticks")
        op.execute("DROP FUNCTION IF EXISTS reject_market_tick_mutation()")

    op.drop_index("ix_market_ticks_provider_symbol_broker_timestamp", table_name="market_ticks")
    op.drop_index("ix_market_ticks_provider_symbol_timestamp", table_name="market_ticks")
    op.drop_index("ix_market_ticks_symbol_timestamp", table_name="market_ticks")
    op.drop_table("market_ticks")
