from datetime import UTC, datetime
from decimal import Decimal

import pytest

from app.domain.market_data import DataImportError, parse_ohlc_csv


def test_valid_csv_normalizes_timezone_and_keeps_missing_volume_null() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close,tick_volume,is_closed\n"
        "2025-01-01T09:00:00+03:30,10,12,9,11,,true\n"
        "2025-01-01T09:01:00+03:30,11,13,10,12,45,true\n"
    ).encode()
    parsed = parse_ohlc_csv(csv_bytes, source_timezone="Asia/Tehran")

    assert len(parsed.bars) == 2
    assert parsed.bars[0].timestamp_utc == datetime(2025, 1, 1, 5, 30, tzinfo=UTC)
    assert parsed.bars[0].tick_volume is None
    assert parsed.bars[1].tick_volume == Decimal("45")
    assert parsed.quality_status == "VALIDATED"


def test_duplicate_timestamps_are_rejected_instead_of_silently_deduplicated() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close,is_closed\n"
        "2025-01-01T00:00:00Z,10,12,9,11,true\n"
        "2025-01-01T00:00:00Z,11,13,10,12,true\n"
    ).encode()
    with pytest.raises(DataImportError, match="تکراری") as error:
        parse_ohlc_csv(csv_bytes)
    assert error.value.code == "DUPLICATE_TIMESTAMP"


def test_invalid_ohlc_is_rejected() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close,is_closed\n"
        "2025-01-01T00:00:00Z,10,9,8,11,true\n"
        "2025-01-01T00:01:00Z,11,12,10,11,true\n"
    ).encode()
    with pytest.raises(DataImportError) as error:
        parse_ohlc_csv(csv_bytes)
    assert error.value.code == "OHLC_INVARIANT_VIOLATION"


def test_closed_state_is_unknown_without_explicit_source_column_or_confirmation() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close\n"
        "2025-01-01T00:00:00Z,10,12,9,11\n"
        "2025-01-01T00:01:00Z,11,13,10,12\n"
    ).encode()
    parsed = parse_ohlc_csv(csv_bytes, assume_all_closed=False)
    assert all(bar.is_closed is None for bar in parsed.bars)
    assert parsed.quality_summary["issue_counts"]["CLOSED_STATE_UNKNOWN"] == 2
    assert parsed.quality_status == "WARNING"


def test_ambiguous_local_timestamp_requires_explicit_utc_offset() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close\n"
        "2025-10-26T02:30:00,10,12,9,11\n"
        "2025-10-26T02:31:00,11,13,10,12\n"
    ).encode()
    with pytest.raises(DataImportError) as error:
        parse_ohlc_csv(csv_bytes, source_timezone="Europe/Berlin")
    assert error.value.code == "AMBIGUOUS_LOCAL_TIMESTAMP"


def test_nonexistent_dst_timestamp_is_rejected() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close\n"
        "2025-03-30T02:30:00,10,12,9,11\n"
        "2025-03-30T02:31:00,11,13,10,12\n"
    ).encode()
    with pytest.raises(DataImportError) as error:
        parse_ohlc_csv(csv_bytes, source_timezone="Europe/Berlin")
    assert error.value.code == "NONEXISTENT_LOCAL_TIMESTAMP"


def test_rows_with_extra_csv_cells_are_rejected_cleanly() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close\n"
        "2025-01-01T00:00:00Z,10,12,9,11,unexpected\n"
        "2025-01-01T00:01:00Z,11,13,10,12\n"
    ).encode()
    with pytest.raises(DataImportError) as error:
        parse_ohlc_csv(csv_bytes)
    assert error.value.code == "ROW_WIDTH_MISMATCH"


def test_malformed_csv_quotes_return_domain_error_not_raw_csv_exception() -> None:
    csv_bytes = (
        "timestamp,open,high,low,close\n"
        '"2025-01-01T00:00:00Z,10,12,9,11\n'
        "2025-01-01T00:01:00Z,11,13,10,12\n"
    ).encode()
    with pytest.raises(DataImportError) as error:
        parse_ohlc_csv(csv_bytes)
    assert error.value.code == "MALFORMED_CSV"


def test_canonical_hash_normalizes_equivalent_decimal_formats() -> None:
    first = parse_ohlc_csv((
        "timestamp,open,high,low,close,is_closed\n"
        "2025-01-01T00:00:00Z,10.0,12.00,9.000,11.0,true\n"
        "2025-01-01T00:01:00Z,11.0,13.00,10.000,12.0,true\n"
    ).encode())
    second = parse_ohlc_csv((
        "timestamp,open,high,low,close,is_closed\n"
        "2025-01-01T00:00:00+00:00,10,12,9,11,true\n"
        "2025-01-01T00:01:00+00:00,11,13,10,12,true\n"
    ).encode())
    assert first.raw_sha256 != second.raw_sha256
    assert first.canonical_sha256 == second.canonical_sha256


def test_numeric_precision_beyond_database_contract_is_rejected() -> None:
    content = (
        "timestamp,open,high,low,close,is_closed\n"
        "2025-01-01T00:00:00Z,10.12345678901,12,9,11,true\n"
        "2025-01-01T00:01:00Z,11,13,10,12,true\n"
    ).encode()
    with pytest.raises(DataImportError) as error:
        parse_ohlc_csv(content)
    assert error.value.code == "NUMERIC_SCALE_EXCEEDED"
