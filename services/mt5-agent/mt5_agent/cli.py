from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import UTC, datetime
from typing import Any

from .config import AgentSettings
from .connector import Mt5ReadOnlyConnector
from .errors import Mt5AgentError
from .gateway import MetaTrader5Gateway
from .models import ClosedBar


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="mt5-agent",
        description="Read-only Windows MetaTrader 5 data agent; order execution is not implemented.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    health = subparsers.add_parser("health", help="Report local terminal connectivity without exposing account details")
    health.add_argument("--quote-symbol", help="Optional broker symbol to check for a valid quote")

    symbols = subparsers.add_parser("list-symbols", help="List safe symbol names for configurable broker-symbol mapping")
    symbols.add_argument("--contains", default="", help="Optional case-insensitive substring filter")
    symbols.add_argument("--limit", type=int, default=200)

    inspect_symbol = subparsers.add_parser("inspect-symbol", help="Report a broker symbol's non-sensitive contract metadata")
    inspect_symbol.add_argument("--broker-symbol", required=True)

    sync = subparsers.add_parser("sync", help="Import a snapshot of completed candles into the local API")
    sync.add_argument("--symbol", default="XAUUSD", help="Standard instrument symbol stored by the app")
    sync.add_argument("--broker-symbol", required=True, help="Exact symbol configured in the connected MT5 terminal")
    sync.add_argument("--timeframe", default="M1", choices=("M1", "M5", "M15", "M30", "H1", "H4", "D1"))
    sync.add_argument("--count", type=int, default=1000, help="Number of most recent closed bars to snapshot (2..20000)")
    sync.add_argument("--name", help="Optional user-visible Dataset name")
    sync.add_argument("--dry-run", action="store_true", help="Read and validate bars locally without calling the API")

    ticks = subparsers.add_parser(
        "ticks",
        help="Import a bounded historical MT5 tick batch; timestamps must be UTC/offset-aware",
    )
    ticks.add_argument("--symbol", default="XAUUSD", help="Canonical instrument symbol stored by the app")
    ticks.add_argument("--broker-symbol", required=True, help="Exact symbol configured in the connected MT5 terminal")
    ticks.add_argument("--from-utc", required=True, help="ISO-8601 timestamp with Z or explicit UTC offset")
    ticks.add_argument("--count", type=int, default=1000, help="Maximum number of ticks to request (1..5000)")
    ticks.add_argument("--flags", choices=("ALL", "INFO", "TRADE"), default="ALL")
    ticks.add_argument("--dry-run", action="store_true", help="Read and validate ticks without calling the API")

    watch = subparsers.add_parser(
        "watch",
        help="Poll closed MT5 candles and import a fresh snapshot only when a new candle closes",
    )
    watch.add_argument("--symbol", default="XAUUSD", help="Standard instrument symbol stored by the app")
    watch.add_argument("--broker-symbol", required=True, help="Exact symbol configured in the connected MT5 terminal")
    watch.add_argument("--timeframe", default="M1", choices=("M1", "M5", "M15", "M30", "H1", "H4", "D1"))
    watch.add_argument("--count", type=int, default=1000, help="Number of most recent closed bars included in each snapshot")
    watch.add_argument("--interval-seconds", type=int, default=1, help="Live Quote polling interval (1..60 seconds)")
    watch.add_argument("--snapshot-check-seconds", type=int, default=15, help="Closed-bar history check interval (5..300 seconds)")
    watch.add_argument("--name", help="Optional user-visible Dataset name")
    return parser


def _json_print(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True))


def _snapshot_payload(
    *,
    symbol: str,
    broker_symbol: str,
    timeframe: str,
    terminal_version: str,
    spec: dict[str, Any],
    bars: list[ClosedBar],
    name: str | None,
) -> dict[str, Any]:
    return {
        "name": name,
        "symbol": symbol.strip().upper(),
        "broker_symbol": broker_symbol,
        "timeframe": timeframe,
        "terminal_version": terminal_version,
        "instrument_spec": spec,
        "bars": [bar.to_payload() for bar in bars],
    }



def _parse_utc_datetime(value: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise Mt5AgentError("INVALID_TICK_START_TIME", "زمان شروع باید ISO-8601 باشد.") from exc
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise Mt5AgentError("NAIVE_TICK_START_TIME", "زمان شروع باید Z یا UTC offset صریح داشته باشد.")
    return parsed.astimezone(UTC)


def run(arguments: argparse.Namespace) -> int:
    settings = AgentSettings.from_environment()
    gateway = MetaTrader5Gateway()
    with Mt5ReadOnlyConnector(
        gateway,
        terminal_path=settings.terminal_path,
        max_quote_age_seconds=settings.max_quote_age_seconds,
    ) as connector:
        health = connector.health()
        if not health.connected:
            raise Mt5AgentError("MT5_TERMINAL_DISCONNECTED", "ترمینال پیدا شد اما وضعیت اتصال آن disconnected است.")

        if arguments.command == "health":
            result: dict[str, Any] = {
                "agent_version": "0.2.0",
                **health.to_payload(),
                "provider": {
                    "provider_id": connector.descriptor.provider_id,
                    "classification": connector.descriptor.classification.value,
                    "capabilities": sorted(capability.value for capability in connector.descriptor.capabilities),
                    "independently_verified": connector.descriptor.independently_verified,
                },
            }
            if arguments.quote_symbol:
                result["quote"] = connector.quote(arguments.quote_symbol).to_payload()
            _json_print(result)
            return 0

        if arguments.command == "list-symbols":
            _json_print(
                {
                    "state": "SYMBOL_LIST_AVAILABLE",
                    "symbols": connector.list_symbols(contains=arguments.contains, limit=arguments.limit),
                    "warning": "Symbols are reported by the connected terminal; this command does not change Market Watch settings.",
                }
            )
            return 0

        if arguments.command == "inspect-symbol":
            spec = connector.instrument_spec(arguments.broker_symbol)
            _json_print(
                {
                    "state": "SYMBOL_METADATA_AVAILABLE",
                    "broker_symbol": arguments.broker_symbol,
                    "terminal_version": health.terminal_version,
                    "instrument_spec": spec.to_payload(),
                    "warning": "Metadata is reported by the connected terminal and is not independently broker-attested.",
                }
            )
            return 0

        if arguments.command == "ticks":
            if not 1 <= arguments.count <= 5_000:
                raise Mt5AgentError("INVALID_TICK_COUNT", "تعداد Tick باید بین 1 و 5,000 باشد.")
            start_time = _parse_utc_datetime(arguments.from_utc)
            ticks = connector.ticks_from(
                arguments.broker_symbol,
                start_time,
                arguments.count,
                flags=arguments.flags,
            )
            if not ticks:
                _json_print({
                    "state": "NO_TICKS_AVAILABLE",
                    "symbol": arguments.symbol.strip().upper(),
                    "broker_symbol": arguments.broker_symbol,
                    "from_utc": start_time.isoformat(),
                    "received_ticks": 0,
                    "api_contacted": False,
                    "data_classification": "BROKER_REPORTED",
                    "note": "ترمینال برای بازه و نماد انتخابی Tick قابل استفاده‌ای برنگرداند.",
                })
                return 0

            payload = {
                "symbol": arguments.symbol.strip().upper(),
                "broker_symbol": arguments.broker_symbol,
                "terminal_version": health.terminal_version,
                "ticks": [tick.to_payload() for tick in ticks],
            }
            summary = {
                "state": "DRY_RUN_VALIDATED" if arguments.dry_run else "TICKS_IMPORTED",
                "symbol": arguments.symbol.strip().upper(),
                "broker_symbol": arguments.broker_symbol,
                "from_utc": start_time.isoformat(),
                "received_ticks": len(ticks),
                "first_tick_utc": ticks[0].timestamp_utc.isoformat(),
                "last_tick_utc": ticks[-1].timestamp_utc.isoformat(),
                "flags_filter": arguments.flags,
                "data_classification": "BROKER_REPORTED",
                "volume_semantics": "MT5_TERMINAL_VOLUME_FIELDS",
                "api_contacted": not arguments.dry_run,
                "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
            }
            if arguments.dry_run:
                _json_print(summary)
                return 0

            connector.close()
            from .api_client import Mt5ApiClient

            with Mt5ApiClient(settings) as api_client:
                imported = api_client.ingest_ticks(payload)
            summary.update({
                "state": "TICKS_IMPORTED",
                "inserted_ticks": imported.get("inserted_ticks"),
                "duplicate_ticks": imported.get("duplicate_ticks"),
                "provider_id": imported.get("provider_id"),
            })
            _json_print(summary)
            return 0

        if arguments.command == "watch":
            if not 2 <= arguments.count <= settings.max_bars:
                raise Mt5AgentError(
                    "INVALID_BAR_COUNT",
                    f"تعداد کندل باید بین 2 و MT5_AGENT_MAX_BARS ({settings.max_bars}) باشد.",
                )
            if not 1 <= arguments.interval_seconds <= 60:
                raise Mt5AgentError("INVALID_POLL_INTERVAL", "فاصله دریافت Quote باید بین 1 تا 60 ثانیه باشد.")
            if not 5 <= arguments.snapshot_check_seconds <= 300:
                raise Mt5AgentError("INVALID_SNAPSHOT_CHECK_INTERVAL", "فاصله بررسی کندل بسته‌شده باید بین 5 تا 300 ثانیه باشد.")

            initial_bars = connector.closed_bars(arguments.broker_symbol, arguments.timeframe, arguments.count)
            last_seen = initial_bars[-1].timestamp_utc
            last_snapshot_check = time.monotonic()
            _json_print({
                "state": "STREAMING_QUOTES_AND_CLOSED_BARS",
                "symbol": arguments.symbol.upper(),
                "broker_symbol": arguments.broker_symbol,
                "timeframe": arguments.timeframe,
                "latest_closed_bar_utc": last_seen.isoformat(),
                "quote_poll_interval_seconds": arguments.interval_seconds,
                "snapshot_check_interval_seconds": arguments.snapshot_check_seconds,
                "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
                "note": "Quotes and the broker-reported forming candle are streamed separately; only newly closed bars trigger immutable historical snapshots. No order execution is available.",
            })
            from .api_client import Mt5ApiClient

            with Mt5ApiClient(settings) as api_client:
                while True:
                    time.sleep(arguments.interval_seconds)
                    try:
                        if not connector.health().connected:
                            connector.close()
                            connector.connect()
                        quote = connector.quote(arguments.broker_symbol, arguments.timeframe)
                        quote_data = quote.to_payload()
                        quote_payload = {
                            "symbol": arguments.symbol.strip().upper(),
                            "broker_symbol": arguments.broker_symbol,
                            "timeframe": arguments.timeframe,
                            "terminal_version": connector.health().terminal_version,
                            "state": quote.state,
                            "timestamp_utc": quote_data["timestamp_utc"],
                            "bid": quote_data["bid"] if quote.bid and quote.bid > 0 else None,
                            "ask": quote_data["ask"] if quote.ask and quote.ask > 0 else None,
                            "last": quote_data["last"] if quote.last and quote.last > 0 else None,
                            "spread_price": quote_data["spread_price"],
                            "age_seconds": quote.age_seconds,
                            "current_bar": quote_data["current_bar"],
                        }
                        # Quote events are small and idempotent; the API keeps only the latest
                        # state per symbol/timeframe. No MT5 account identifiers are transmitted.
                        api_client.publish_quote(quote_payload)
                        _json_print({
                            "state": "QUOTE_PUBLISHED" if quote.state == "QUOTE_AVAILABLE" else "QUOTE_NOT_FRESH",
                            "symbol": arguments.symbol.upper(),
                            "broker_symbol": arguments.broker_symbol,
                            "timeframe": arguments.timeframe,
                            "quote_timestamp_utc": quote.timestamp_utc.isoformat() if quote.timestamp_utc else None,
                            "age_seconds": quote.age_seconds,
                            "current_bar_timestamp_utc": quote.current_bar.timestamp_utc.isoformat() if quote.current_bar else None,
                            "spread_price": str(quote.spread_price) if quote.spread_price is not None else None,
                            "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
                        })

                        monotonic_now = time.monotonic()
                        if monotonic_now - last_snapshot_check < arguments.snapshot_check_seconds:
                            continue
                        last_snapshot_check = monotonic_now
                        latest_bars = connector.closed_bars(
                            arguments.broker_symbol, arguments.timeframe, arguments.count
                        )
                        newest_time = latest_bars[-1].timestamp_utc
                        if newest_time <= last_seen:
                            continue
                        symbol_spec = connector.instrument_spec(arguments.broker_symbol)
                        payload = _snapshot_payload(
                            symbol=arguments.symbol,
                            broker_symbol=arguments.broker_symbol,
                            timeframe=arguments.timeframe,
                            terminal_version=connector.health().terminal_version or "UNKNOWN",
                            spec=symbol_spec.to_payload(),
                            bars=latest_bars,
                            name=arguments.name,
                        )
                        imported = api_client.import_snapshot(payload)
                        dataset = imported["dataset"]
                        last_seen = newest_time
                        _json_print({
                            "state": "WATCH_SNAPSHOT_IMPORTED" if imported.get("created") else "WATCH_IDENTICAL_SNAPSHOT_REUSED",
                            "dataset_id": dataset.get("id"),
                            "dataset_hash": dataset.get("canonical_sha256"),
                            "bar_count": imported.get("received_bars"),
                            "latest_closed_bar_utc": newest_time.isoformat(),
                            "provenance_status": imported.get("provenance_status"),
                            "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
                        })
                    except Mt5AgentError as exc:
                        if exc.code.startswith("MT5_"):
                            connector.close()
                            try:
                                connector.connect()
                            except Mt5AgentError as reconnect_error:
                                _json_print({"state": "MT5_RECONNECT_FAILED", "code": reconnect_error.code, "message": reconnect_error.message})
                        _json_print({"state": "WATCH_RETRYING", "code": exc.code, "message": exc.message})
                    except Exception as exc:
                        # Do not emit raw exception text: HTTP exceptions can contain URLs,
                        # request details, or future secret values.
                        _json_print({"state": "WATCH_RETRYING", "code": "WATCH_CYCLE_FAILED", "error_type": type(exc).__name__})

        if arguments.command == "sync":
            if not 2 <= arguments.count <= settings.max_bars:
                raise Mt5AgentError(
                    "INVALID_BAR_COUNT",
                    f"تعداد کندل باید بین 2 و MT5_AGENT_MAX_BARS ({settings.max_bars}) باشد.",
                )
            spec = connector.instrument_spec(arguments.broker_symbol)
            bars = connector.closed_bars(arguments.broker_symbol, arguments.timeframe, arguments.count)
            payload = _snapshot_payload(
                symbol=arguments.symbol,
                broker_symbol=arguments.broker_symbol,
                timeframe=arguments.timeframe,
                terminal_version=health.terminal_version or "UNKNOWN",
                spec=spec.to_payload(),
                bars=bars,
                name=arguments.name,
            )
            if arguments.dry_run:
                _json_print(
                    {
                        "state": "DRY_RUN_VALIDATED",
                        "terminal_version": health.terminal_version,
                        "symbol": arguments.symbol.upper(),
                        "broker_symbol": arguments.broker_symbol,
                        "timeframe": arguments.timeframe,
                        "bar_count": len(bars),
                        "first_bar_utc": bars[0].timestamp_utc.isoformat(),
                        "last_bar_utc": bars[-1].timestamp_utc.isoformat(),
                        "latest_quote": connector.quote(arguments.broker_symbol).to_payload(),
                        "api_contacted": False,
                        "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
                    }
                )
                return 0

            # Close the native MT5 IPC connection before network submission; no terminal resources
            # are held while waiting for API login or database work.
            connector.close()
            from .api_client import Mt5ApiClient

            with Mt5ApiClient(settings) as api_client:
                result = api_client.import_snapshot(payload)
            dataset = result["dataset"]
            _json_print(
                {
                    "state": "SNAPSHOT_IMPORTED" if result.get("created") else "IDENTICAL_SNAPSHOT_REUSED",
                    "dataset_id": dataset.get("id"),
                    "dataset_hash": dataset.get("canonical_sha256"),
                    "bar_count": result.get("received_bars"),
                    "first_bar_utc": bars[0].timestamp_utc.isoformat(),
                    "last_bar_utc": bars[-1].timestamp_utc.isoformat(),
                    "provenance_status": result.get("provenance_status"),
                    "order_execution": "NOT_IMPLEMENTED_READ_ONLY_AGENT",
                }
            )
            return 0

    raise Mt5AgentError("UNKNOWN_COMMAND", "دستور پشتیبانی نمی‌شود.")


def main() -> int:
    parser = build_parser()
    arguments = parser.parse_args()
    try:
        return run(arguments)
    except Mt5AgentError as exc:
        _json_print({"state": "ERROR", "code": exc.code, "message": exc.message})
        return 2
    except KeyboardInterrupt:
        _json_print({"state": "INTERRUPTED", "message": "عملیات توسط کاربر متوقف شد."})
        return 130


if __name__ == "__main__":
    sys.exit(main())
