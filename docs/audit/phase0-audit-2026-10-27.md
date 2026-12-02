> **Historical audit (2026-10-27).** Superseded as the current-state audit by [`phase0-current-audit.md`](phase0-current-audit.md), dated 2026-11-05. Retained for historical comparison only.

# گزارش ممیزی جاری Phase 0 — XAU/USD Quant Intelligence

**تاریخ ممیزی:** 2026-10-27  
**ورودی بررسی‌شده:** `xauusd-quant-intelligence-phase09-audited.zip`  
**مرجع اصلی الزامات:** `docs/MEGAPROMPT.md`  
**وضعیت Gate:** `PARTIAL` — شواهد کد و تست‌های Python قابل قبول‌اند؛ زیرساخت Frontend/PostgreSQL/Docker و تاریخچه Git هنوز تأیید نشده‌اند.

## 1. دامنه و محدودیت ممیزی

- ساختار فایل‌ها، مستندات، API، UI، Agent مربوط به MT5، قراردادها و تست‌های موجود بررسی شدند.
- تست‌های موجود از داخل آرشیو استخراج‌شده اجرا شدند؛ این اجرا اثبات اتصال به حساب/ترمینال واقعی یا آماده‌بودن برای انتشار نیست.
- آرشیو فاقد پوشهٔ `.git` است؛ در نتیجه `git status`, سابقهٔ commit، diff نسبت به upstream و محافظت از تغییرات محلی پیشین قابل بررسی نبود. این آرشیو به‌عنوان baseline قابل بررسی در نظر گرفته شد، نه اثبات اینکه آخرین نسخهٔ working tree کاربر است.
- فایل‌ها و مسیرهای حاوی تنظیمات محیطی/Secret در آرشیو جست‌وجوی اولیه شدند. این بررسی جایگزین Secret Scanner کامل یا ممیزی تاریخچهٔ Git نیست.

## 2. یافته‌های مهم

### موانع فوری

1. `apps/web/package-lock.json` موجود نیست، در حالی که CI صراحتاً وجود آن را اجباری و از `npm ci` استفاده می‌کند. تلاش مجدد برای دسترسی به `registry.npmjs.org` با `EAI_AGAIN` شکست خورد؛ بنابراین نصب بازتولیدپذیر و gate فرانت‌اند باز است.
2. `.env.example` ابتدا در آرشیو موجود نبود. در این اصلاح اضافه شد و `scripts/quality/check_compose_env_example.py` همراه پنج تست واحد کتابخانهٔ استاندارد برای جلوگیری از تکرار این شکاف به CI افزوده شد. این کنترل جایگزین اجرای Docker Compose نیست.
3. Docker CLI و ابزارهای PostgreSQL (`psql`, `pg_isready`) در محیط ممیزی موجود نیستند؛ Compose و PostgreSQL واقعی اجرا نشدند.
4. `.git` در ZIP موجود نیست؛ baseline رسمی و `git status/diff` نسبت به working tree اصلی کاربر قابل بررسی نیست.
5. `ruff` در محیط ممیزی نصب نیست؛ lint پایتون اجرا نشد.
6. `docs/MEGAPROMPT.md` و نقشه‌راه مرجع در بستهٔ به‌روزشده موجودند؛ وضعیت کد و فازها همچنان باید از روی تست واقعی تعیین شود.

### وضعیت فعلی قابلیت‌ها بر اساس کد و مستندات

- **API/Domain:** FastAPI، Pydantic، SQLAlchemy، Alembic، داده CSV/OHLC، بررسی کیفیت پایه، StrategySpec، بک‌تست همگام و ثبت نتایج وجود دارد.
- **Quant:** چند خانوادهٔ استراتژی و ترکیب `STRATEGY_MIX` پیاده شده‌اند؛ اما دامنهٔ کاتالوگ مگاپرامپت کامل نیست و Multi-timeframe orchestration، Validation کامل OOS/WFA/CPCV/Monte Carlo/DSR/PBO و Trial Registry باقی است.
- **Backtest:** Ledger و برخی هزینه‌ها و ATR SL/TP وجود دارند؛ tick-accurate fill، swap، margin، partial fills و مدل‌سازی کامل اختصاصی بروکر تأیید نشده‌اند.
- **MT5:** Agent خواندنی و مسیر Snapshot وجود دارد؛ اتصال واقعی ترمینال، نماد، بروکر و Quote تازه در این محیط اثبات نشده است. Snapshot قدیمی را نباید قیمت جاری تلقی کرد.
- **UI:** Next.js App Router، رابط فارسی RTL، فونت Vazirmatn و Lightweight Charts موجود است. با این حال رابط همچنان عمدتاً یک Workbench یک‌صفحه‌ای با CSS اختصاصی است؛ طراحی و ساخت صفحات کامل محصول، Dark/Light parity و بررسی واقعی responsive/accessibility تأیید نشده‌اند.
- **AI/Export:** چرخهٔ کامل AI Strategy Lab و Bundle/Import ایمن در وضعیت تکمیل‌شده نیست.
- **Risk/Paper/Execution:** سیگنال و forward simulation محدود وجود دارند؛ Risk Gate کامل، Paper Trading کامل و Execution روی حساب Demo پیاده‌سازی/اثبات نشده‌اند. ارسال سفارش واقعی نباید در فازهای فعلی افزوده یا فعال شود.
- **Data-conditional:** Delta/Footprint/Depth/Options و جریان‌های مشابه فقط با منبع، مجوز و Data Readiness مستقل قابل فعال‌سازی‌اند؛ OHLC به‌تنهایی کافی نیست.

## 3. اجرای تست‌ها در همین ممیزی

| دستور/کنترل | نتیجه | توضیح |
|---|---|---|
| `PYTHONPATH=services/api:services/mt5-agent python -m pytest -q services/api/tests services/mt5-agent/tests --durations=15` | **107 passed, 2 skipped in 19.68s** | در اجرای جدید نیز تکرار شد؛ دو Skip وابسته به `TEST_POSTGRES_URL` هستند و PASS محسوب نمی‌شوند. |
| `PYTHONPATH=services/api:services/mt5-agent python scripts/export_contracts.py --check` | **PASS** | Snapshot قراردادها به‌روز است. |
| `python -m compileall -q services/api/app services/api/tests services/mt5-agent/mt5_agent services/mt5-agent/tests scripts/quality/check_compose_env_example.py scripts/quality/test_compose_env_example.py` | **PASS** | کامپایل ماژول‌ها، تست‌ها و کنترل جدید env. |
| `python scripts/quality/check_typography.py` | **PASS** | قرارداد Vazirmatn/چارت/توکن‌ها/اطلاعیه مجوز. |
| `python scripts/quality/check_compose_env_example.py` | **PASS** | `.env.example` همهٔ متغیرهای Compose را پوشش می‌دهد؛ اجرای Compose را جایگزین نمی‌کند. |
| `python -m unittest discover -s scripts/quality -p 'test_*.py' -v` | **PASS — 5 tests** | parser env و ورودی‌های نامعتبر. |
| SQLite Alembic `upgrade head → downgrade base → upgrade head` روی DB موقت | **PASS** | در اجرای جداگانه روی دیتابیس موقت تازه تأیید شد؛ این جایگزین PostgreSQL نیست. |
| `bash -n scripts/dev/check_docker_registry.sh scripts/db/backup_postgres.sh scripts/db/restore_postgres.sh` | **PASS** | syntax اسکریپت‌های shell بررسی شد؛ backup/restore عملی اجرا نشده‌اند. |
| `python -m ruff check ...` | **BLOCKED** | `ruff` نصب نیست؛ تلاش نصب از package index به بسته‌ای قابل‌دریافت نرسید. |
| PostgreSQL integration tests | **SKIPPED / NOT VERIFIED** | `TEST_POSTGRES_URL` موجود نبود. |
| Frontend `npm ci`, `typecheck`, `lint`, `build` | **NOT RUN** | Lockfile و `node_modules` در آرشیو نیستند؛ Docker نیز موجود نیست. |
| Docker Compose / PostgreSQL target | **NOT RUN** | Docker CLI در محیط موجود نیست. |
| MT5 terminal/broker validation | **NOT RUN** | دسترسی و صحت اتصال واقعی در این محیط اثبات نشده است. |
| Git status/history/upstream diff | **NOT POSSIBLE** | آرشیو فاقد `.git` است. |

نسخه‌های ابزار مشاهده‌شده: Python `3.13.5`، Node.js `v22.16.0` و npm `10.9.2`. Docker در دسترس نبود.

## 4. بررسی اولیهٔ Secrets

- فایل `.env` واقعی در آرشیو پیدا نشد؛ `.env.example` فقط placeholderهای محلی و غیرواقعی دارد.
- هیچ Secret واقعی از خروجی چاپ یا به گزارش منتقل نشد.
- بررسی فوق فقط بررسی اولیهٔ مسیرها و الگوهای کد است؛ چون `.git` وجود ندارد، تاریخچهٔ Secretها بررسی نشده و این نتیجه گواه پاکی کامل Secrets نیست.

## 5. تصمیم Phase 0

**نتیجه: PARTIAL، نه PASS.** شکاف `.env.example` رفع شده و یک regression check به CI اضافه شده است؛ اما Gate زیرساختی کامل بسته نشده است. Lockfile واقعی Frontend، اجرای PostgreSQL/Compose، lint پایتون و baseline مخزن اصلی هنوز تأیید نشده‌اند. بازنویسی سراسری یا توسعهٔ Execution اکنون توجیه ندارد.

### اقدام‌های لازم برای بستن Gate

- [ ] baseline این ZIP/working tree در Git ثبت شود؛ `.git` داخل ورودی نیست و baseline اصلی کاربر را نمی‌توان از این آرشیو بازیابی کرد.
- [x] `.env.example` با مقادیر local-only، رمز placeholder و راهنمای URL-safe اضافه شد؛ پوشش متغیرهای Compose و parser در CI بررسی می‌شوند.
- [ ] `package-lock.json` از نصب موفق روی Node 22 تولید، بازبینی و commit شود.
- [ ] `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build` روی Frontend اجرا شوند.
- [ ] `ruff` نصب و lint پایتون اجرا شود؛ هنوز در محیط فعلی در دسترس نیست.
- [ ] PostgreSQL integration و چرخهٔ Migration روی PostgreSQL واقعی/آزمایشی اجرا شود.
- [ ] Compose از محیط پاک بالا بیاید و smoke testهای Auth/API/UI اجرا شوند.
- [ ] اتصال MT5 فقط در حالت Read-only و روی ترمینال کاربر جداگانه تأیید شود؛ رمز/Secret وارد گزارش نشود.

## 6. ممنوعیت‌های باقی‌مانده

تا Gateهای مربوطه و تأیید صریح کاربر، هیچ سفارش Demo/Live ارسال نشود، Mode ارتقا نیابد و قابلیت غیرفعالِ وابسته به داده با داده ساختگی نمایش داده نشود.
