# Data Dictionary

## Dataset

- `id`: UUID string.
- `symbol`: نماد استاندارد مورد تحلیل، مثلاً `XAUUSD`؛ نام بروکر جداست.
- `timeframe`: timeframe metadata از فرم کاربر؛ API این نسخه تمام تغییرات/تبدیل timeframe را انجام نمی‌دهد.
- `classification`: `USER_SUPPLIED` یا `SYNTHETIC`.
- `source_label`: توضیح قابل مشاهدهٔ منبع؛ این متن به معنی تأیید مستقل اصالت Provider نیست.
- `source_timezone`: timezone ورودی معتبر IANA/UTC که برای تبدیل timestamp naive استفاده می‌شود.
- `raw_sha256`: hash بایت‌های فایل خام.
- `canonical_sha256`: hash سری دادهٔ canonical‌شده.
- `quality_status/quality_summary`: پرچم‌های مسئله و metadata. در Snapshotهای MT5، `quality_summary.source_metadata` شامل Provider name، broker symbol، نسخه گزارش‌شده ترمینال، Contract Spec گزارش‌شده، `spread_unit=BROKER_POINTS`، `bars_are_closed_only=true` و `sync_mode=IMMUTABLE_SNAPSHOT` است.
- `bar_count`, `start_time_utc`, `end_time_utc`: coverage واردشده.

## Market bar

- `timestamp_utc`: زمان کندل تبدیل‌شده به UTC.
- `open/high/low/close`: قیمت Decimal؛ high/low باید OHLC invariantها را پاس کنند.
- `tick_volume`: تعداد tickهای ثبت‌شده توسط Provider، نه لزوماً حجم تجمیعی بازار جهانی.
- `real_volume`: در صورت ارائهٔ منبع؛ null در نبود داده.
- `spread`: مقدار ارائه‌شدهٔ منبع با واحدی که Provider باید مستند کند؛ در Snapshot عامل MT5 واحد آن `BROKER_POINTS` است و نباید بدون ضرب/تبدیل صریح با `point` به واحد قیمت تفسیر شود. موتور فعلی از مدل هزینهٔ مستقل و صریح استفاده می‌کند، نه این ستون.
- `is_closed`: `true` کندل بسته، `false` ناقص و `null` نامعلوم. موتور بک‌تست فقط `true` را می‌پذیرد.

## Instrument / broker contract

عامل MT5 می‌تواند `contract_size_units_per_lot`, `point`, `tick_size`, `tick_value`, `digits` و ارزهای base/profit/margin را از Terminal گزارش کند. این مقادیر با label `SPEC_REPORTED_BY_MT5_TERMINAL` داده می‌شوند، نه به‌عنوان اطلاعات broker-attested؛ zero/missing به `null` تبدیل می‌شود. Swap، lot step، margin rules و تأیید مستقل قرارداد هنوز خودکار دریافت نمی‌شوند و مشخصات گزارش‌شده باید با منبع بروکر بررسی شوند.

## Truthfulness

null را به صفر تبدیل نکنید. OHLC-only را Tick/Order Flow معرفی نکنید. Futures proxy را XAUUSD spot واقعی جا نزنید.


## Numeric precision and canonical hashes

Price and spread columns are constrained to the persistence contract `NUMERIC(24,10)`; tick/real volume columns use `NUMERIC(28,8)`. Inputs exceeding these precision/scale bounds are rejected before persistence so PostgreSQL does not silently round a value while the Dataset manifest stores a hash of the original input. Trailing zeroes are normalized when generating the canonical Dataset SHA-256; the raw file hash remains byte-exact.
