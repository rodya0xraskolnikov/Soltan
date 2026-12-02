import csv
import hashlib
import io
import json
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


TIMEFRAME_MINUTES: dict[str, int] = {
    "M1": 1,
    "M5": 5,
    "M15": 15,
    "M30": 30,
    "H1": 60,
    "H4": 240,
    "D1": 1440,
}
REQUIRED_COLUMNS = {"timestamp", "open", "high", "low", "close"}
TIMESTAMP_ALIASES = {"timestamp", "timestamp_utc", "datetime", "date_time", "time", "date"}
OPTIONAL_NUMERIC_COLUMNS = {"tick_volume", "real_volume", "spread"}
NUMERIC_COLUMN_LIMITS: dict[str, tuple[int, int]] = {
    "open": (24, 10),
    "high": (24, 10),
    "low": (24, 10),
    "close": (24, 10),
    "spread": (24, 10),
    "tick_volume": (28, 8),
    "real_volume": (28, 8),
}
MAX_ISSUES_RETURNED = 100


class DataImportError(ValueError):
    def __init__(self, message: str, *, code: str = "DATA_IMPORT_INVALID", details: list[dict[str, Any]] | None = None):
        super().__init__(message)
        self.code = code
        self.details = details or []


@dataclass(frozen=True, slots=True)
class ParsedBar:
    timestamp_utc: datetime
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    tick_volume: Decimal | None
    real_volume: Decimal | None
    spread: Decimal | None
    is_closed: bool | None


@dataclass(frozen=True, slots=True)
class ParsedDataset:
    bars: list[ParsedBar]
    raw_sha256: str
    canonical_sha256: str
    source_timezone: str
    quality_status: str
    quality_summary: dict[str, Any]


def _header_name(value: str) -> str:
    return value.strip().lower().replace(" ", "_").replace("-", "_")


def _parse_decimal(value: str | None, *, row_number: int, column: str, required: bool = False) -> Decimal | None:
    if value is None or value.strip() == "":
        if required:
            raise DataImportError(
                f"مقدار ستون {column} در ردیف {row_number} خالی است.",
                details=[{"row": row_number, "column": column, "code": "REQUIRED_VALUE_MISSING"}],
            )
        return None
    try:
        parsed = Decimal(value.strip())
    except (InvalidOperation, ValueError) as exc:
        raise DataImportError(
            f"مقدار ستون {column} در ردیف {row_number} عدد معتبر نیست.",
            details=[{"row": row_number, "column": column, "code": "INVALID_NUMBER"}],
        ) from exc
    if not parsed.is_finite():
        raise DataImportError(
            f"مقدار غیرمتناهی در ستون {column} و ردیف {row_number} مجاز نیست.",
            details=[{"row": row_number, "column": column, "code": "NON_FINITE_NUMBER"}],
        )
    precision, scale = NUMERIC_COLUMN_LIMITS[column]
    if parsed != 0:
        digits = list(parsed.as_tuple().digits)
        exponent = parsed.as_tuple().exponent
        while digits and digits[-1] == 0:
            digits.pop()
            exponent += 1
        integer_digits = max(len(digits) + exponent, 0)
        fractional_digits = max(-exponent, 0)
        if integer_digits > precision - scale:
            raise DataImportError(
                f"مقدار ستون {column} در ردیف {row_number} از ظرفیت عددی پایگاه داده بزرگ‌تر است.",
                code="NUMERIC_PRECISION_EXCEEDED",
                details=[{"row": row_number, "column": column, "code": "NUMERIC_PRECISION_EXCEEDED"}],
            )
        if fractional_digits > scale:
            raise DataImportError(
                f"تعداد اعشار ستون {column} در ردیف {row_number} بیشتر از {scale} رقم است.",
                code="NUMERIC_SCALE_EXCEEDED",
                details=[{"row": row_number, "column": column, "max_scale": scale, "code": "NUMERIC_SCALE_EXCEEDED"}],
            )
    return parsed


def _canonical_decimal(value: Decimal | None) -> str | None:
    """Represent equal finite Decimals identically without context rounding."""
    if value is None or value == 0:
        return "0" if value is not None else None
    parts = value.as_tuple()
    digits = list(parts.digits)
    exponent = parts.exponent
    while digits and digits[-1] == 0:
        digits.pop()
        exponent += 1
    digit_text = "".join(str(digit) for digit in digits) or "0"
    if exponent >= 0:
        number = digit_text + ("0" * exponent)
    else:
        decimal_position = len(digit_text) + exponent
        if decimal_position > 0:
            number = f"{digit_text[:decimal_position]}.{digit_text[decimal_position:]}"
        else:
            number = f"0.{('0' * -decimal_position)}{digit_text}"
    return f"-{number}" if parts.sign else number


def _parse_closed(value: str | None, *, assume_all_closed: bool, row_number: int) -> bool | None:
    if value is None or value.strip() == "":
        return True if assume_all_closed else None
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "y", "closed"}:
        return True
    if normalized in {"0", "false", "no", "n", "open", "incomplete"}:
        return False
    raise DataImportError(
        f"وضعیت بسته‌بودن کندل در ردیف {row_number} معتبر نیست.",
        details=[{"row": row_number, "column": "is_closed", "code": "INVALID_BOOLEAN"}],
    )


def _parse_timestamp(value: str, *, source_tz: ZoneInfo, row_number: int) -> datetime:
    try:
        result = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise DataImportError(
            f"Timestamp در ردیف {row_number} باید ISO-8601 قابل‌خواندن باشد.",
            details=[{"row": row_number, "column": "timestamp", "code": "INVALID_TIMESTAMP"}],
        ) from exc
    if result.tzinfo is None:
        local_fold_0 = result.replace(tzinfo=source_tz, fold=0)
        local_fold_1 = result.replace(tzinfo=source_tz, fold=1)
        roundtrip_0 = local_fold_0.astimezone(UTC).astimezone(source_tz).replace(tzinfo=None)
        roundtrip_1 = local_fold_1.astimezone(UTC).astimezone(source_tz).replace(tzinfo=None)
        if roundtrip_0 != result or roundtrip_1 != result:
            raise DataImportError(
                f"Timestamp محلی در ردیف {row_number} به‌علت تغییر ساعت معتبر نیست.",
                code="NONEXISTENT_LOCAL_TIMESTAMP",
                details=[{"row": row_number, "column": "timestamp", "code": "NONEXISTENT_LOCAL_TIMESTAMP"}],
            )
        if local_fold_0.utcoffset() != local_fold_1.utcoffset():
            raise DataImportError(
                f"Timestamp محلی مبهم در ردیف {row_number} است؛ برای ساعت تکرارشونده DST، offset صریح UTC وارد کنید.",
                code="AMBIGUOUS_LOCAL_TIMESTAMP",
                details=[{"row": row_number, "column": "timestamp", "code": "AMBIGUOUS_LOCAL_TIMESTAMP"}],
            )
        result = local_fold_0
    return result.astimezone(UTC)


def _iter_csv_rows(reader: Any) -> Iterator[dict[str | None, Any]]:
    try:
        yield from reader
    except csv.Error as exc:
        raise DataImportError(
            "ساختار CSV معتبر نیست؛ کوتیشن‌ها و جداکننده‌های فایل را بررسی کنید.",
            code="MALFORMED_CSV",
        ) from exc


def parse_ohlc_csv(
    content: bytes,
    *,
    source_timezone: str = "UTC",
    assume_all_closed: bool = False,
    max_rows: int = 200_000,
) -> ParsedDataset:
    if not content:
        raise DataImportError("فایل CSV خالی است.", code="EMPTY_FILE")
    try:
        decoded = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise DataImportError("فایل باید با UTF-8 یا UTF-8 BOM ذخیره شده باشد.", code="INVALID_ENCODING") from exc
    try:
        source_tz = ZoneInfo(source_timezone)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise DataImportError("Timezone منبع معتبر نیست.", code="INVALID_TIMEZONE") from exc

    reader = csv.DictReader(io.StringIO(decoded, newline=""), strict=True)
    if not reader.fieldnames:
        raise DataImportError("سطر عنوان ستون‌ها در CSV وجود ندارد.", code="MISSING_HEADER")

    original_headers = reader.fieldnames
    normalized_headers = [_header_name(header or "") for header in original_headers]
    mapped_headers: dict[str, str] = {}
    for original, normalized in zip(original_headers, normalized_headers, strict=True):
        canonical = "timestamp" if normalized in TIMESTAMP_ALIASES else normalized
        if canonical in mapped_headers:
            raise DataImportError("نام دو ستون پس از نرمال‌سازی تکراری شده است.", code="DUPLICATE_HEADER")
        mapped_headers[canonical] = original

    missing = sorted(REQUIRED_COLUMNS - set(mapped_headers))
    if missing:
        raise DataImportError(
            "ستون‌های ضروری OHLC در فایل وجود ندارند.",
            code="REQUIRED_COLUMNS_MISSING",
            details=[{"column": name, "code": "REQUIRED_COLUMN_MISSING"} for name in missing],
        )

    bars: list[ParsedBar] = []
    issue_counts: dict[str, int] = {}
    last_seen: datetime | None = None
    seen_timestamps: set[datetime] = set()
    max_issues: list[dict[str, Any]] = []

    for row_number, raw_row in enumerate(_iter_csv_rows(reader), start=2):
        if row_number - 1 > max_rows:
            raise DataImportError(f"تعداد ردیف‌ها از سقف مجاز {max_rows:,} بیشتر است.", code="ROW_LIMIT_EXCEEDED")
        extra_cells = raw_row.get(None)
        if extra_cells:
            raise DataImportError(
                f"تعداد فیلدهای ردیف {row_number} بیشتر از تعداد ستون‌های Header است.",
                code="ROW_WIDTH_MISMATCH",
                details=[{"row": row_number, "code": "EXTRA_FIELDS", "count": len(extra_cells)}],
            )
        if not raw_row or all(value is None or not value.strip() for value in raw_row.values()):
            continue
        row = {
            key: raw_row.get(header)
            for key, header in mapped_headers.items()
        }
        timestamp = _parse_timestamp(row.get("timestamp") or "", source_tz=source_tz, row_number=row_number)
        if timestamp in seen_timestamps:
            raise DataImportError(
                f"Timestamp تکراری در ردیف {row_number} وجود دارد؛ رفع ابهام قبل از واردسازی الزامی است.",
                code="DUPLICATE_TIMESTAMP",
                details=[{"row": row_number, "code": "DUPLICATE_TIMESTAMP", "timestamp_utc": timestamp.isoformat()}],
            )
        seen_timestamps.add(timestamp)
        if last_seen is not None and timestamp <= last_seen:
            issue_counts["NON_MONOTONIC_INPUT"] = issue_counts.get("NON_MONOTONIC_INPUT", 0) + 1
            if len(max_issues) < MAX_ISSUES_RETURNED:
                max_issues.append({"code": "NON_MONOTONIC_INPUT", "row": row_number, "severity": "warning"})
        last_seen = timestamp

        parsed_values = {
            key: _parse_decimal(row.get(key), row_number=row_number, column=key, required=True)
            for key in ("open", "high", "low", "close")
        }
        open_price = parsed_values["open"]
        high = parsed_values["high"]
        low = parsed_values["low"]
        close = parsed_values["close"]
        assert open_price is not None and high is not None and low is not None and close is not None
        if min(open_price, high, low, close) < 0:
            raise DataImportError(
                f"قیمت منفی در ردیف {row_number} برای این Import مجاز نیست.",
                details=[{"row": row_number, "code": "NEGATIVE_PRICE"}],
            )
        if high < max(open_price, close, low) or low > min(open_price, close, high):
            raise DataImportError(
                f"قواعد OHLC در ردیف {row_number} نقض شده است.",
                code="OHLC_INVARIANT_VIOLATION",
                details=[{"row": row_number, "code": "OHLC_INVARIANT_VIOLATION"}],
            )

        optional: dict[str, Decimal | None] = {}
        for name in OPTIONAL_NUMERIC_COLUMNS:
            optional[name] = _parse_decimal(row.get(name), row_number=row_number, column=name)
            if optional[name] is not None and optional[name] < 0:
                raise DataImportError(
                    f"مقدار منفی ستون {name} در ردیف {row_number} مجاز نیست.",
                    details=[{"row": row_number, "column": name, "code": "NEGATIVE_VALUE"}],
                )

        closed_value = row.get("is_closed")
        is_closed = _parse_closed(closed_value, assume_all_closed=assume_all_closed, row_number=row_number)
        bars.append(
            ParsedBar(
                timestamp_utc=timestamp,
                open=open_price,
                high=high,
                low=low,
                close=close,
                tick_volume=optional["tick_volume"],
                real_volume=optional["real_volume"],
                spread=optional["spread"],
                is_closed=is_closed,
            )
        )

    if len(bars) < 2:
        raise DataImportError("حداقل دو کندل معتبر برای Dataset لازم است.", code="INSUFFICIENT_BARS")

    bars.sort(key=lambda bar: bar.timestamp_utc)
    if any(bar.is_closed is None for bar in bars):
        issue_counts["CLOSED_STATE_UNKNOWN"] = sum(bar.is_closed is None for bar in bars)
        if len(max_issues) < MAX_ISSUES_RETURNED:
            max_issues.append({"code": "CLOSED_STATE_UNKNOWN", "severity": "warning"})
    if any(bar.is_closed is False for bar in bars):
        issue_counts["INCOMPLETE_BARS_PRESENT"] = sum(bar.is_closed is False for bar in bars)
        if len(max_issues) < MAX_ISSUES_RETURNED:
            max_issues.append({"code": "INCOMPLETE_BARS_PRESENT", "severity": "warning"})

    canonical_rows = [
        {
            "timestamp_utc": bar.timestamp_utc.isoformat(),
            "open": _canonical_decimal(bar.open), "high": _canonical_decimal(bar.high),
            "low": _canonical_decimal(bar.low), "close": _canonical_decimal(bar.close),
            "tick_volume": _canonical_decimal(bar.tick_volume),
            "real_volume": _canonical_decimal(bar.real_volume),
            "spread": _canonical_decimal(bar.spread),
            "is_closed": bar.is_closed,
        }
        for bar in bars
    ]
    canonical_json = json.dumps(canonical_rows, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    canonical_hash = hashlib.sha256(canonical_json.encode("utf-8")).hexdigest()
    quality_status = "WARNING" if issue_counts else "VALIDATED"

    return ParsedDataset(
        bars=bars,
        raw_sha256=hashlib.sha256(content).hexdigest(),
        canonical_sha256=canonical_hash,
        source_timezone=source_timezone,
        quality_status=quality_status,
        quality_summary={
            "status": quality_status,
            "bar_count": len(bars),
            "closed_bars": sum(bar.is_closed is True for bar in bars),
            "open_bars": sum(bar.is_closed is False for bar in bars),
            "unknown_closed_state_bars": sum(bar.is_closed is None for bar in bars),
            "issue_counts": issue_counts,
            "issues": max_issues,
            "issues_truncated": sum(issue_counts.values()) > len(max_issues),
            "time_order_normalized": bool(issue_counts.get("NON_MONOTONIC_INPUT", 0)),
            "price_volume_semantics": "tick_volume, real_volume and spread are retained separately; missing values remain null",
        },
    )


def expected_gap_count(bars: list[ParsedBar], timeframe: str) -> int:
    minutes = TIMEFRAME_MINUTES.get(timeframe)
    if minutes is None:
        return 0
    expected = timedelta(minutes=minutes)
    return sum(
        1 for previous, current in zip(bars, bars[1:])
        if current.timestamp_utc - previous.timestamp_utc > expected * 2
    )
