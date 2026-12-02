# ADR-006 — Agent خواندنی MT5 روی Windows میزبان

- **Status:** Accepted for initial read-only snapshot integration
- **Date:** 2026-10-22

## Context

کتابخانه Python رسمی MetaTrader 5 از طریق IPC به Terminal نصب‌شده متصل می‌شود. API در Compose روی Linux اجرا می‌شود و نباید به Terminal از راه Docker وابسته باشد. Release 1 نیز ارسال سفارش زنده را ممنوع می‌کند.

## Decision

- Agent در `services/mt5-agent`، روی Windows میزبان اجرا می‌شود.
- اتصال از طریق یک Gateway محدود به `initialize`, `shutdown`, `terminal_info`, `version`, `symbols_get`, `symbol_info`, `symbol_info_tick`, و `copy_rates_from_pos` انجام می‌شود.
- متدهای order placement عمداً در Interface وجود ندارند.
- فقط کندل‌های کامل از موقعیت شروع 1 خوانده می‌شوند؛ Timestamp به UTC normalize می‌شود و اعتبارسنجی OHLC، یکتایی زمانی و شمارش محدود اعمال می‌شود.
- Agent با API از طریق Session Cookie/CSRF احراز هویت می‌کند و Snapshot را به Endpoint نقش‌محافظت‌شده می‌فرستد. ترجیح با حساب API دارای نقش `analyst` است.
- API یک Dataset Snapshot مستقل ذخیره می‌کند؛ تکرار Snapshot کاملاً یکسان با همان metadata، Dataset تکراری ایجاد نمی‌کند.
- منبع همچنان `USER_SUPPLIED` و provenance صریحاً `USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED` است، زیرا API نمی‌تواند ادعای Agent را مستقل از ترمینال ثابت کند.

## Consequences

- API Docker image نیازی به نصب MetaTrader5 ندارد.
- برای ترمینال واقعی باید یک Windows host و آزمون عملی لازم باشد.
- در نسخه فعلی sync یک Snapshot کامل و محدود است؛ Cursor افزایشی/Retention/Worker هنوز پیاده نشده‌اند و نباید Agent را هر دقیقه زمان‌بندی کرد.
- وضعیت `SNAPSHOT_AVAILABLE` اثبات اتصال کنونی نیست؛ API صریحاً `NOT_PROBED_BY_API` گزارش می‌کند.
