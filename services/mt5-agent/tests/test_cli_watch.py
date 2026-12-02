from __future__ import annotations

import pytest

from mt5_agent.cli import build_parser


def test_watch_command_defaults_to_fast_quote_polling_and_separate_closed_bar_sync() -> None:
    args = build_parser().parse_args(["watch", "--broker-symbol", "XAUUSD"])

    assert args.command == "watch"
    assert args.symbol == "XAUUSD"
    assert args.broker_symbol == "XAUUSD"
    assert args.timeframe == "M1"
    assert args.count == 1000
    assert args.interval_seconds == 1
    assert args.snapshot_check_seconds == 15


def test_watch_command_accepts_explicit_timeframe_count_and_poll_interval() -> None:
    args = build_parser().parse_args([
        "watch", "--symbol", "XAUUSD", "--broker-symbol", "XAUUSD.a",
        "--timeframe", "M5", "--count", "3000", "--interval-seconds", "60", "--snapshot-check-seconds", "30",
    ])

    assert args.symbol == "XAUUSD"
    assert args.broker_symbol == "XAUUSD.a"
    assert args.timeframe == "M5"
    assert args.count == 3000
    assert args.interval_seconds == 60
    assert args.snapshot_check_seconds == 30


def test_ticks_command_parses_explicit_utc_range_and_flags() -> None:
    from mt5_agent.cli import _parse_utc_datetime, build_parser
    from mt5_agent.errors import Mt5AgentError
    import pytest

    arguments = build_parser().parse_args([
        "ticks", "--broker-symbol", "XAUUSDm", "--from-utc", "2025-01-01T00:00:00Z",
        "--count", "250", "--flags", "TRADE", "--dry-run",
    ])
    assert arguments.count == 250
    assert arguments.flags == "TRADE"
    assert arguments.dry_run is True
    assert _parse_utc_datetime(arguments.from_utc).isoformat() == "2025-01-01T00:00:00+00:00"
    with pytest.raises(Mt5AgentError) as error:
        _parse_utc_datetime("2025-01-01T00:00:00")
    assert error.value.code == "NAIVE_TICK_START_TIME"
