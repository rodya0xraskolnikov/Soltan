# Phase 1 — جریان‌های کاربری مرجع

**وضعیت:** تعریف‌شده برای طراحی و تست؛ این سند به معنی اجرای End-to-End نیست.  
**اصول مشترک:** هیچ مرحله‌ای قیمت/سیگنال/نتیجه ساختگی نمایش نمی‌دهد؛ عملیات mutation از سمت API مجوزسنجی می‌شود؛ timestamps با UTC ذخیره می‌شوند و Source/Classification همیشه قابل مشاهده است.

## UF-01 — ورود و شروع پژوهش محلی

- **Actor:** owner/analyst.
- **پیش‌شرط:** API و DB آماده‌اند؛ حساب توسط CLI امن ایجاد شده است.
- **مسیر اصلی:** ورود → دریافت Session → مشاهده وضعیت سرویس/DB → رفتن به Dataset.
- **جایگزین/خطا:** اعتبار نامعتبر، Session منقضی، CSRF/Origin نامعتبر، DB unavailable یا Migration ناقص → پیام خطای قابل فهم، بدون افشای Secret؛ Mutation انجام نشود.
- **معیار قبولی:** API، نه فقط UI، نقش‌ها را اعمال می‌کند؛ cookie امن است؛ Viewer نمی‌تواند Mutation کند.
- **مدرک تست:** `services/api/tests/test_auth.py`, `test_api.py`; E2E مرورگر هنوز باید اجرا شود.

## UF-02 — Import و دروازه کیفیت Dataset

- **Actor:** owner/analyst.
- **ورودی:** CSV، ستون‌های پشتیبانی‌شده، Symbol، Timeframe، timezone/source و طبقه‌بندی.
- **مسیر اصلی:** انتخاب فایل → Parse → بررسی ساختار و زمان → بررسی invariants OHLC/تکرار/گپ/کندل ناقص → ذخیره Snapshot و manifest/hash → مشاهده نتیجه کیفیت.
- **جایگزین/خطا:** فایل خراب/خالی، timezone نامعتبر، داده تکراری یا OHLC نامعتبر → رد یا Flag با علت؛ هیچ اصلاح خاموشی که سابقه داده را تغییر دهد مجاز نیست.
- **Stateها:** Loading هنگام import؛ Empty در نبود Dataset؛ Error با request ID؛ Stale برای Snapshot قدیمی؛ Disabled در نبود مجوز/فرمت/داده مناسب.
- **معیار قبولی:** طبقه‌بندی و Source اجباری/روشن، Hash تکرارپذیر و summary قابل مشاهده؛ داده Synthetic فقط با برچسب صریح.
- **مدرک تست:** `services/api/tests/test_market_data.py`, `test_api.py` و Integration با DB هدف.

## UF-03 — MT5 Read-only Snapshot (اختیاری)

- **Actor:** owner/analyst با Agent پیکربندی‌شده.
- **ورودی:** اتصال Windows MT5، نام نماد واقعی بروکر و بازه کندل‌های بسته.
- **مسیر اصلی:** بررسی Health و Symbol Spec → Snapshot کندل بسته → اعتبارسنجی در API → manifest/source/timestamp → نمودار.
- **خطا/توقف:** terminal قطع، credential نامعتبر، mapping مبهم، spec ناقص، Snapshot قدیمی یا mismatch → `BLOCKED/STALE/DATA_INSUFFICIENT` با دلیل. اتصال تاریخی، Quote پیوسته محسوب نمی‌شود.
- **معیار قبولی:** تأیید روی ترمینال واقعی، source provenance، closed-bar validation و Snapshot تازه؛ در نبود ترمینال نتیجه `NOT RUN` است.
- **مدرک تست:** `services/mt5-agent/tests/*` و تست‌های API snapshot؛ تست gateway fake جای تأیید بروکر واقعی نیست.

## UF-04 — بررسی و ساخت StrategySpec

- **Actor:** analyst/owner.
- **ورودی:** قواعد پارامتری و عددی، Timeframe، نماد، فیلترها، الزامات داده و مدل ریسک/خروج.
- **مسیر اصلی:** انتخاب نوع پیاده‌سازی‌شده → ورود پارامتر → اعتبارسنجی Schema/منطق/وابستگی داده → نمایش قواعد پشتیبانی‌شده و unsupported → ذخیره نسخه/hash.
- **خطا:** اصطلاح مبهم، پارامتر اضافی، تاریخچه ناکافی، ترکیب ناقص یا نیاز داده ناموجود → عدم فعال‌سازی؛ توضیح علت.
- **معیار قبولی:** هیچ Python/`eval` اجرا نمی‌شود؛ نسخه قبلی immutable می‌ماند؛ خروجی با `StrategySpec`/OpenAPI سازگار است.
- **مدرک تست:** `services/api/tests/test_quant_phase09.py`, `test_strategy_version_migration.py`, contract snapshot checks.

## UF-05 — Chart و بررسی provenance

- **Actor:** analyst/viewer.
- **مسیر اصلی:** انتخاب Dataset → مشاهده Symbol/Timeframe/منبع/زمان آخرین کندل → پیمایش تاریخچه → نمایش اندیکاتور/Signal Marker فقط از داده یا رکورد واقعی.
- **خطا:** Dataset خالی، API خطا، کندل قدیمی، منبع ناقص یا اندیکاتور به داده نیازمند → حالت واضح و بدون overlay ساختگی.
- **معیار قبولی:** بارگذاری تاریخچه تکراری تولید نکند، بازه نمای نمودار حفظ شود و برای هر overlay محاسبه/رکورد قابل ردیابی باشد.
- **مدرک تست:** API market bars/indicators tests؛ Browser E2E و responsive tests هنوز Gate باز هستند.

## UF-06 — اجرای Backtest و مرور گزارش

- **Actor:** analyst/owner.
- **پیش‌شرط:** Dataset معتبر، StrategySpec معتبر و ExecutionModel کامل.
- **مسیر اصلی:** انتخاب نسخه Strategy → مشخص‌کردن سرمایه/حجم/Contract Size/Spread/Slippage/Commission → اجرای بک‌تست → مشاهده خلاصه، Ledger، Equity/Drawdown، فرضیات و Hashها.
- **خطا:** warm-up ناکافی، کندل غیر بسته، زمان غیریکتا، Volume ناسازگار، پارامتر/Cost Model ناقص → Run رد می‌شود یا Error شفاف؛ هیچ نتیجه قبلی جای نتیجه جدید نمایش داده نشود.
- **معیار قبولی:** اجرای تکراری ورودی یکسان همان خروجی را بدهد؛ سیگنال کندل بسته در کندل بعدی قابل اجرا باشد؛ هزینه‌ها Gross/Net را قابل تفکیک کنند.
- **محدودیت جاری:** Swap، margin، partial fill و برخی قواعد بروکر هنوز تکمیل نشده‌اند؛ گزارشی که این موارد را مدل نمی‌کند نباید «شبیه‌سازی کامل بروکر» نامیده شود.

## UF-07 — Validation و تصمیم Promotion

- **Actor:** analyst/owner.
- **مسیر اصلی:** انتخاب نسخه و دیتاست → تعریف Train/Validation/Test زمانی → Walk-Forward/CPCV در صورت تناسب → Stress/Monte Carlo/Multiple-Testing → گزارش آزمون‌ها، تعداد trialها، محدودیت نمونه → تصمیم انسانی برای ارتقا یا رد.
- **خطا:** داده کم، overlap غیرقابل‌مدل، trial registry ناقص یا تست اجرا‌نشده → وضعیت آزمایشی/رد شده؛ `NOT RUN` هرگز PASS نیست.
- **معیار قبولی:** معیارهای معیارگذاری‌شده و پارامترها نسخه‌دارند؛ نتایج OOS از Train جدا هستند؛ هیچ ارتقایی فقط بر اساس Win Rate/Profit Factor انجام نشود.
- **وضعیت فعلی:** Validation Suite کامل هنوز پیاده‌سازی/تأیید نشده است.

## UF-08 — Signal / Shadow / Paper

- **Actor:** analyst/owner.
- **مسیر اصلی:** ساخت سیگنال از داده واجد کیفیت → ثبت شواهد موافق/مخالف، زمان مؤثر و expiry → Shadow بدون اجرا → Paper با مدل Fill و دفتر جدا.
- **Fail-safe:** داده stale، اسپرد/Spec نامعتبر یا Regime نامطمئن → `WAIT`, `NO_SIGNAL` یا `DATA_INSUFFICIENT` و ثبت دلیل.
- **معیار قبولی:** Shadow/Paper مطلقاً هیچ سفارش بروکری نمی‌فرستند؛ Backtest/Paper از یک StrategySpec/Engine واحد استفاده می‌کنند؛ Drift و اختلاف Fill ثبت می‌شود.
- **وضعیت فعلی:** signal markers و forward simulation محدود وجود دارند؛ Fusion/Risk Gate جامع و Paper fill model کامل هنوز Gate دارند.

## UF-09 — Promotion به Demo

- **Actor:** owner فقط پس از Gateها.
- **مسیر اصلی:** دیدن شواهد Validation/Shadow/Paper → چک‌لیست Mode Ladder → تأیید صریح → Execution فقط در Demo → Reconciliation، Kill Switch و Audit.
- **خطا:** هر تست ایمنی ناقص، mismatch موقعیت/سفارش یا Heartbeat ازدست‌رفته → Halt؛ هیچ درخواست واقعی تکراری ارسال نشود.
- **معیار قبولی:** همه تست‌های اجباری Execution در حساب Demo، Idempotency، SL سمت سرور، reconciliation و kill switch پاس شوند.
- **وضعیت فعلی:** اجرای سفارش Demo هنوز فعال نیست؛ تنها پس از فاز مجاز و تأیید صریح قابل بررسی است.

## UF-10 — AI Strategy Draft و Export/Import

- **Actor:** analyst/owner.
- **مسیر اصلی:** گفت‌وگو/قواعد → Draft declarative → Diff و توضیح assumptions/uncertainty → Schema validation → تأیید انسانی → StrategySpec نسخه‌دار. Export شامل manifest و hashها؛ Import به صورت preview/validation/diff.
- **Fail-safe:** AI provider خاموش/timeout، JSON خراب، Prompt Injection یا قابلیت unsupported → AI خاموش/خطا؛ هیچ کدی اجرا نشود و هیچ Strategy بدون تأیید فعال نشود.
- **معیار قبولی:** همه مقادیر ناموجود null می‌مانند؛ Secret/Account sensitive data از Bundle خارج است؛ `eval`/Python آزاد وجود ندارد.
- **وضعیت فعلی:** مسیر کامل AI/Bundle هنوز پیاده‌سازی نشده است.

## UF-11 — Operation، Audit و Recovery

- **Actor:** owner/operator.
- **مسیر اصلی:** بررسی readiness/migrations → دیدن وضعیت Provider/DB/Jobs → بررسی audit غیرقابل‌ویرایش → Backup → Restore روی DB هدف خالی/ایزوله → تطبیق checksum و smoke test.
- **خطا:** Restore ناموفق، migration mismatch، DB خراب یا audit mismatch → Release blocked؛ مسیر تولید داده یا سفارش جدید متوقف شود.
- **معیار قبولی:** ثبت دستورات/نسخه/نتیجه واقعی؛ Backup/Restore PostgreSQL روی مقصد پشتیبانی‌شده end-to-end تأیید شده باشد.
- **وضعیت فعلی:** اسکریپت‌ها و برخی گیت‌ها وجود دارند؛ تست هدف PostgreSQL/Compose و Recovery هنوز تأیید نشده است.
