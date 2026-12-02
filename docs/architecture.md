# Architecture

## هدف Release 1

Modular monolith با مرزهای واضح؛ API و Worker آینده مصرف‌کنندهٔ Domain باشند. Live order execution خارج از نسخه ۱ است.

## اجزا

- **Web (`apps/web`)**: UI/interaction؛ بدون محاسبات مستقل سیگنال، دسترسی DB یا نگهداری Secret.
- **API (`services/api`)**: HTTP validation, error envelope, orchestration، داده و persistence.
- **Market-data domain**: parsing، timezone normalization، OHLC invariants، provenance/hash و quality summary.
- **Strategy domain**: declarative Pydantic StrategySpec، نسخه و hash؛ تنها ماژول اجراشونده EMA_CROSSOVER.
- **Backtest domain**: موتور deterministic، execution assumptions و metrics.
- **PostgreSQL**: DB پیشنهادی Compose؛ SQLite برای توسعه/test محلی.
- **MT5 Agent (`services/mt5-agent`)**: process مستقل Python روی Windows میزبان؛ فقط health، symbol lookup، contract metadata، quote diagnostics و snapshot کردن کندل‌های بسته را می‌خواند. API داخل Docker مستقیماً MT5 را import نمی‌کند.
- **Worker / AI adapter**: هنوز برای اجرای Jobهای طولانی و AI پیاده‌سازی نشده‌اند.

## جریان داده

`CSV import or Windows MT5 read-only agent → parse/validate → immutable Dataset Snapshot + manifest/hash → market_bars → chart → StrategySpec validation → synchronous backtest → trades/equity/metrics`

MT5 Agent با Session Cookie و CSRF از API احراز هویت می‌کند و Snapshot کندل‌های بسته را به `POST /api/v1/mt5/snapshots` می‌فرستد. `GET /api/v1/mt5/status` زمان و مشخصات آخرین Snapshot را گزارش می‌دهد؛ اتصال جاری ترمینال از API پایش نمی‌شود و نباید از وجود Snapshot نتیجه گرفت که Quote زنده در دسترس است. جزئیات در `docs/mt5-setup.md` و ADR-006 آمده‌اند.

داده synthetic، داده کاربر و داده Provider باید از نظر classification/source label جدا بمانند. در این نسخه دمو با عمل صریح کاربر بارگذاری می‌شود.

## اصول

1. UI منبع حقیقت مالی نیست.
2. Timestamp داخلی UTC و timezone منبع ثبت می‌شود.
3. Null به صفر تبدیل نمی‌شود.
4. ماژول بدون داده لازم باید disabled با دلیل باشد.
5. هیچ اجرای آزاد کد تولیدشده توسط AI وجود ندارد.
6. تست و benchmark پیش‌نیاز انتخاب زیرساخت پیچیده‌اند؛ Redis/Kubernetes/Microservices پیش‌فرض نیستند.
7. نسخه Dataset، Strategy hash، Engine version و Execution Model با نتیجه بک‌تست ذخیره می‌شوند.

## شکاف‌های معماری

Agent خواندنی MT5 و مسیر دریافت Snapshot پیاده شده‌اند، اما هنوز روی ترمینال/بروکر واقعی اعتبارسنجی نشده‌اند. Sync فعلی snapshot کامل و immutable است، نه incremental; worker/job queue، quote persistence، data retention، AI adapter و export bundle همچنان باقی‌اند. CI مسیرهای PostgreSQL را تعریف می‌کند، ولی PostgreSQL/Compose مقصد و build/typecheck/lint کامل Web هنوز باید روی محیط دارای وابستگی‌ها اجرا شوند.
