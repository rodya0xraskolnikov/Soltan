# QuantumTrade

> The primary Dashboard follows the supplied XAUUSD terminal screenshot. The latest visual reconciliation, exact desktop geometry, interaction map, deferred modules, data-integrity boundaries and validation status are documented in [the exact-reference implementation notes](docs/ui-redesign-reference-exact.md) and [the 2026-11-05 visual review](docs/ui-review-2026-11-05.md).

# XAUUSD Quant Intelligence Platform

پلتفرم پژوهش و بک‌تست XAU/USD با رابط فارسی RTL، ثبت منشأ داده و تأکید بر تکرارپذیری. این مخزن یک **پایه اجرایی نسخهٔ آغازین** است؛ محصول کامل سند مادر هنوز پیاده‌سازی نشده است.

> **هشدار محیط اجرا:** محصول در حالت Local Research/Backtest است. پایه احراز هویت، Session Cookie، CSRF، نقش‌های `owner/analyst/viewer` و رویدادهای Audit پیاده شده‌اند؛ اما امنیت کامل یا آمادگی انتشار تأیید نشده است. Agent خواندنی MT5 و مسیر دریافت Snapshot پیاده شده‌اند ولی اتصال واقعی ترمینال/بروکر هنوز تأیید نشده؛ AI Provider، Paper Trading کامل و ارسال سفارش واقعی پیاده نشده‌اند. سرور را روی اینترنت منتشر نکنید. Fixtureها و نتایج بک‌تست توصیه سرمایه‌گذاری نیستند.

## آخرین وضعیت توسعه — Phase 2 Data Acquisition (2026-11-06)

- MT5 Agent اکنون می‌تواند Batch محدود Tick تاریخی را از ترمینال بخواند (`copy_ticks_from`)، timestamp میلی‌ثانیه‌ای و volume fields گزارش‌شده را حفظ کند و بدون استنتاج Aggressor Side ارسال کند.
- API دارای `POST /api/v1/mt5/ticks`، `GET /api/v1/market/ticks` و `GET /api/v1/market/ticks/candles` است. Ingest حداکثر ۵۰۰۰ Tick، deduplication اتمیک، Audit و quality flags دارد.
- جدول `market_ticks` در migration `0009_mt5_market_ticks` ایجاد شده، append-only است و Indexهای زمان‌محور دارد.
- تجمیع Tick به M1/M5/M15/M30/H1/H4/D1 و با basis انتخابی انجام می‌شود؛ `MID` همیشه `ESTIMATED` است و از Tick Count حجم معامله تولید نمی‌شود. قیود DB قیمت نامعتبر، Quote متقاطع و Event Hash غیر SHA-256 را رد می‌کنند.
- این فاز هنوز **PARTIAL** است: real terminal/broker verification، incremental polling/recovery، continuous tick streaming، providers خارجیِ دارای مجوز و PostgreSQL CI باقی مانده‌اند. MT5 Agent همچنان read-only است.

گزارش: [`docs/phase-reports/PHASE-2-DATA-ACQUISITION-2026-11-06.md`](docs/phase-reports/PHASE-2-DATA-ACQUISITION-2026-11-06.md) و تصمیم معماری [`docs/adr/ADR-013-mt5-historical-tick-acquisition.md`](docs/adr/ADR-013-mt5-historical-tick-acquisition.md).

## وضعیت نسخه فعلی

- API: FastAPI، قراردادهای Pydantic، SQLAlchemy و Migration نسخه‌بندی‌شده با Alembic.
- امنیت پایه: نشست سمت سرور، Hash گذرواژه و Secret نشست، CSRF، Origin allow-list، RBAC، rate limiting ورود و AuditEventهای allow-list شده. جدول audit با migration `0003_append_only_audit_events` در SQLite/PostgreSQL در برابر UPDATE/DELETE محافظت می‌شود؛ PostgreSQL برای TRUNCATE نیز trigger دارد. کنترل trigger در برابر مدیر پایگاه‌داده دارای دسترسی superuser، محافظت tamper-proof محسوب نمی‌شود.
- داده: واردسازی OHLC از CSV، ثبت timezone و source label، هش فایل و داده canonical، گزارش کیفیت، حفظ حجم ناموجود به‌صورت `null`.
- Quant Core: `StrategySpec` برای `EMA_CROSSOVER`, `PRICE_ACTION`, `TREND_PULLBACK`, `VWAP_MEAN_REVERSION`, `ORB_BREAKOUT`, `MOMENTUM`, `LIQUIDITY_SWEEP`، تعدادی مفهوم دقیق ICT و `PREVIOUS_PERIOD_BREAKOUT`؛ ترکیب `STRATEGY_MIX` با منطق `ALL/ANY/N_OF_M` و فیلترهای EMA/RSI/VWAP/Session/Kill Zone/ATR/Regime. این‌ها تعاریف الگوریتمی مشخص این پیاده‌سازی‌اند و معادل همه نسخه‌های مرسوم/اختصاصی این نام‌ها نیستند.
- UI: Next.js/React/TypeScript، پوستهٔ QuantumTrade Terminal با ناوبری راست، Market Header، فضای چارت‌محور، Intelligence Rail قابل جمع‌شدن و پنل‌های Microstructure قابل جابه‌جایی. تم تیره/روشن، نمودار Lightweight Charts با تغییر عرض/ارتفاع، overlay/pane اندیکاتورها، مارکرهای سیگنال/معامله و کنترل‌های Strategy Mix حفظ شده‌اند. فایل‌های lock موجودند؛ در محیط بازبینی وابستگی‌های npm کامل نصب نشدند، بنابراین full typecheck/lint/production build هنوز تأیید نشده است. جزئیات در [مستند بازطراحی UI](docs/ui-redesign-quantumtrade.md) آمده است.
- Fixture همراه پروژه مصنوعی و صرفاً برای QA است؛ قیمت یا تاریخ بازار واقعی نیست.

## پیش‌نیازها

- Node.js 22.x یا نسخهٔ LTS سازگار با Next.js که هنگام نصب تأیید شود.
- Python 3.13.
- Docker Desktop برای روش توصیه‌شدهٔ Compose؛ Docker در محیطی که این اسکفولد تولید شد نصب نبود و Compose اجرا نشده است.
- دسترسی شبکه به Python package index و npm registry برای نصب وابستگی‌ها.

## اجرای سریع با Docker Compose (روش هدف)

فایل معتبر `apps/web/package-lock.json` در مخزن نگهداری می‌شود. برای نصب بازتولیدپذیر، از `npm ci` استفاده کنید؛ `npm install` فقط هنگام تغییر عمدی dependencyها و سپس بازبینی lockfile مجاز است. Dockerfile نیز عمداً از `npm ci` استفاده می‌کند. سپس از ریشهٔ پروژه اجرا کنید:

```bash
cp .env.example .env
# مقدار POSTGRES_PASSWORD را با رمز محلی مناسب جایگزین کنید.
docker compose config --quiet
docker compose up --build -d
docker compose ps
```

اگر دریافت ایمیج از Docker Hub با Timeout/TLS شکست خورد، ریشهٔ پروژه را باز کنید و این عیب‌یاب را اجرا کنید:

```bash
bash scripts/dev/check_docker_registry.sh
```

این خطا معمولاً مشکل اتصال Docker Desktop/Proxy/DNS است؛ Volumeهای دیتابیس را برای رفع آن حذف نکنید. بعد از آماده‌شدن سرویس‌ها، `docker compose logs --tail=100 postgres api web` را بررسی کنید.

سپس رابط در `http://localhost:3000` و API/OpenAPI در `http://localhost:8000/api/v1/docs` در دسترس خواهند بود. Bind پورت‌ها عمداً به `127.0.0.1` محدود شده است. فایل `.env` را commit نکنید. برای URL دیتابیس در Compose از رمز دارای حروف/اعداد ساده استفاده کنید یا اگر کاراکتر ویژه دارید، URL-encoding را پیش از استفاده درست تنظیم کنید.

این دستور هنوز در محیط تولید فایل اجرا و تأیید نشده است، زیرا Docker موجود نبود.

## اجرای API به‌صورت محلی بدون Docker

از پوشهٔ ریشه:

```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# Git Bash: source .venv/Scripts/activate
python -m pip install -r services/api/requirements-dev.txt
PYTHONPATH=services/api alembic -c services/api/alembic.ini upgrade head
PYTHONPATH=services/api uvicorn app.main:app --app-dir services/api --reload --host 127.0.0.1 --port 8000
```

در اجرای محلی پیش‌فرض SQLite استفاده می‌شود و مسیر `.local/dev.db` از پوشهٔ جاری پروژه محاسبه می‌شود. متغیرهای محیطی از `.env` در ریشه یا فایل محلی تنظیمات قابل بارگذاری هستند؛ متغیرهای واقعی محیط بر فایل‌ها اولویت دارند. `AUTO_CREATE_SCHEMA` به‌صورت پیش‌فرض `false` است؛ برای ساخت Schema باید Migration رسمی Alembic اجرا شود. فعال‌کردن auto-create فقط در `APP_ENV=test` مجاز است.

## اجرای Frontend محلی

```bash
cd apps/web
npm ci
npm run dev
```

Lockfile معتبر در `apps/web/package-lock.json` committed است. `package.json` نسخه Node 22/npm 10 را اعلام می‌کند و `.nvmrc` و `.python-version` نسخه‌های اصلی runtime را pin می‌کنند. قرارداد TypeScript از Snapshot نسخه‌بندی‌شدهٔ OpenAPI با دستور `npm run contracts:generate` تولید می‌شود؛ اسکریپت‌های `dev`, `lint`, `typecheck`, `build` و `start` آن را پیش از اجرا فراخوانی می‌کنند. در ممیزی 2026-11-05، `npm ci` به‌علت `EAI_AGAIN` در `registry.npmjs.org` کامل نشد؛ بنابراین Typecheck، lint و build فرانت‌اند هنوز **تأییدشده نیستند**. در اصلاح 2026-11-06، خطاهای گزارش‌شدهٔ strict TypeScript، تنظیم ESLint 9، وابستگی کندل TradingView و انتخاب ریشه Turbopack اصلاح شدند؛ آزمون واقعی `npm ci`، Typecheck، lint و build هنوز باید روی سیستم مقصد اجرا شوند.

## تست و کنترل کیفیت

```bash
# Git Bash on Windows: run each package test suite with its own import path.
PYTHONPATH=services/api python -m pytest -q services/api/tests
PYTHONPATH=services/mt5-agent python -m pytest -q services/mt5-agent/tests
PYTHONPATH=services/api python scripts/export_contracts.py --check
python scripts/quality/check_typography.py
python -m ruff check services/api/app services/api/tests services/mt5-agent/mt5_agent services/mt5-agent/tests scripts/export_contracts.py scripts/quality/check_typography.py
```

برای Postgres، ابتدا migration را اجرا کنید (`PYTHONPATH=services/api alembic -c services/api/alembic.ini upgrade head`) و متغیر `TEST_POSTGRES_URL` را به دیتابیس آزمایشی تنظیم کنید تا `test_postgres_integration.py` نیز اجرا شود. این تست در نبود آن متغیر Skip می‌شود؛ Skip را نباید PASS تلقی کرد.

از داخل `apps/web` پس از نصب بسته‌ها:

```bash
npm run typecheck
npm run lint
npm run build
```

آخرین نتایج ممیزی Phase 0/1 در 2026-11-05: API **94 passed, 2 skipped**؛ MT5 Agent **21 passed**؛ Repository quality **30 passed**. دو تست PostgreSQL به‌دلیل نبود `TEST_POSTGRES_URL` در محیط محلی Skip شده‌اند و PASS محسوب نمی‌شوند. API اکنون 33 Route در پنج Router دامنه‌ای دارد و OpenAPI snapshot پس از این refactor بدون تغییر مانده است. چرخه Migration SQLite (`upgrade head → downgrade 0003 → upgrade head`) موفق است. Frontend Typecheck/lint/build، Ruff، PostgreSQL/Compose runtime و backup/restore واقعی هنوز تأیید نشده‌اند. جزئیات و فرمان‌ها در [گزارش Phase 0/1](docs/phase-reports/PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md) ثبت شده‌اند.

## ورود داده

در رابط، CSV کندل‌ها را وارد کنید. حداقل ستون‌های `timestamp, open, high, low, close` لازم‌اند. نام‌های جایگزین متداول OHLC و ستون‌های اختیاری مانند `tick_volume`, `real_volume`, `spread`, `is_closed` نیز پشتیبانی می‌شوند. Timestamp باید دارای timezone باشد یا timezone منبع را هنگام import صریح انتخاب کنید. فایل‌های بیش از سقف تنظیم‌شده رد می‌شوند.

- منبع و برچسب داده را صادقانه تعیین کنید؛ این پلتفرم صحت ادعای منبع بیرونی را مستقلاً تأیید نمی‌کند.
- اگر وضعیت بسته‌بودن کندل را از فایل نمی‌توان اثبات کرد، `is_closed` نامعلوم باقی می‌ماند و بک‌تست آن را استفاده نمی‌کند.
- Fixture دمو باید با عمل مشخص کاربر وارد شود؛ سیستم از روی سکوت داده مصنوعی را به‌جای دیتای واقعی نمایش نمی‌دهد.

## Strategy Lab و بک‌تست

1. یک Dataset معتبر و دارای کندل‌های بسته‌شده انتخاب کنید.
2. در Strategy Lab یکی از استراتژی‌های Core را انتخاب کنید یا `STRATEGY_MIX` بسازید؛ برای هر مؤلفه Mix پارامترهای مستقل تعیین کنید و با `ALL`, `ANY` یا `N_OF_M` آن‌ها را ترکیب کنید. فیلترهای روند، RSI، سمت VWAP، Session، Kill Zone، ATR و Regime نیز قابل ترکیب‌اند.
3. در صورت نیاز استراتژی را در کتابخانه ذخیره کنید. هر ذخیره یا نسخه جدید یک snapshot غیرقابل‌ویرایش با hash مستقل دارد؛ نسخه‌های قبلی برای بازبینی و تکرارپذیری نگه داشته می‌شوند.
4. مشخصات اجرای فرضی شامل سرمایه، اندازه پوزیشن، اندازه قرارداد، spread، slippage و commission را کامل کنید؛ مقادیر بروکر را سیستم حدس نمی‌زند.
5. اعتبارسنجی و سپس بک‌تست را اجرا کنید. سیگنال در زمان بسته‌شدن کندل محاسبه می‌شود و fill در Open کندل بعد فرض می‌شود. ورودی/خروجی روی نمودار از Trade Ledger است، نه نشانگرهای تزئینی.

در Chart Workbench، API کندل‌ها از cursor زمانی `before` پشتیبانی می‌کند؛ اولین صفحه جدیدترین کندل‌ها را می‌دهد و کنترل «بارگذاری تاریخچه قدیمی‌تر» یا حرکت کاربر به نزدیکی قدیمی‌ترین کندل بارگذاری‌شده، صفحات قبلی را بدون تکرار Timestamp به نمودار اضافه می‌کند. بارگذاری خودکار فقط پس از تعامل کاربر فعال می‌شود تا `fitContent` اولیه کل دیتاست را بی‌دلیل واکشی نکند؛ بازه دید نمودار پس از اضافه‌شدن تاریخچه تا حد امکان حفظ می‌شود. نمودار از API داده تاریخی می‌گیرد و Quote پیوسته ندارد؛ Forward Test با Snapshotهای جدید و کندل‌های بسته‌شده پیش می‌رود. بک‌تست SL/TP مبتنی بر ATR و حل محافظه‌کارانه برخورد هم‌زمان دارد، اما swap/financing، margin، partial fills، broker-specific execution، OOS، Walk-Forward و Job Queue طولانی هنوز پیاده‌سازی نشده‌اند. اسکریپت دلخواه Pine Script و ماژول‌های Volume/Market Profile، Delta/Footprint، Depth/Heatmap و Options/GEX نیز در این نسخه فعال نیستند. خروجی تنها با توجه به فرضیات دقیق همین موتور تفسیر شود. «Win rate بالا» به‌تنهایی اثبات سودآوری نیست.

## ایمنی و محدودیت

- `order_send` یا مسیر ارسال سفارش واقعی در این مخزن پیاده‌سازی نشده است.
- ماژول‌های Delta/Footprint, Market Depth/Heatmap و Options/GEX در وضعیت `DISABLED_DATA_UNAVAILABLE` هستند.
- MT5: Agent خواندنی Windows و مسیر ثبت Snapshot پیاده شده‌اند. طبق خروجی ارسالی کاربر در 2026-10-26، Snapshot با 1000 کندل `M1` و hash `1d37bbdaa5569b6ac7094bffc9b8c14da33657dc997bd3cb5226e65a3e324ffe` ثبت شد؛ آخرین کندل آن `2026-10-23T22:58:00Z` بود. این ثبت، اتصال زنده فعلی یا تازگی Quote را ثابت نمی‌کند؛ برای شروع هر جلسه Forward Test جدید باید ابتدا Snapshot تازه و دارای کندل بسته‌شده جدید وارد شود. برای تنظیم Agent و Sync محدود به Snapshot به `docs/mt5-setup.md` رجوع کنید. AI provider هنوز `NOT_CONFIGURED` است.
- API اکنون Session Cookie، CSRF و نقش‌های پایه دارد؛ با این حال PostgreSQL/Compose و Build فرانت‌اند هنوز روی محیط مقصد تأیید نشده‌اند و بررسی امنیتی کامل انجام نشده است. سرویس را فعلاً فقط محلی نگه دارید و روی دامنه عمومی منتشر نکنید.
- پیش از استفاده با داده واقعی، مشخصات Contract/Tick/Quote Currency و هزینه‌ها را با منبع بروکر تأیید کنید.

## اسناد

- `docs/architecture/` — Blueprint و 13 سند معماری دامنه‌ای؛ index در `docs/architecture/README.md`
- `docs/audit/` — وضعیت ممیزی، محیط و ریسک‌ها
- `docs/architecture.md`، `docs/api-conventions.md` — مرزهای معماری و API
- `docs/strategy-spec.md`، `docs/backtesting.md` — قرارداد استراتژی و روش‌شناسی موتور
- `docs/security.md`، `docs/operations.md`، `docs/mt5-setup.md` — امنیت، عملیات و راهنمای MT5 Read-only Agent
- `docs/phase-status.md` — وضعیت مرجع تمام فازهای نقشه راه
- `docs/phase-reports/` — گزارش واقعی پیاده‌سازی و تست
- `docs/adr/` — تصمیم‌های معماری ثبت‌شده، شامل تصمیم تایپوگرافی سراسری Vazirmatn
- `packages/contracts/` — Snapshotهای تولیدشدهٔ OpenAPI و JSON Schema
- `scripts/export_contracts.py` — تولید/اعتبارسنجی قراردادهای API
- `scripts/dev/check_docker_registry.sh` — عیب‌یابی اتصال Docker Hub از Git Bash
- `scripts/db/backup_postgres.sh` — ساخت آرشیو سفارشی PostgreSQL، بررسی با `pg_restore --list` و تولید SHA-256
- `scripts/db/restore_postgres.sh` — بازیابی فقط به دیتابیس خالی با تأیید صریح و بررسی checksum در صورت وجود
- `docs/phase-reports/ROADMAP-PHASE-04-FOUNDATION-HARDENING.md` — گزارش گیت Foundation
- `docs/phase-reports/ROADMAP-PHASE-05-AUTHENTICATION-RBAC.md` — گزارش فاز احراز هویت و RBAC
- `docs/phase-reports/ROADMAP-PHASE-05B-AUDIT-RECOVERY-HARDENING.md` — گزارش Audit Trail، readiness و backup/restore
- `docs/phase-reports/ROADMAP-PHASE-07-MT5-READONLY-AGENT.md` — گزارش Agent خواندنی MT5، Snapshot API و محدودیت‌های تأیید واقعی
- `docs/phase-reports/ROADMAP-PHASE-08-CHART-WORKBENCH.md` — صفحه‌بندی تاریخچه، حفظ نمای نمودار و انتخاب Snapshot MT5
- `docs/phase-reports/ROADMAP-PHASE-09-QUANT-CORE-LIVE-FORWARD.md` — StrategySpec، ماژول‌های سیگنال، اندیکاتورهای داخلی و Forward/Paper Test


## Authentication setup

The API requires a server-side session for all data, strategy and backtest endpoints. There is no public registration route and no default account. After the API container has applied Alembic migrations, create the first owner account interactively:

```bash
docker compose exec api python -m app.cli create-user --username owner --role owner
```

The CLI prompts for a hidden password (minimum 12 characters); do not put passwords in shell history or command-line arguments. For local non-Docker development, activate the virtual environment and run from the repository root:

```bash
export PYTHONPATH=services/api
python -m app.cli create-user --username owner --role owner
```

Roles are `owner`, `analyst` and `viewer`. Viewers are read-only; the API enforces this independently of the UI. To rotate a password and revoke active sessions:

```bash
docker compose exec api python -m app.cli set-password --username owner
```

برای مشاهده رویدادهای اخیر به‌صورت فقط‌خواندنی:

```bash
docker compose exec api python -m app.cli audit-tail --limit 50
```

Browser sessions use an `HttpOnly` cookie and CSRF validation. Local browser and API URLs should remain same-site (the default is `localhost:3000` to `localhost:8000`). In production, configure HTTPS origins in `CORS_ORIGINS` and do not expose the API directly before completing the remaining hardening checklist in `docs/security.md`.


## Chart، فید زنده MT5 و تقویم Forex Factory

- نمودار اصلی در ابتدای Workbench قرار دارد. Quant Chart از Lightweight Charts و API داخلی استفاده می‌کند؛ تاریخچه صفحه‌ای، اندیکاتورهای محاسبه‌شده، ابزارهای رسم و resize عرض/ارتفاع دارد.
- برای live chart، Agent ویندوزی را روی همان دستگاهی اجرا کنید که MT5 روی آن فعال است: `python -m mt5_agent.cli watch --symbol XAUUSD --broker-symbol <EXACT_MT5_SYMBOL> --timeframe M1 --count 1000 --interval-seconds 1 --snapshot-check-seconds 15`. Quote و کندل باز از MT5 خوانده می‌شوند؛ کندل‌های بسته در Datasetهای immutable به‌روز می‌شوند. این جریان، Tick-by-tick guaranteed exchange feed یا اجرای سفارش نیست.
- `TradingView Advanced` یک integration اختیاری است. فایل‌های رسمی Advanced Charts باید توسط خود کاربر از مسیر رسمی TradingView و با مجوز لازم دریافت و در `apps/web/public/charting_library/` قرار داده شوند. فایل‌های آن در این مخزن توزیع نمی‌شوند. در نبود فایل مجاز، از Quant Chart استفاده کنید. Advanced Charts نیز تمام قابلیت‌های tradingview.com را ارائه نمی‌کند؛ Pine Script، Strategy Tester و Bar Replay پشتیبانی نمی‌شوند.
- پنل Forex Factory تلاش می‌کند صفحه رسمی Calendar را مستقیماً نمایش دهد و لینک بازکردن آن را هم ارائه می‌کند. این برنامه داده آن را استخراج، ذخیره، proxy یا بازنشر نمی‌کند. طبق notices رسمی، کپی/بازنشر/توزیع داده‌های تقویم و FEED بدون اجازه کتبی ممنوع است. در نتیجه ورود ماشینی رویدادها به استراتژی و Risk Gate تا مجوز کتبی و روش تحویل داده مجاز غیرفعال می‌ماند. جزئیات در `docs/adr/ADR-009-forexfactory-calendar-rights.md` ثبت شده است.

جزئیات وضعیت، محدودیت‌ها و تست‌های Phase 10 در `docs/phase-reports/ROADMAP-PHASE-08B-LIVE-MARKET-CHART.md` درج شده است.

Current Phase 8B live-market and full prompt-conformance report: [`docs/phase-reports/PHASE08B_FULL_CONFORMANCE_AUDIT_FA.md`](docs/phase-reports/PHASE08B_FULL_CONFORMANCE_AUDIT_FA.md). Current gates are summarized in [`docs/phase-status.md`](docs/phase-status.md).


## Phase 0/1 architecture recovery

سند مرجع معماری و گزارش اجرای فازهای صفر و یک: [Architecture Documentation Index](docs/architecture/README.md) و [Phase 0/1 Recovery Report](docs/phase-reports/PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md). CI در `.github/workflows/quality.yml` سه Gate برای Python/PostgreSQL، Frontend و Docker Compose تعریف می‌کند؛ تعریف Workflow تا زمان اجرای موفق روی GitHub معادل عبور Gate نیست.


### Frontend build validation

Run frontend commands from the web package. The Turbopack root is also derived from `next.config.ts` itself, so launching the package script from a different working directory does not select an accidental parent lockfile:

```bash
cd apps/web
npm ci --no-audit --no-fund
npm run typecheck
npm run lint
npm run build
```

The unofficial `@mathieuc/tradingview` data adapter is pinned in `package.json` and `package-lock.json`; it supplies the community candle endpoints only and is not an official TradingView integration or a broker execution feed.

### Python test dependencies

Install the API development requirements before running pytest (this is where the repository pins pytest and Ruff):

```bash
python -m pip install -r services/api/requirements-dev.txt
python -m pip install -r services/mt5-agent/requirements.txt
```

Then run API and MT5 Agent tests with the `PYTHONPATH` commands above.

### Running API tests safely on a developer workstation

The API test bootstrap sets `APP_ENV=test`, disables developer `.env` loading, and uses an in-memory SQLite database for the module-level application created during test collection. Install development requirements before running tests:

```bash
python -m pip install -r services/api/requirements-dev.txt
PYTHONPATH=services/api python -m pytest -q services/api/tests
```

Do not set `AUTO_CREATE_SCHEMA=true` in a development or production `.env`. Tests that need schema creation pass `create_schema=True` to isolated SQLite test applications explicitly.


Latest local diagnostics and repair notes: `docs/phase-reports/BUILD-TYPECHECK-LINT-PYTEST-REPAIR-2026-11-06.md`.

### Price Action workspace

The Persian RTL Price Action workspace is integrated into the Workbench and reuses the existing `MarketChart`. It provides confirmed swing detection, chart overlays and supported indicators, a categorized pattern catalog, user-scoped local custom-pattern storage with version snapshots, and historical example-shape matching over the loaded Dataset. The chart plotting surface and its technical axes remain LTR.

Run the Price Action calculation smoke test from `apps/web`:

```bash
npm run test:price-action
npm run test:layout-flow
```

The current frontend implementation deliberately does not claim that browser-local example matching is a live WebSocket engine. Drawn-geometry extraction, arbitrary custom rule execution, Python-backed real-time matching, API/database Pattern persistence, and cost-aware out-of-sample strategy statistics require backend work that is not present in the current repository. Those values are shown as unavailable rather than fabricated.


### پوسته و جریان چیدمان صفحات

برند و Sidebar در دسکتاپ به‌صورت fixed از جریان عادی سند خارج هستند؛ تنها Header بازار برای لبهٔ نورانی Glass موقعیت relative دارد. آزمون `scripts/quality/test_workbench_shell_flow.py` این قرارداد را برای جلوگیری از افتادن محتوای همهٔ تب‌ها زیر Sidebar کنترل می‌کند.

## Volume Profile page

The Workbench includes a Persian RTL **پروفایل حجم** workspace using the existing market chart data and the standalone calculation module in `apps/web/lib/volume-profile-engine.ts`.

Supported frontend profile modes include session, daily, weekly, monthly, fixed-range, visible-range, composite and anchored profiles. The page also exposes POC, Value Area, HVN/LVN, profile-shape analysis, profile comparisons, POC migration history, and a separate TPO view with configurable time brackets.

**Data provenance matters:** OHLC-based allocation of real/tick candle volume across price bins is estimated. The UI does not claim consolidated spot-gold volume. Buy/sell volume and delta are only available from classified trade data; otherwise the page reports them as unavailable. Real-time WebSocket processing and server-side persistence are not introduced by this frontend change.

Run the focused checks from the repository root:

```bash
node scripts/quality/volume-profile-engine-smoke.cjs
python -m pytest -q scripts/quality/test_volume_profile_glass_finish.py scripts/quality/test_volume_profile_workbench_integration.py
```
