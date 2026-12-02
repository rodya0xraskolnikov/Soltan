from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session
from datetime import UTC, datetime, timedelta

from app.main import create_app
from app.models import AuditEvent
from auth_helpers import authenticate_client


def sample_csv() -> bytes:
    closes = ["10", "9", "8", "7", "6", "5", "6", "7", "9", "11", "12", "11", "9", "7", "5", "6", "8", "10", "12", "9", "8", "7", "8", "10", "12"]
    rows = ["timestamp_utc,open,high,low,close,tick_volume,real_volume,spread,is_closed"]
    for index, close in enumerate(closes):
        opened = closes[index - 1] if index else close
        high = str(max(float(opened), float(close)) + 0.2)
        low = str(min(float(opened), float(close)) - 0.2)
        rows.append(f"2025-01-01T00:{index:02d}:00Z,{opened},{high},{low},{close},10,,0.2,true")
    return ("\n".join(rows) + "\n").encode()


def test_import_validate_backtest_and_paginate_results(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'test.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        response = client.post(
            "/api/v1/datasets/import",
            files={"file": ("sample.csv", sample_csv(), "text/csv")},
            data={
                "name": "Known answer synthetic fixture",
                "symbol": "XAUUSD",
                "timeframe": "M1",
                "source_timezone": "UTC",
                "classification": "SYNTHETIC",
                "source_label": "Test-only synthetic data",
                "assume_all_closed": "false",
            },
        )
        assert response.status_code == 201, response.text
        dataset = response.json()
        assert dataset["classification"] == "SYNTHETIC"
        assert dataset["bar_count"] == 25
        assert len(dataset["canonical_sha256"]) == 64

        strategy = {
            "schema_version": "1.0.0",
            "name": "API EMA Test",
            "instrument_symbol": "XAUUSD",
            "timeframe": "M1",
            "strategy_type": "EMA_CROSSOVER",
            "fast_period": 2,
            "slow_period": 4,
            "direction_mode": "LONG_SHORT",
        }
        validation = client.post("/api/v1/strategies/validate", json=strategy)
        assert validation.status_code == 200
        assert validation.json()["valid"] is True

        run_response = client.post(
            "/api/v1/backtests",
            json={
                "dataset_id": dataset["id"],
                "strategy": strategy,
                "execution": {
                    "starting_capital": "10000.00",
                    "quantity_lots": "1",
                    "contract_size_units_per_lot": "1",
                    "spread_price": "0.2",
                    "slippage_price_per_side": "0.05",
                    "commission_per_lot_per_side": "3.5",
                    "quote_currency": "USD",
                },
            },
        )
        assert run_response.status_code == 201, run_response.text
        run = run_response.json()
        assert run["dataset_hash"] == dataset["canonical_sha256"]
        assert run["engine_version"] == "0.2.0"
        assert run["bar_count"] == 25
        assert run["strategy_spec"]["fast_period"] == 2
        assert run["execution_model"]["spread_price"] == "0.2"
        assert run["metrics"]["dataset_classification"] == "SYNTHETIC"

        trades = client.get(f"/api/v1/backtests/{run['id']}/trades?limit=10")
        equity = client.get(f"/api/v1/backtests/{run['id']}/equity?limit=10")
        assert trades.status_code == 200
        assert trades.json()["total"] == run["trade_count"]
        assert equity.status_code == 200
        assert equity.json()["returned_points"] <= 10

        with Session(app.state.engine) as db:
            audit_types = set(db.scalars(select(AuditEvent.event_type)).all())
        assert "dataset.imported" in audit_types
        assert "strategy.validated" in audit_types
        assert "backtest.completed" in audit_types



def test_market_bars_cursor_pagination_is_chronological_and_gap_free(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'market-bars-pagination.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        imported = client.post(
            "/api/v1/datasets/import",
            files={"file": ("sample.csv", sample_csv(), "text/csv")},
            data={
                "name": "Pagination test fixture",
                "symbol": "XAUUSD",
                "timeframe": "M1",
                "source_timezone": "UTC",
                "classification": "SYNTHETIC",
                "source_label": "Test-only pagination fixture",
                "assume_all_closed": "false",
            },
        )
        assert imported.status_code == 201, imported.text
        dataset_id = imported.json()["id"]

        first_page = client.get(f"/api/v1/market/bars?dataset_id={dataset_id}&limit=10")
        assert first_page.status_code == 200, first_page.text
        first_payload = first_page.json()
        assert first_payload["total_bars"] == 25
        assert first_payload["returned_bars"] == 10
        assert first_payload["volume_source"] == "tick_volume"
        assert first_payload["has_more"] is True
        assert first_payload["next_before_utc"] == first_payload["bars"][0]["timestamp_utc"]

        combined = list(first_payload["bars"])
        cursor = first_payload["next_before_utc"]
        while cursor is not None:
            page = client.get(
                "/api/v1/market/bars",
                params={"dataset_id": dataset_id, "limit": 10, "before": cursor},
            )
            assert page.status_code == 200, page.text
            payload = page.json()
            assert payload["returned_bars"] == len(payload["bars"])
            combined = payload["bars"] + combined
            cursor = payload["next_before_utc"] if payload["has_more"] else None

        timestamps = [bar["timestamp_utc"] for bar in combined]
        assert len(timestamps) == 25
        assert timestamps == sorted(timestamps)
        assert len(set(timestamps)) == 25
        assert combined[0]["timestamp_utc"].startswith("2025-01-01T00:00:00")
        assert combined[-1]["timestamp_utc"].startswith("2025-01-01T00:24:00")


def test_market_bars_rejects_timezone_naive_cursor(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'market-bars-invalid-cursor.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        imported = client.post(
            "/api/v1/datasets/import",
            files={"file": ("sample.csv", sample_csv(), "text/csv")},
            data={
                "name": "Invalid cursor test fixture",
                "symbol": "XAUUSD",
                "timeframe": "M1",
                "source_timezone": "UTC",
                "classification": "SYNTHETIC",
                "source_label": "Test-only invalid cursor fixture",
                "assume_all_closed": "false",
            },
        )
        assert imported.status_code == 201, imported.text
        dataset_id = imported.json()["id"]
        response = client.get(
            "/api/v1/market/bars",
            params={"dataset_id": dataset_id, "limit": 10, "before": "2025-01-01T00:10:00"},
        )
    assert response.status_code == 422
    assert response.json()["code"] == "INVALID_CURSOR_TIMESTAMP"

def test_invalid_spec_is_rejected(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'test.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        response = client.post(
            "/api/v1/strategies/validate",
            json={"name": "Invalid", "fast_period": 21, "slow_period": 9},
        )
    assert response.status_code == 422
    assert response.json()["code"] == "REQUEST_VALIDATION_ERROR"
    assert response.json()["request_id"]


def test_status_and_instrument_endpoints_report_unconfigured_capabilities(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'status.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        status_response = client.get("/api/v1/status")
        instrument_response = client.get("/api/v1/instruments")

    assert status_response.status_code == 200
    status_payload = status_response.json()
    assert status_payload["mt5_agent"] == "NOT_CONFIGURED"
    assert status_payload["ai_provider"] == "NOT_CONFIGURED"
    assert status_payload["live_execution"] == "DISABLED_BY_SCOPE"
    assert status_payload["data_conditional_modules"]["DELTA_FOOTPRINT"] == "DISABLED_DATA_UNAVAILABLE"
    assert status_payload["data_conditional_modules"]["FOREX_FACTORY_EVENT_INGESTION"] == "DISABLED_LICENSE_REQUIRED"
    assert status_payload["data_conditional_modules"]["TRADINGVIEW_ADVANCED_CHART"] == "DISABLED_LICENSED_LIBRARY_REQUIRED"

    assert instrument_response.status_code == 200
    instrument = instrument_response.json()[0]
    assert instrument["symbol"] == "XAUUSD"
    assert instrument["status"] == "CONTRACT_SPEC_REQUIRED"
    assert instrument["contract_size_units_per_lot"] is None
    assert instrument["tick_size"] is None


def test_readiness_rejects_database_without_alembic_schema(tmp_path) -> None:
    app = create_app(
        database_url=f"sqlite:///{tmp_path / 'unmigrated.db'}",
        create_schema=False,
        enable_demo_fixture=False,
    )
    with TestClient(app) as client:
        response = client.get("/api/v1/ready")
    assert response.status_code == 503
    assert response.json()["code"] == "DATABASE_SCHEMA_NOT_READY"


def _mt5_snapshot_payload() -> dict:
    return {
        "name": "MT5 XAUUSD M1 test snapshot",
        "symbol": "XAUUSD",
        "broker_symbol": "XAUUSDm",
        "timeframe": "M1",
        "terminal_version": "500.1234 test-build",
        "instrument_spec": {
            "contract_size_units_per_lot": "100",
            "point": "0.01",
            "tick_size": "0.01",
            "tick_value": "1.0",
            "digits": 2,
            "currency_base": "XAU",
            "currency_profit": "USD",
            "currency_margin": "USD",
        },
        "bars": [
            {
                "timestamp_utc": "2025-01-01T00:00:00Z",
                "open": "10",
                "high": "11",
                "low": "9",
                "close": "10.5",
                "tick_volume": "20",
                "real_volume": "0",
                "spread": "12",
                "is_closed": True,
            },
            {
                "timestamp_utc": "2025-01-01T00:01:00Z",
                "open": "10.5",
                "high": "12",
                "low": "10",
                "close": "11.5",
                "tick_volume": "23",
                "real_volume": "0",
                "spread": "11",
                "is_closed": True,
            },
        ],
    }


def test_mt5_snapshot_requires_authenticated_user(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-auth.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        response = client.post("/api/v1/mt5/snapshots", json=_mt5_snapshot_payload())
    assert response.status_code == 401
    assert response.json()["code"] == "AUTHENTICATION_REQUIRED"


def test_mt5_snapshot_status_requires_authentication(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-status-auth.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        response = client.get("/api/v1/mt5/status")
    assert response.status_code == 401
    assert response.json()["code"] == "AUTHENTICATION_REQUIRED"


def test_viewer_cannot_import_mt5_snapshot(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-viewer.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client, role="viewer")
        response = client.post("/api/v1/mt5/snapshots", json=_mt5_snapshot_payload())
    assert response.status_code == 403
    assert response.json()["code"] == "INSUFFICIENT_ROLE"


def test_mt5_snapshot_import_is_idempotent_and_exposes_reported_contract_spec(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-snapshot.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client, role="analyst")
        payload = _mt5_snapshot_payload()
        first = client.post("/api/v1/mt5/snapshots", json=payload)
        second = client.post("/api/v1/mt5/snapshots", json=payload)
        status_response = client.get("/api/v1/mt5/status")
        instruments_response = client.get("/api/v1/instruments")

    assert first.status_code == 201, first.text
    assert first.json()["created"] is True
    assert first.json()["received_bars"] == 2
    assert first.json()["spread_unit"] == "BROKER_POINTS"
    assert first.json()["provenance_status"] == "USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED"
    assert second.status_code == 200, second.text
    assert second.json()["created"] is False
    assert second.json()["dataset"]["id"] == first.json()["dataset"]["id"]
    assert status_response.status_code == 200
    assert status_response.json()["connection_state"] == "NOT_PROBED_BY_API"
    assert status_response.json()["snapshot_state"] == "SNAPSHOT_AVAILABLE"
    assert instruments_response.status_code == 200
    instrument = instruments_response.json()[0]
    assert instrument["broker_symbol"] == "XAUUSDm"
    assert instrument["contract_size_units_per_lot"] == "100"
    assert instrument["status"] == "SPEC_REPORTED_BY_MT5_TERMINAL"


def test_latest_mt5_snapshot_is_scoped_by_symbol_and_timeframe(tmp_path) -> None:
    from app.api import _latest_mt5_snapshot

    app = create_app(
        database_url=f"sqlite:///{tmp_path / 'mt5-snapshot-scope.db'}",
        create_schema=True,
        enable_demo_fixture=False,
    )
    with TestClient(app) as client:
        authenticate_client(app, client, role="analyst")
        m1_payload = _mt5_snapshot_payload()
        m1 = client.post("/api/v1/mt5/snapshots", json=m1_payload)

        h1_payload = _mt5_snapshot_payload()
        h1_payload["timeframe"] = "H1"
        h1_payload["bars"][1]["timestamp_utc"] = "2025-01-01T01:00:00Z"
        h1 = client.post("/api/v1/mt5/snapshots", json=h1_payload)

    assert m1.status_code == 201, m1.text
    assert h1.status_code == 201, h1.text
    with app.state.session_factory() as session:
        scoped_m1 = _latest_mt5_snapshot(session, symbol="XAUUSD", timeframe="M1")
        scoped_h1 = _latest_mt5_snapshot(session, symbol="XAUUSD", timeframe="H1")
        scoped_other_symbol = _latest_mt5_snapshot(session, symbol="EURUSD", timeframe="M1")
        latest_any = _latest_mt5_snapshot(session)

    assert scoped_m1 is not None and scoped_m1.id == m1.json()["dataset"]["id"]
    assert scoped_h1 is not None and scoped_h1.id == h1.json()["dataset"]["id"]
    assert scoped_other_symbol is None
    assert latest_any is not None and latest_any.id in {m1.json()["dataset"]["id"], h1.json()["dataset"]["id"]}


def test_mt5_snapshot_rejects_open_or_out_of_order_bars(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-validation.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        open_bar_payload = _mt5_snapshot_payload()
        open_bar_payload["bars"][0]["is_closed"] = False
        open_bar = client.post("/api/v1/mt5/snapshots", json=open_bar_payload)

        out_of_order_payload = _mt5_snapshot_payload()
        out_of_order_payload["bars"].reverse()
        out_of_order = client.post("/api/v1/mt5/snapshots", json=out_of_order_payload)

    assert open_bar.status_code == 422
    assert out_of_order.status_code == 422


def test_mt5_snapshot_does_not_reuse_dataset_when_contract_metadata_changes(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-contract-version.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client, role="analyst")
        first_payload = _mt5_snapshot_payload()
        first = client.post("/api/v1/mt5/snapshots", json=first_payload)
        changed_payload = _mt5_snapshot_payload()
        changed_payload["instrument_spec"]["tick_value"] = "2.0"
        second = client.post("/api/v1/mt5/snapshots", json=changed_payload)

    assert first.status_code == 201, first.text
    assert second.status_code == 201, second.text
    assert second.json()["created"] is True
    assert second.json()["dataset"]["id"] != first.json()["dataset"]["id"]


def _mt5_bars_payload(count: int, start: datetime) -> list[dict]:
    from decimal import Decimal
    rows = []
    prior = Decimal("2650")
    for index in range(count):
        close = Decimal("2650") + Decimal(index % 15) * Decimal("0.21") + Decimal(index) * Decimal("0.003")
        opened = prior
        rows.append({
            "timestamp_utc": (start + timedelta(minutes=index)).isoformat().replace("+00:00", "Z"),
            "open": str(opened), "high": str(max(opened, close) + Decimal("0.15")),
            "low": str(min(opened, close) - Decimal("0.15")), "close": str(close),
            "tick_volume": "100", "real_volume": None, "spread": "2", "is_closed": True,
        })
        prior = close
    return rows


def test_market_indicators_and_signal_markers_use_closed_bars(tmp_path) -> None:
    from datetime import UTC, datetime
    app = create_app(database_url=f"sqlite:///{tmp_path / 'indicator-signals.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        imported = client.post(
            "/api/v1/datasets/import",
            files={"file": ("sample.csv", sample_csv(), "text/csv")},
            data={"name": "Indicator fixture", "symbol": "XAUUSD", "timeframe": "M1", "source_timezone": "UTC", "classification": "SYNTHETIC", "source_label": "Test-only fixture", "assume_all_closed": "false"},
        )
        assert imported.status_code == 201, imported.text
        dataset = imported.json()
        response = client.get("/api/v1/market/indicators", params={"dataset_id": dataset["id"], "indicators": "EMA_2,SMA_3,RSI_3", "limit": 25})
        assert response.status_code == 200, response.text
        indicator_payload = response.json()
        assert indicator_payload["returned_bars"] == 25
        assert {series["name"] for series in indicator_payload["series"]} == {"EMA_2", "SMA_3", "RSI_3"}
        assert any(point["value"] is not None for series in indicator_payload["series"] for point in series["values"])

        signal = client.post("/api/v1/market/signals", json={
            "dataset_id": dataset["id"],
            "strategy": {"schema_version": "1.0.0", "name": "Marker EMA", "instrument_symbol": "XAUUSD", "timeframe": "M1", "strategy_type": "EMA_CROSSOVER", "fast_period": 2, "slow_period": 4, "direction_mode": "LONG_SHORT"},
        })
        assert signal.status_code == 200, signal.text
        signal_payload = signal.json()
        assert signal_payload["returned_bars"] == 25
        assert all(marker["execution_time_utc"] > marker["signal_time_utc"] for marker in signal_payload["markers"])


def test_live_forward_rejects_stale_market_baseline(tmp_path) -> None:
    from datetime import UTC, datetime, timedelta
    app = create_app(database_url=f"sqlite:///{tmp_path / 'live-forward-stale.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        old_start = datetime.now(UTC) - timedelta(days=3)
        imported = client.post("/api/v1/mt5/snapshots", json={
            "name": "Stale baseline",
            "symbol": "XAUUSD",
            "broker_symbol": "XAUUSD",
            "timeframe": "M1",
            "terminal_version": "5.0.0",
            "instrument_spec": {},
            "bars": _mt5_bars_payload(60, old_start),
        })
        assert imported.status_code == 201, imported.text
        dataset_id = imported.json()["dataset"]["id"]
        response = client.post("/api/v1/live-backtests", json={
            "dataset_id": dataset_id,
            "strategy": {"schema_version": "1.0.0", "name": "Stale EMA", "instrument_symbol": "XAUUSD", "timeframe": "M1", "strategy_type": "EMA_CROSSOVER", "fast_period": 2, "slow_period": 4, "direction_mode": "LONG_SHORT"},
            "execution": {"starting_capital": "10000", "quantity_lots": "0.1", "contract_size_units_per_lot": "100", "spread_price": "0.2", "slippage_price_per_side": "0.02", "commission_per_lot_per_side": "3.5", "quote_currency": "USD"},
        })
        assert response.status_code == 422
        assert response.json()["code"] == "STALE_FORWARD_BASELINE"


def test_mt5_snapshot_starts_and_advances_live_forward_session(tmp_path) -> None:
    from datetime import UTC, datetime, timedelta
    app = create_app(database_url=f"sqlite:///{tmp_path / 'live-forward.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        # Baseline must end at a recent closed bar; use relative time so the test is stable.
        start = datetime.now(UTC).replace(second=0, microsecond=0) - timedelta(minutes=60)
        first_snapshot = {"name": "Forward baseline", "symbol": "XAUUSD", "broker_symbol": "XAUUSD", "timeframe": "M1", "terminal_version": "5.0.0", "instrument_spec": {}, "bars": _mt5_bars_payload(60, start)}
        imported = client.post("/api/v1/mt5/snapshots", json=first_snapshot)
        assert imported.status_code == 201, imported.text
        dataset_id = imported.json()["dataset"]["id"]
        create = client.post("/api/v1/live-backtests", json={
            "dataset_id": dataset_id,
            "strategy": {"schema_version": "1.0.0", "name": "Forward EMA", "instrument_symbol": "XAUUSD", "timeframe": "M1", "strategy_type": "EMA_CROSSOVER", "fast_period": 2, "slow_period": 4, "direction_mode": "LONG_SHORT"},
            "execution": {"starting_capital": "10000", "quantity_lots": "0.1", "contract_size_units_per_lot": "100", "spread_price": "0.2", "slippage_price_per_side": "0.02", "commission_per_lot_per_side": "3.5", "quote_currency": "USD"},
        })
        assert create.status_code == 201, create.text
        session = create.json()
        assert session["status"] == "RUNNING"
        assert session["state"]["bars_processed"] == 0

        # Keep exact OHLC for the processed overlap candle; append one truly new closed bar.
        next_snapshot = {**first_snapshot, "name": "Forward next", "bars": _mt5_bars_payload(61, start)[1:]}
        advanced = client.post("/api/v1/mt5/snapshots", json=next_snapshot)
        assert advanced.status_code == 201, advanced.text
        result = client.get(f"/api/v1/live-backtests/{session['id']}")
        assert result.status_code == 200, result.text
        assert result.json()["last_processed_bar_utc"] > session["last_processed_bar_utc"]
        assert result.json()["state"]["bars_processed"] == 1
        assert result.json()["latest_dataset_id"] == advanced.json()["dataset"]["id"]

        stopped = client.post(f"/api/v1/live-backtests/{session['id']}/stop")
        assert stopped.status_code == 200, stopped.text
        assert stopped.json()["status"] == "STOPPED"


def test_saved_strategy_versions_are_immutable_and_audited(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'saved-strategy.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        spec = {
            "schema_version": "1.0.0",
            "name": "Versioned EMA strategy",
            "instrument_symbol": "XAUUSD",
            "timeframe": "M1",
            "strategy_type": "EMA_CROSSOVER",
            "fast_period": 3,
            "slow_period": 8,
            "direction_mode": "LONG_SHORT",
        }
        created = client.post("/api/v1/strategies", json=spec)
        assert created.status_code == 201, created.text
        first = created.json()
        assert first["latest_version"] == 1
        assert first["latest_strategy_spec"]["fast_period"] == 3

        revised = {**spec, "fast_period": 4, "slow_period": 10, "name": "Versioned EMA strategy v2"}
        version_response = client.post(f"/api/v1/strategies/{first['id']}/versions", json=revised)
        assert version_response.status_code == 201, version_response.text
        assert version_response.json()["version_number"] == 2
        assert version_response.json()["strategy_hash"] != first["latest_strategy_hash"]

        latest = client.get("/api/v1/strategies?limit=10")
        assert latest.status_code == 200, latest.text
        assert latest.json()["total"] == 1
        assert latest.json()["items"][0]["latest_version"] == 2
        assert latest.json()["items"][0]["latest_strategy_spec"]["fast_period"] == 4

        versions = client.get(f"/api/v1/strategies/{first['id']}/versions?limit=10")
        assert versions.status_code == 200, versions.text
        assert [item["version_number"] for item in versions.json()["items"]] == [2, 1]
        assert versions.json()["items"][1]["strategy_spec"]["fast_period"] == 3


def test_saved_strategies_are_scoped_to_creator_except_owner(tmp_path) -> None:
    from auth_helpers import login_client, provision_user

    app = create_app(database_url=f"sqlite:///{tmp_path / 'saved-strategy-access.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as owner_client:
        authenticate_client(app, owner_client, role="owner")
        spec = {
            "schema_version": "1.0.0", "name": "Owner only strategy", "instrument_symbol": "XAUUSD",
            "timeframe": "M1", "strategy_type": "EMA_CROSSOVER", "fast_period": 3, "slow_period": 8,
            "direction_mode": "LONG_SHORT",
        }
        created = owner_client.post("/api/v1/strategies", json=spec)
        assert created.status_code == 201, created.text
        strategy_id = created.json()["id"]

        with TestClient(app) as analyst_client:
            analyst = provision_user(app, role="analyst")
            login_client(analyst_client, username=analyst.username)
            listed = analyst_client.get("/api/v1/strategies")
            hidden = analyst_client.get(f"/api/v1/strategies/{strategy_id}/versions")
            assert listed.status_code == 200
            assert listed.json()["total"] == 0
            assert hidden.status_code == 404

        owner_history = owner_client.get(f"/api/v1/strategies/{strategy_id}/versions")
        assert owner_history.status_code == 200
        assert owner_history.json()["total"] == 1



def test_mt5_quote_upsert_rejects_out_of_order_and_streams_latest(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-live-quotes.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        now = datetime.now(UTC).replace(microsecond=0)
        payload = {
            "symbol": "XAUUSD",
            "broker_symbol": "XAUUSD.a",
            "timeframe": "M1",
            "terminal_version": "500.6230",
            "state": "QUOTE_AVAILABLE",
            "timestamp_utc": now.isoformat(),
            "bid": "3999.90",
            "ask": "4000.10",
            "last": "4000.00",
            "spread_price": "0.20",
            "age_seconds": 0,
            "current_bar": {
                "timestamp_utc": now.replace(second=0).isoformat(),
                "open": "3999.50",
                "high": "4000.20",
                "low": "3999.40",
                "close": "4000.00",
                "tick_volume": 27,
                "real_volume": 0,
                "spread": 16,
                "is_closed": False,
            },
        }
        published = client.post("/api/v1/mt5/quotes", json=payload)
        assert published.status_code == 200, published.text
        quote = published.json()
        assert quote["state"] == "QUOTE_AVAILABLE"
        assert quote["broker_symbol"] == "XAUUSD.a"
        assert quote["current_bar"]["is_closed"] is False
        assert quote["current_bar"]["tick_volume"] == 27
        assert quote["current_bar"]["real_volume"] == 0
        assert quote["current_bar"]["spread"] == 16
        assert quote["order_execution"] == "NOT_IMPLEMENTED_READ_ONLY_AGENT"

        latest = client.get("/api/v1/mt5/quotes/latest", params={"symbol": "XAUUSD", "timeframe": "M1"})
        assert latest.status_code == 200
        assert latest.json()["bid"] == "3999.9000000000"

        stale_update = {**payload, "timestamp_utc": (now - timedelta(seconds=2)).isoformat()}
        rejected = client.post("/api/v1/mt5/quotes", json=stale_update)
        assert rejected.status_code == 409
        assert rejected.json()["code"] == "OUT_OF_ORDER_QUOTE"

        assert "/api/v1/mt5/quotes/stream" in app.openapi()["paths"]


def test_mt5_quote_routes_require_authentication_and_analyst_or_owner_for_ingest(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-live-quotes-auth.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        unauthenticated = client.get("/api/v1/mt5/quotes/latest")
        assert unauthenticated.status_code == 401

    app = create_app(database_url=f"sqlite:///{tmp_path / 'mt5-live-quotes-viewer.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client, role="viewer")
        denied = client.post("/api/v1/mt5/quotes", json={
            "symbol": "XAUUSD", "broker_symbol": "XAUUSD", "timeframe": "M1",
            "state": "NO_VALID_QUOTE",
        })
        assert denied.status_code == 403


def test_live_quote_response_transitions_to_stale_without_a_new_ingest() -> None:
    from app.api import _live_quote_response
    from app.models import Mt5LiveQuote

    now = datetime.now(UTC)
    record = Mt5LiveQuote(
        symbol="XAUUSD", timeframe="M1", broker_symbol="XAUUSD", state="QUOTE_AVAILABLE",
        timestamp_utc=now - timedelta(seconds=45), received_at=now - timedelta(seconds=45),
        bid="3999.9", ask="4000.1", spread_price="0.2", age_seconds_at_ingest=0,
    )
    response = _live_quote_response(record, max_age_seconds=15)
    assert response.state == "STALE"
    assert response.age_seconds is not None and response.age_seconds >= 45


def test_market_bars_range_honors_tradingview_count_back_without_gaps(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'market-bars-range.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        imported = client.post(
            "/api/v1/datasets/import",
            files={"file": ("sample.csv", sample_csv(), "text/csv")},
            data={
                "name": "Advanced chart countBack fixture",
                "symbol": "XAUUSD",
                "timeframe": "M1",
                "source_timezone": "UTC",
                "classification": "SYNTHETIC",
                "source_label": "Test-only Advanced Charts fixture",
                "assume_all_closed": "false",
            },
        )
        assert imported.status_code == 201, imported.text
        dataset_id = imported.json()["id"]

        lower = int(datetime(2025, 1, 1, 0, 10, tzinfo=UTC).timestamp())
        upper = int(datetime(2025, 1, 1, 0, 12, tzinfo=UTC).timestamp())
        response = client.get("/api/v1/market/bars/range", params={
            "dataset_id": dataset_id,
            "from_utc": lower,
            "to_utc": upper,
            "limit": 10,
            "count_back": 5,
        })
        assert response.status_code == 200, response.text
        bars = response.json()["bars"]
        assert len(bars) == 5
        # CSV fixture contains complete Tick Volume and no Real Volume. The API
        # resolves this once for the entire immutable dataset, not for each page.
        assert response.json()["volume_source"] == "tick_volume"
        timestamps = [datetime.fromisoformat(item["timestamp_utc"].replace("Z", "+00:00")) for item in bars]
        assert timestamps == [datetime(2025, 1, 1, 0, minute, tzinfo=UTC) for minute in range(7, 12)]
        assert timestamps == sorted(set(timestamps))


def test_mt5_tick_ingestion_is_idempotent_and_query_is_chronological(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'market-ticks.db'}", create_schema=True, enable_demo_fixture=False)
    first_tick = {
        "timestamp_utc": "2025-01-01T00:00:00.123Z",
        "bid": "2348.60",
        "ask": "2348.62",
        "last": None,
        "volume": "0",
        "volume_real": "0",
        "flags": 134,
    }
    second_tick = {
        "timestamp_utc": "2025-01-01T00:00:00.456Z",
        "bid": "2348.61",
        "ask": "2348.63",
        "last": "2348.62",
        "volume": "2",
        "volume_real": "0",
        "flags": 135,
    }
    payload = {
        "symbol": "xauusd",
        "broker_symbol": "XAUUSDm",
        "terminal_version": "500.1234",
        "ticks": [first_tick, second_tick, first_tick],
    }

    with TestClient(app) as client:
        authenticate_client(app, client)
        ingested = client.post("/api/v1/mt5/ticks", json=payload)
        assert ingested.status_code == 201, ingested.text
        result = ingested.json()
        assert result["provider_id"] == "mt5_terminal"
        assert result["data_classification"] == "BROKER_REPORTED"
        assert result["received_ticks"] == 3
        assert result["inserted_ticks"] == 2
        assert result["duplicate_ticks"] == 1

        repeated = client.post("/api/v1/mt5/ticks", json=payload)
        assert repeated.status_code == 201, repeated.text
        assert repeated.json()["inserted_ticks"] == 0
        assert repeated.json()["duplicate_ticks"] == 3

        queried = client.get("/api/v1/market/ticks", params={"symbol": "XAUUSD", "limit": 10})
        assert queried.status_code == 200, queried.text
        tick_rows = queried.json()["ticks"]
        assert len(tick_rows) == 2
        assert [row["timestamp_utc"] for row in tick_rows] == sorted(row["timestamp_utc"] for row in tick_rows)
        assert tick_rows[0]["bid"] == "2348.6000000000"
        assert tick_rows[0]["terminal_version"] == "500.1234"
        assert tick_rows[0]["data_classification"] == "BROKER_REPORTED"
        assert "LAST_PRICE_UNAVAILABLE" in tick_rows[0]["quality_flags"]
        assert queried.json()["provider_id"] == "mt5_terminal"

        last_candles = client.get(
            "/api/v1/market/ticks/candles",
            params={
                "symbol": "XAUUSD",
                "from_utc": "2025-01-01T00:00:00Z",
                "to_utc": "2025-01-01T00:01:00Z",
                "timeframe": "M1",
                "price_basis": "LAST",
            },
        )
        midpoint_candles = client.get(
            "/api/v1/market/ticks/candles",
            params={
                "symbol": "XAUUSD",
                "from_utc": "2025-01-01T00:00:00Z",
                "to_utc": "2025-01-01T00:01:00Z",
                "timeframe": "M1",
                "price_basis": "MID",
            },
        )
        assert last_candles.status_code == 200, last_candles.text
        assert last_candles.json()["data_classification"] == "BROKER_REPORTED"
        assert last_candles.json()["candles"][0]["tick_count"] == 1
        assert midpoint_candles.status_code == 200, midpoint_candles.text
        assert midpoint_candles.json()["data_classification"] == "ESTIMATED"
        assert midpoint_candles.json()["candles"][0]["tick_count"] == 2
        assert midpoint_candles.json()["candles"][0]["open"] == "2348.6100000000"

        bounded = client.get(
            "/api/v1/market/ticks",
            params={"symbol": "XAUUSD", "after_utc": "2025-01-01T00:00:00.2Z"},
        )
        assert bounded.status_code == 200
        assert len(bounded.json()["ticks"]) == 1

    with Session(app.state.engine) as db:
        tick_audit = db.scalars(select(AuditEvent).where(AuditEvent.event_type == "provider.mt5_ticks_ingested")).all()
    assert len(tick_audit) == 2


def test_mt5_tick_ingestion_rejects_crossed_market_and_timezone_naive_query(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'market-ticks-invalid.db'}", create_schema=True, enable_demo_fixture=False)
    with TestClient(app) as client:
        authenticate_client(app, client)
        crossed = client.post(
            "/api/v1/mt5/ticks",
            json={
                "symbol": "XAUUSD",
                "broker_symbol": "XAUUSDm",
                "ticks": [{
                    "timestamp_utc": "2025-01-01T00:00:00Z",
                    "bid": "2348.70",
                    "ask": "2348.60",
                    "flags": 0,
                }],
            },
        )
        naive = client.get("/api/v1/market/ticks?after_utc=2025-01-01T00:00:00")
    assert crossed.status_code == 422
    assert naive.status_code == 422
    assert naive.json()["code"] == "INVALID_TICK_CURSOR"


def test_mt5_tick_ingestion_marks_future_source_clock(tmp_path) -> None:
    app = create_app(database_url=f"sqlite:///{tmp_path / 'market-ticks-clock-skew.db'}", create_schema=True, enable_demo_fixture=False)
    source_timestamp = datetime.now(UTC) + timedelta(seconds=60)
    payload = {
        "symbol": "XAUUSD",
        "broker_symbol": "XAUUSDm",
        "ticks": [{
            "timestamp_utc": source_timestamp.isoformat(),
            "bid": "2348.60",
            "ask": "2348.62",
            "flags": 2,
        }],
    }

    with TestClient(app) as client:
        authenticate_client(app, client)
        response = client.post("/api/v1/mt5/ticks", json=payload)
        assert response.status_code == 201, response.text
        queried = client.get("/api/v1/market/ticks", params={"symbol": "XAUUSD"})
        assert queried.status_code == 200, queried.text
        flags = queried.json()["ticks"][0]["quality_flags"]
        assert "SOURCE_CLOCK_AHEAD" in flags
