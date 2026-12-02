# نقشه‌راه اجرایی یکپارچه — XAU/USD Quant Intelligence

**نسخه:** 1.0 · **تاریخ:** 2026-10-27  
**مرجع الزامات:** [`MEGAPROMPT.md`](./MEGAPROMPT.md)  
**وضعیت baseline:** Phase 0 = `PARTIAL`؛ جزئیات در [`audit/phase0-current-audit.md`](./audit/phase0-current-audit.md).

این سند شماره‌گذاری اصلی Phase 0 تا 19 مگاپرامپت را مرجع می‌گیرد. بعضی گزارش‌های قدیمی پروژه از نقشهٔ فشردهٔ 0 تا 15 استفاده می‌کنند؛ برای جلوگیری از جابه‌جایی معنا، از این به بعد شماره و Gate همین نقشه‌راه معیار برنامه‌ریزی است. وجود فایل یا کامپوننت به‌تنهایی به‌معنی تکمیل قابلیت نیست.

## اصول اجرای نقشه‌راه

1. در هر نوبت فقط **یک Phase** اجرا می‌شود. Phase بعد تا بسته‌شدن Gate فاز جاری شروع نمی‌شود.
2. ابتدا بازبینی و اصلاح افزایشی؛ بازنویسی سالم‌ها بدون شواهد ممنوع.
3. وضعیت هر قابلیت باید `WORKING`, `DESIGNED_ONLY`, `DISABLED_DATA_UNAVAILABLE` یا `BLOCKED` باشد؛ تست اجرا‌نشده `NOT RUN` است.
4. داده واقعی، Proxy، Estimated و Synthetic جدا و در UI آشکارند. در شک، خروجی امن `WAIT/NO_SIGNAL/DATA_INSUFFICIENT` است.
5. منطق استراتژی بین Backtest، Paper و مسیرهای آتی اجرا مشترک می‌ماند. AI فقط پیشنهاد می‌دهد؛ Schema، Quant Engine و Risk Gate قطعی‌اند.
6. سفارش واقعی در همهٔ فازهای فعلی خاموش است. Execution فقط در Phase 15 و صرفاً Demo، بعد از Gateهای لازم و تأیید صریح انسان قابل بررسی است. Live Micro/Live موضوع Phase 19+ است و خودکار فعال نمی‌شود.
7. UI جدید نباید داده، KPI، quote، confidence، status اتصال یا نمودار بی‌منبع بسازد؛ کنترل بدون رفتار واقعی ممنوع است.
8. هر فاز گزارش نهایی با قالب بخش 17 مگاپرامپت، فایل‌های تغییرکرده، دستورات واقعاً اجراشده و Capability Matrix دارد.

## تصویر کلی وضعیت فعلی

| فاز مرجع | هدف | وضعیت آغازین | Gate اصلی باز |
|---|---|---|---|
| 0 | Audit | `PARTIAL` | Git baseline و تأیید Frontend/PostgreSQL/Compose |
| 1 | Scope/MVP/DoD | `PASS` (documentation gate) | Feature Matrix/User Flows/KPI/Test Plan ثبت و خودکار اعتبارسنجی شدند؛ Gate فنی Phase 0 همچنان مانع آغاز Phase 2 است |
| 2 | UX/Design System | `PARTIAL` | Design spec مشترک Dark/Light، prototype و تست دسترس‌پذیری |
| 3 | Architecture/Domain/Contracts | `PARTIAL` | قراردادهای کامل برای Data/Jobs/Signals/Risk/Validation/Execution |
| 4 | Foundation/CI | `BLOCKED/PARTIAL` | Lockfile، clean install، frontend gates و Compose |
| 5 | DB/Auth/Ops | `PARTIAL` | PostgreSQL واقعی، restore و تست‌های عملیاتی |
| 6 | Data/Quality | `PARTIAL` | provider interface کامل، sync افزایشی و manifest جامع |
| 7 | MT5 Read-only | `PARTIAL` | اثبات روی ترمینال واقعی و Snapshot تازه/قابل ممیزی |
| 8 | Chart Workbench | `PARTIAL` | صفحهٔ چارت حرفه‌ای، freshness، overlayهای مستند و E2E |
| 9 | StrategySpec/Quant Core/Wave 1 | `PARTIAL` | parity، قواعد مرزی و پوشش کامل Gateهای Wave 1 |
| 10 | Backtest Engine | `PARTIAL` | هزینه/فیل/مدل اجرا و تکرارپذیری کامل‌تر |
| 11 | Validation Suite | `NOT READY` | OOS/WFA/CPCV/MC/DSR/PBO/Trial Registry |
| 12 | Signals + Risk + Paper | `PARTIAL` | Risk Gate و Paper Ledger جامع |
| 13 | AI Lab + Export/Import | `NOT STARTED` | Provider adapter و Bundle ایمن end-to-end |
| 14 | Strategy Waves 2–3 | `NOT READY` | Strategy tests/Spec برای هر ماژول و داده T2 |
| 15 | Execution Core (Demo-only) | `NOT STARTED` | تمام آزمون‌های Execution و Kill Switch در Demo؛ تأیید صریح |
| 16 | Data-conditional/T3 | `NOT READY` | مجوز و آمادگی دادهٔ تخصصی برای هر قابلیت |
| 17 | Hardening | `PARTIAL` | امنیت، chaos، load، A11y، Backup/Restore و dependency scan |
| 18 | Release v1 acceptance | `NOT STARTED` | کل سناریوهای پذیرش مگاپرامپت از محیط پاک |
| 19+ | Live Micro/Scale/ML/Multi-asset | `NOT STARTED` | ADR مستقل و هر مرحلهٔ Mode Ladder با تأیید انسانی |

---

## Phase 0 — ممیزی مخزن و محیط

**هدف:** تثبیت baseline بدون بازنویسی.  
**کارها:** ساختار، `git status/diff`، تنظیمات و Secretها بدون چاپ مقدار، وابستگی‌های بیرونی (MT5، بروکر، تاریخچه بازار، API مدل)، دستورات build/test/migration و ریسک‌ها را ثبت کن. نبود دسترسی باید صریح ثبت شود.

**خروجی:** `docs/audit/*`, گزارش Phase 0 و این نقشه‌راه. مگاپرامپت به `docs/MEGAPROMPT.md` اضافه شده است.  
**Gate:** baseline Git معلوم؛ دستورهای قابل اجرا تفکیک‌شده از NOT RUN؛ وابستگی‌ها و Blockerها مستند. Gate فعلی `PARTIAL` است.

## Phase 1 — Scope، MVP و Definition of Done

**هدف:** مشخص کردن تحویل نسخهٔ نخست و جلوگیری از توسعه پراکنده.  
**کارها:** تعریف Persona و جریان‌های کلیدی `Dataset → Chart → StrategySpec → Backtest → Validation → Report`؛ تفکیک Must/Should/Later؛ برای هر Feature مالک، ورودی داده، خروجی قرارداد، error/empty/loading/stale/disabled state، تست، معیار قبولی و خارج‌ازمحدوده را تعیین کن. Scope مگاپرامپت بر scope فشردهٔ مستندات قدیمی اولویت دارد.

**خروجی:** `docs/product-scope.md`، `docs/phase-01/feature-matrix.json` (منبع ماشینی)، خلاصه Matrix، User Flows و Acceptance Test Plan. `scripts/quality/check_phase1_scope.py` آن‌ها را در CI اعتبارسنجی می‌کند.  
**Gate Phase 1:** PASS؛ 26 قابلیت با Owner/Data/Contract/UI States/Tests/DoD ثبت و checker اضافه شده است. این فقط Gate مستنداتی Phase 1 است و Gate فنی Phase 0 را جایگزین نمی‌کند. تا وقتی Phase 0 روی محیط مقصد پاس نشده، Phase 2 شروع نشود.

## Phase 2 — بازطراحی UX و Design System

**هدف:** مدرن‌سازی UI بدون تغییر غیرمستند رفتار مالی یا عناوین دامنه‌ای موجود.  
**کارها:** audit بصری کامپوننت‌ها؛ user flows؛ tokens برای رنگ، تایپوگرافی، spacing، radius، borders و elevation؛ Dark و Light با برابری خوانایی؛ Vazirmatn و ارقام tabular؛ RTL واقعی با مناطق LTR برای symbol/price/time/hash/code؛ سلسله‌مراتب اطلاعاتی واضح؛ نمودارمحوری؛ جدول‌های متراکم با خوانایی؛ فیلترها و پنل‌های قابل جمع‌شدن؛ responsive desktop/tablet/mobile؛ focus، keyboard، screen reader، contrast و reduced motion. از Glow/Glassmorphism و کارت‌های تکراری پرهیز شود.

**صفحات هدف:** Command Center، Live Chart & Analysis، Signal Center، Strategy Lab، Strategy Library & Promotion، Backtest Studio، Market Data & Quality، MT5 Connections، Execution Console (تا Phase 15 فقط غیرفعال/اطلاعاتی)، Live Monitoring & Drift، AI & Chat Export، Risk & Operations، Settings & Audit.

**خروجی:** `docs/ux-and-design-system.md` و prototype/wireframes با stateهای واقعی.  
**Gate:** تمام جریان‌های اصلی و stateهای empty/loading/error/stale/disabled بررسی شده و prototype Dark/Light/RTL/responsive به تأیید برسد. این فاز طراحی را تثبیت می‌کند؛ اجرای UI عملیاتی نمودار و صفحات در Phase 8 و فازهای مربوط تکمیل می‌شود.

## Phase 3 — معماری، مدل دامنه و قراردادها

**هدف:** قرارداد واحد بین Frontend/API/Domain/Worker/MT5 Agent.  
**کارها:** ADRها برای انتخاب‌های عمده؛ Data Dictionary؛ Pydantic و JSON Schema برای Dataset/Quality/StrategySpec/Backtest/Validation/Signal/Risk/Job/Mode/Audit؛ OpenAPI نسخه‌بندی‌شده و تولید TS؛ استاندارد خطا، pagination، idempotency، timestamps UTC، monetary Decimal و version/hash؛ مرزهای modular monolith روشن.

**خروجی:** معماری و قراردادهای versioned، تست Contract و ADRهای لازم.  
**Gate:** Frontend منطق مالی ندارد؛ Schemaها در CI verify می‌شوند؛ migration و API نسخه‌بندی‌شده مستندند.

## Phase 4 — Foundation و CI قابل‌بازتولید

**هدف:** اجرای پروژه از محیط پاک.  
**کارها:** Git baseline؛ `.env.example` غیرمحرمانه؛ lockfile واقعی و commitشده؛ نصب پاک؛ Dockerfiles/Compose؛ API readiness؛ web build؛ CI؛ قفل نسخهٔ Stable وابستگی‌ها و فهرست licenseها. به‌جای افزودن معماری توزیع‌شده، Modular Monolith/Worker آماده شود.

**خروجی:** اجرای مستند از محیط پاک و quality gates سبز.  
**Gate:** `npm ci`, `typecheck`, `lint`, `build`; تست Python/ruff؛ قراردادها؛ migration از DB خالی؛ `docker compose config` و بالا آمدن سرویس‌ها. این Phase در وضعیت فعلی به‌خاطر lockfile/Compose تأییدنشده است.

## Phase 5 — Database، Auth و Operations

**هدف:** Persistence و عملیات امن و قابل بازیابی.  
**کارها:** PostgreSQL/Migrations مرجع؛ auth/session/CSRF/RBAC؛ audit append-only با حدود تضمین مستند؛ job table/lease در صورت ورود worker؛ retention/index/unique constraints؛ backup/restore با Runbook؛ readiness/health؛ مدیریت Secret و عملیات دسترسی.

**Gate:** migration forward/rollback، تست RBAC/CSRF، PostgreSQL integration و backup-restore واقعی موفق باشند. SQLite به‌تنهایی Gate PostgreSQL را پاس نمی‌کند.

## Phase 6 — Market Data و Data Quality

**هدف:** مسیر داده قابل‌ممیزی و fail-safe.  
**کارها:** `DataProvider` برای instrument/bars/ticks/quote/market-depth با capability declaration؛ import CSV و sync افزایشی؛ نگاشت symbol/timeframe؛ UTC canonical و timezone منبع؛ بررسی OHLC، duplicates، gaps، stale، outliers، partial/closed candle و revisions؛ `DatasetManifest` با hash/coverage/source/license/quality؛ جداسازی REAL/PROXY/ESTIMATED/SYNTHETIC و عدم تبدیل null به صفر.

**Gate:** داده نامعتبر یا کندل باز، سیگنال اجرایی را مسدود کند؛ کیفیت و provenance در UI و Export قابل ردیابی باشد.

## Phase 7 — Agent خواندنی MT5

**هدف:** اتصال خواندنی قابل اعتماد، مستقل از API container.  
**کارها:** health/login state بدون افشای credential؛ symbol mapping؛ bars/ticks/quote و `symbol_info`/contract spec؛ reconnect/backoff؛ snapshot incremental یا بازه‌ای با hash؛ صحت timestamps، freshness، volume labels و candle closure؛ CLI diagnostics و احراز هویت API.

**محدودیت:** هیچ `order_send` در این فاز وجود ندارد.  
**Gate:** روی ترمینال واقعی کاربر، سلامت و مشخصات نماد و Snapshot تازه در گزارش ثبت شود؛ نبود ترمینال به معنی `NOT RUN` است.

## Phase 8 — Chart Workbench و UI عملیاتی

**هدف:** پیاده‌سازی UI مدرن Phase 2 با دادهٔ واقعی API.  
**کارها:** Command Center و Live Chart/Analysis؛ Lightweight Charts به‌صورت Client Component؛ تاریخچه cursor/lazy-loading؛ visible-range حفظ‌شونده؛ timeframes؛ crosshair/zoom؛ حجم با نام صحیح؛ source/time/freshness labels؛ signal/trade markers؛ Entry/SL/TP/Invalidation تنها از رکورد واقعی؛ overlayهای قابل‌خاموش و دارای provenance؛ indicator pane؛ چند تایم‌فریم با وضعیت صادقانه؛ stateهای loading/empty/error/stale/disabled؛ بنر دائمی Mode و status connection که از API می‌آید.

**Gate:** marker/overlay با رکورد و Ledger قابل تطبیق؛ هیچ mock یا data decoration؛ E2E در RTL و viewportهای موبایل/دسکتاپ.

## Phase 9 — StrategySpec و Quant Core، Wave 1

**هدف:** Vertical slice قانون‌محور و deterministic.  
**Wave 1:** A2 (Donchian/Turtle)، A5 (Pullback)، B1 (Bollinger/Z-score)، C1 (ORB)، C2 (Asian range/London breakout)، D7 (سطوح دوره قبل)، E1–E3 (Liquidity Sweep، MSS/CHoCH/BOS، FVG) به همراه I1/I4 (Sizing و خروج/Trailing) طبق تعریف عددی و dependency واقعی داده.

**کارها:** DSL محدود declarative؛ StrategySpec نسخه‌دار؛ زمان‌بندی بدون Look-Ahead؛ warm-up؛ regime پایه؛ خروجی event استاندارد؛ invalidation/expiry؛ نسخهٔ immutable و hash؛ Feature Flag؛ یک منطق برای backtest و paper؛ تست‌های boundary/known-answer.

**Gate:** Fixture برچسب SYNTHETIC؛ JSON→رویدادهای مورد انتظار در تست اثبات شود؛ هیچ عبارت مبهم بدون پارامتر عددی قابل اجرا نباشد.

## Phase 10 — Backtest Engine

**هدف:** محاسبهٔ بازتولیدپذیر با هزینه و فرضیات آشکار.  
**کارها:** event-driven OHLC و سپس Tick/Quote در صورت وجود؛ fill در زمان قابل دسترس؛ spread/commission/slippage/swap/latency و broker-spec؛ session/rollover/gap؛ برخورد هم‌زمان SL/TP محافظه‌کارانه مگر Tick ترتیب را ثابت کند؛ margin/lot step/stops/freeze در مدل مرتبط؛ Trade Ledger شامل entry/exit/SL/TP/cost/R/MAE/MFE؛ equity/drawdown و cost breakdown؛ Dataset/Strategy/Cost/Engine/Seed hash؛ Worker با progress/cancel برای کارهای طولانی.

**Gate:** known-answer و anti-look-ahead tests؛ اجرای تکراری با ورودی/نسخه یکسان همان hash/نتیجه را بدهد؛ gross و net به‌وضوح تفکیک شوند.

## Phase 11 — Validation Suite و Anti-Overfitting

**هدف:** برآورد کیفیت خارج از نمونه و ریسک انتخاب پارامتر.  
**کارها:** تقسیم زمانی Train/Validation/Test؛ Walk-Forward و WFE؛ Purged CV/Embargo و CPCV برای موارد مناسب؛ Trial Registry؛ Deflated Sharpe Ratio/PBO و کنترل multiple-testing؛ parameter sensitivity/plateau؛ Monte Carlo و block bootstrap؛ stress spread/slippage/latency/حذف بهترین معاملات؛ baselineهای ساده/random؛ گزارش برش سال/session/regime/source/cost؛ confidence intervals و CVaR.

**Gate:** گزارش اعتبارسنجی برای یک نمونهٔ قانون‌محور end-to-end؛ محدودیت نمونه کم و آزمون اجرا‌نشده صریح؛ این Gate به‌تنهایی تضمین سودآوری نیست.

## Phase 12 — Signal Fusion، Risk Gate و Paper

**هدف:** جلوگیری از سیگنال و اجرا در حالت نامعتبر.  
**کارها:** regimeها؛ ترکیب evidence با حذف double-counting و نمایش تعارض؛ Confidence فقط پس از calibration؛ `BUY/SELL/WAIT/NO_SIGNAL/DATA_INSUFFICIENT/EXPIRED`؛ Entry/SL/TP/R:R بعد هزینه/invalidation/expiry؛ Risk Gate شامل ریسک هر معامله، سقف زیان روزانه/هفتگی/DD، exposure/correlation، spread/staleness/news/session/margin؛ rejection reason؛ Shadow و Paper Ledger با مدل fill و drift monitoring.

**Gate:** bad/stale data یا spec ناقص منجر به `WAIT/DATA_INSUFFICIENT` با دلیل می‌شود؛ هیچ سفارش بروکری در Shadow/Paper ارسال نمی‌شود.

## Phase 13 — AI Strategy Lab و Chat Export/Import

**هدف:** گفت‌وگوی قابل ممیزی به StrategySpec و خروجی قابل انتقال، بدون اجرای کد آزاد.  
**کارها:** `LLMProvider` مستقل؛ secret سمت سرور؛ timeout/retry/rate-limit/cost accounting/prompt version؛ نمایش مشاهده/محاسبه/فرض/پیشنهاد جدا؛ Chat→Spec→Schema validation→diff→تأیید کاربر→Backtest؛ Export Bundle با manifest، spec، نتایج، trades/candles/quality/dictionary/checksums؛ Import امن فقط برای Spec/گزارش، schema validation و diff.

**Gate:** AI خاموش، timeout، JSON خراب و prompt injection تست شوند؛ هیچ code/eval اجرا نشود و Secret در Bundle نیاید.

## Phase 14 — Strategy Waves 2–3 و رویدادها

**هدف:** گسترش تحت کنترل پس از اثبات baseline.  
**کارها:** تکمیل استراتژی‌های T1؛ Regime rule-based؛ volume/VWAP/Volume Profile/TPO فقط با label درست؛ سپس T2، Tick/Spread و تقویم اقتصادی معتبر برای Event strategies؛ هر ماژول Spec، tests، flag، source/dependency و status دارد. پیچیدگی با تعداد استراتژی‌ها اندازه‌گیری نمی‌شود؛ هر کدام باید از Gate داده و Validation بگذرد.

**Gate:** هر ماژول مستقل پذیرفته شود؛ data-dependent feature تا زمان آمادگی منبع disabled باقی بماند.

## Phase 15 — Execution Core، فقط حساب Demo

**هدف:** آزمون کنترل‌شدهٔ چرخه سفارش در محیط Demo بروکر؛ نه Live.  
**کارها:** Execution Service مجزا و MT5 Agent protocol؛ state machine order؛ idempotency؛ pre-trade checks دوباره در لحظه ارسال؛ SL سرورمحور الزامی؛ order_check؛ limit deviation/spread/margin/volume/stops/session/expiry؛ reconcile با بروکر؛ audit؛ Kill Switch دستی/زیان/رفتار/داده/سیستم؛ chaos cases قطع اتصال، timeout، reply گمشده، reject/requote، partial fill، restart و duplicate order.

**Gate:** تمام آزمون‌های اجرای مگاپرامپت روی حساب Demo با مدارک قابل بازبینی پاس؛ هیچ دکمه یا دستور بدون تأیید صریح کاربر، مسیر Demo/Mode را روشن نمی‌کند. وضعیت پیش‌فرض خاموش.

## Phase 16 — ماژول‌های T3 و داده‌مشروط

**هدف:** فعال‌سازی فقط پس از Data Readiness.  
**کارها:** Macro filters (DXY/yields)، COT/ETF flows، futures/options طلا با برچسب PROXY، Bid/Ask delta، footprint، absorption و market depth/heatmap؛ بررسی licence، provenance، timezone، freshness، پوشش تاریخی و قواعد کیفیت. GEX/options مربوط به SPX برای طلا ممنوع است.

**Gate:** هر feature بدون منبع/مجوز/پوشش واقعی در `DISABLED_DATA_UNAVAILABLE` می‌ماند؛ تخمین‌ها با برچسب ESTIMATED، مستقل از REAL.

## Phase 17 — Hardening

**هدف:** کاهش ریسک امنیت، پایداری و نگهداری.  
**کارها:** SQLi/SSRF/IDOR/CSRF/CORS/session/secret review؛ dependency/license scan؛ 2FA gate برای Live در زمان مربوط؛ audit؛ load/latency؛ backup/restore؛ migration rollback؛ chaos tests برای DB/Worker/MT5؛ alerting؛ structured logs با `request_id` بدون secret؛ accessibility و keyboard-only؛ runbooks و disaster recovery.

**Gate:** هیچ Critical/High شناخته‌شدهٔ حل‌نشده؛ سناریوهای بازیابی و Kill Switch مستند و اجراشده.

## Phase 18 — Release v1 و Acceptance

**هدف:** اثبات سناریوهای کامل از محیط پاک.  
**Acceptance:** نصب و migration از DB خالی؛ ورود داده و گزارش کیفیت؛ Chart با source/timestamp/freshness؛ Chat→Spec/validation/version/approval؛ backtest نت‌دار با ledger و overlay و hash تکرارپذیر؛ Validation OOS/WFA/MC/DSR/PBO؛ anti-look-ahead؛ fail-safe signals؛ Shadow/Paper بدون سفارش؛ Demo execution فقط پس از Phase 15؛ Export/Import؛ AI خاموش؛ RTL/keyboard/states؛ گزارش lint/typecheck/tests/build و Capability Matrix.

**Gate:** همهٔ موارد با مدرک؛ هر مورد اجرا‌نشده NOT RUN و مانع پذیرش است. عبور این Gate تأیید سودآوری یا مجوز Live نیست.

## Phase 19+ — Live Micro، Scale، ML و Multi-user

**هدف:** مسیر توسعهٔ پس از Release 1 فقط در صورت تمایل صریح مالک.  
**کارها:** Mode Ladder و promotion/demotion با Gate؛ `LIVE_MICRO` با سقف‌های مستقل از UI، تأیید تایپی نام حساب و `ENABLE LIVE`، کنترل Kill Switch/2FA/Reconcile و افزایش حجم پله‌ای؛ سپس هر گسترش به Live، ML، RL، چند دارایی/کاربر یا زیرساخت توزیع‌شده از ADR و validation مستقل عبور می‌کند. ML/RL تا پیش از baseline معتبر فقط Research است.

**Gate:** هیچ Mode به‌صورت خودکار تغییر نمی‌کند. تأیید کاربر برای هر ارتقا ضروری است و توقف ایمن همیشه اولویت دارد.

---

## UI: خط اجرایی اختصاصی

برای جلوگیری از اینکه UI فقط ظاهر جدید روی قابلیت ناقص باشد:

- **اول Phase 2:** اطلاعات، hierarchy، tokens، Dark/Light، RTL/responsive و prototypes مشخص می‌شوند.
- **بعد Phase 8:** Chart/Workbench بر اساس داده واقعی API و overlayهای قابل ممیزی ساخته/بهبود داده می‌شود.
- **سپس هر Phase مالک state UI خودش است:** StrategySpec/Backtest، Validation، Signals/Risk، AI/Export، Demo Execution، Monitoring، Audit/Settings.
- **قاعدهٔ صفحه:** هر KPI باید منبع و timestamp داشته باشد؛ هر status از backend/محاسبه واقعی بیاید؛ دکمه باید رفتار واقعی یا حالت disabled همراه دلیل داشته باشد؛ داده ناموجود با empty/disabled state نمایش داده شود، نه نمودار نمونه.
- **آزمون UX:** viewportهای desktop/tablet/mobile، RTL و LTR numbers، keyboard-only، focus، contrast، reduced motion، loading/error/stale، dark/light و اجرای Playwright. نمایش صرف screenshot جایگزین تست رفتاری نیست.

## قالب گزارش پایان هر فاز

```md
# Phase N — <نام>
## Status: PASS | PARTIAL | FAIL | BLOCKED
## Implemented
## Files Changed
## Tests Executed (command / PASS|FAIL|NOT RUN / notes)
## Data & External Dependencies (واقعی / Fixture / ناموجود)
## Acceptance Criteria ([x] مدرک · [ ] blocker)
## Capability Matrix (WORKING / DESIGNED_ONLY / DISABLED_DATA_UNAVAILABLE / BLOCKED)
## Known Limitations & Risks
## Next Phase (بر اساس نتیجه واقعی Gate)
```

## دستور اجرای جلسه بعد

> `docs/MEGAPROMPT.md` و `docs/ROADMAP-IMPLEMENTATION-FA.md` را بخوان. ابتدا Gate باقی‌ماندهٔ Phase 0 را با baseline Git و رفع/ثبت blockerهای محیط ببند؛ سپس فقط Phase 1 را انجام بده. هیچ refactor یا feature مربوط به فاز بعد را وارد نکن. برای هر تغییر مدرک تست واقعی و گزارش فاز ارائه کن. هیچ سفارش Demo/Live و هیچ تغییر Mode بدون مرحلهٔ مشخص و تأیید صریح کاربر مجاز نیست.
