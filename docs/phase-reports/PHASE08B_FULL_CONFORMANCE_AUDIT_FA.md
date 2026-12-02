> **Historical audit.** The lockfile-missing statement below describes an earlier archive/environment and is superseded: `apps/web/package-lock.json` is present and manifest-consistent in the recovered baseline. The current `npm ci` blocker is DNS/network (`EAI_AGAIN`). See [`docs/phase-status.md`](../phase-status.md).

# ممیزی نهایی تطابق نسخه Live Market با مگاپرامپت XAUUSD

**تاریخ:** 2026-10-31  
**مبنای بررسی:** آرشیو `xauusd-quant-intelligence-phase09-audited(2).zip`، مگاپرامپت اصلی XAUUSD Quant Intelligence و نقشه‌راه تفصیلی 15 فازی.  
**قاعده پذیرش:** فقط مسیری که کد، قرارداد داده، UI و تست قابل مشاهده دارد پیاده‌سازی‌شده تلقی می‌شود. وجود یک فایل یا دکمه به‌تنهایی معیار پذیرش نیست.

## 1. نتیجه اجرایی

این نسخه نسبت به آرشیو ورودی، مسیرهای واقعی جدیدی برای Live Quote/کندل جاری MT5، SSE تا مرورگر، وضعیت STALE، انتخاب Snapshot متناسب با Symbol/Timeframe، نمایش Volume با منبع ثابت، تقویم رسمی Forex Factory و Datafeed اختیاری TradingView Advanced اضافه می‌کند. نمودار Quant در بالای Workbench قرار دارد و ابزارهای داخلی، indicator overlay/pane، نشانگرهای Signal/Trade و تغییر اندازه دارد.

با وجود این تغییرات، پروژه هنوز **با تمام دامنه‌ی مگاپرامپت تطابق ندارد و Release-Ready نیست**. مهم‌ترین محدودیت‌ها، مجوز و فایل‌های رسمی TradingView، مجوز ماشینی Forex Factory، نبود Multi-Timeframe کامل، SL/TP line overlay کامل، نبود OOS/Walk-Forward، تست‌نشدن PostgreSQL و عدم امکان اجرای Typecheck/Build وب در این محیط هستند.

## 2. تغییرات واقعی نسبت به ZIP ورودی

- افزودن `ForexFactoryCalendar.tsx`: پنل تلاش برای نمایش تقویم رسمی در iframe و لینک مستقیم به سایت. هیچ Scraping، Parsing، Proxy، Caching، ذخیره یا بازنشر داده تقویم انجام نمی‌شود.
- افزودن `TradingViewAdvancedChart.tsx`: Adapter اختیاری Advanced Charts با اتصال به Datafeed داخلی، تاریخچه و `countBack`، subscribe/unsubscribe کندل زنده از SSE و marks مبتنی بر رکوردهای واقعی Signal/Trade.
- تغییر `QuantWorkbench.tsx`: نمودار اصلی به ابتدای صفحه منتقل شده؛ وضعیت Quote، Bid/Ask/Spread و Feed freshness، تعویض موتور چارت، Live Bar و تقویم در جریان کار اصلی ظاهر می‌شوند.
- تغییر `MarketChart.tsx` و CSS: مصرف OHLC/Volume از Dataset، Volume pane، Live forming bar از MT5، overlay اندیکاتور، markerهای سیگنال/معامله، ابزارهای Horizontal Line/Trendline/Measure، ریسایز عرض و ارتفاع و حفظ history/visible range.
- افزودن فید Live MT5 در `connector.py`, `cli.py`, `api_client.py`, `models.py`: خواندن Tick و کندل جاری از Terminal؛ Quote cadence پیش‌فرض 1 ثانیه و بررسی کندل بسته/Snapshot با cadence مجزا پیش‌فرض 15 ثانیه؛ re-auth پس از 401؛ انتشار فقط خواندنی.
- افزودن APIهای `POST /api/v1/mt5/quotes`, `GET /api/v1/mt5/quotes/latest`, `GET /api/v1/mt5/quotes/stream`؛ ذخیره آخرین Quote، جلوگیری از timestamp خارج از ترتیب، SSE با stale transition و snapshot rollover scoped به symbol/timeframe. Session دیتابیس پیش از yield رویداد SSE بسته می‌شود.
- افزودن Migrationهای `0007_mt5_live_quote_stream` و `0008_mt5_live_candle_volume` برای Quote و مشخصات کندل در حال تشکیل.
- افزودن `volume_source` در API تاریخچه و range؛ منبع Volume از کل Dataset حل می‌شود و با صفحه‌بندی، واحد به‌صورت ناخواسته از Real Volume به Tick Volume عوض نمی‌شود.
- به‌روزرسانی API contract snapshots، ADRهای 009 تا 011، changelog، README و status report.

## 3. ماتریس قابلیت‌ها

| نیاز | وضعیت این نسخه | آنچه واقعاً اجرا می‌شود / محدودیت |
|---|---|---|
| نمودار اصلی در ابتدای اپ | پیاده‌سازی در کد | بعد از Intro و پیش از آمارهای جانبی قرار گرفته؛ نمایش بصری نهایی در مرورگر هنوز E2E نشده است. |
| نمودار زنده MT5 | مسیر نرم‌افزاری پیاده‌شده؛ بروکر تأییدنشده | Agent از Terminal ویندوزی Tick و forming bar می‌خواند؛ API ذخیره و SSE می‌فرستد؛ UI Live Bar را به نمودار می‌دهد. اتصال واقعی این نسخه روی ترمینال ویندوزی کاربر پس از اعمال تغییرات هنوز تست نشده است. |
| تشخیص قطع ارتباط / STALE | پیاده‌سازی در API | SSE حتی بدون Quote جدید freshness را دوباره محاسبه و STALE منتشر می‌کند. مرورگر نباید Quote قدیمی را Live نشان دهد. |
| Snapshot تاریخچه | پیاده‌سازی‌شده | کندل‌های بسته‌شده در Dataset immutable ذخیره می‌شوند؛ از Quote زنده جدا هستند. |
| Forex Factory | نمایش رسمی خارجی، بدون ingestion | تلاش برای iframe و لینک مستقیم تقویم رسمی. موفقیت نمایش iframe تابع سیاست منبع/مرورگر است. Event ingestion و استفاده از رویدادها در Strategy/Risk عمداً خاموش است تا مجوز کتبی و تحویل مجاز ماشینی اخذ شود. |
| TradingView Advanced Charts | Adapter اختیاری؛ فایل کتابخانه نداریم | Datafeed history/countBack و SSE subscription/marks در کد است؛ فایل رسمی Advanced Charts داخل ZIP نیست و باید توسط کاربر از منبع رسمی با دسترسی پذیرفته‌شده دریافت شود. تا آن زمان Quant Chart مسیر عملی جایگزین است. |
| برابری با سایت tradingview.com | پشتیبانی نمی‌شود | Advanced Charts/Trading Platform با وب‌سایت کامل یکسان نیستند؛ Pine Script، Strategy Tester، Bar Replay و برخی ویژگی‌های سرورمحور/ویجت‌ها پشتیبانی نمی‌شوند. |
| Pine Script / Community scripts | پیاده‌سازی نشده | اجرای کد دلخواه Pine یا اسکریپت‌های ناشناس وجود ندارد. Indicator اختصاصی باید با JavaScript یا موتور داخلی پیاده‌سازی و تست شود. |
| Resize نمودار | پیاده‌سازی در UI | عرض 55–100 درصد و ارتفاع 320–1000 پیکسل، ResizeObserver و کنترل‌های ماوس/صفحه‌کلید؛ browser E2E هنوز اجرا نشده است. |
| ابزارهای رسم | پیاده‌سازی داخلی پایه | Horizontal line، trendline، measure و clear؛ ابزارهای اختصاصی کامل TradingView نیستند. |
| اندیکاتورهای داخلی | پیاده‌سازی محاسباتی | EMA، SMA، RSI، ATR، Session VWAP، MACD و Bollinger؛ از Pine یا مجموعه کامل اندیکاتورهای TradingView استفاده نمی‌شود. |
| Volume و Live Volume | پیاده‌سازی از منبع MT5/Dataset | منبع ثابت `real_volume` یا `tick_volume` در پاسخ داده مشخص است؛ اگر داده volume موجود نباشد، فرض حجم ساختگی ممنوع است. نوع Volume باید در UI نیز صریح برچسب بخورد. |
| نشانگر ورود/خروج | پیاده‌سازی پایه | Signal و Trade markers از نتایج واقعی Quant/Trade Ledger ساخته می‌شوند؛ سیگنال با fill فرضی اشتباه نمی‌شود. |
| خطوط Entry/SL/TP دقیق هر Trade | ناقص | Marker ورود/خروج موجود است، اما سطح اختصاصی SL/TP هر معامله و خطوط تاریخی کامل در Chart هنوز تکمیل نشده است. |
| بک‌تست تاریخی | پیاده‌سازی پایه | نتایج با Dataset hash، Strategy Spec، مدل هزینه، Trade Ledger، Equity و Drawdown؛ محدود به مدل OHLC فعلی و نه Tick-accurate. |
| Live Forward/Paper | پیاده‌سازی بر مبنای کندل بسته‌شده | جلسات پایدار، checkpoint، overlap reconciliation و ledger؛ فقط کندل بسته جدید را پردازش می‌کند. Quote زنده جهت نمایش است و به معنی اجرای معامله زنده نیست. |
| Live order execution | عمداً خارج از محدوده | هیچ `order_send` در MT5 Agent وجود ندارد. |
| Price Action | الگوریتم محدود | Engulfing و Pin Bar؛ به‌تنهایی تضمین ورود نیست. |
| Trend/Pullback | پایه | قواعد مشخص روند/پولبک و EMA؛ ساختار کامل چندتایم‌فریمی HH/HL/LH/LL هنوز کامل نیست. |
| VWAP | با data-quality gate | یک منبع حجم سازگار در کل Dataset؛ Session/UTC reset قابل تنظیم؛ نبود حجم معتبر باعث خطای صریح dependency می‌شود. |
| ORB | پایه | Session start و duration قابل تنظیم؛ تطبیق دقیق calendar/session بروکر و تمام ساعت‌های بازار هنوز تأیید نشده است. |
| Momentum | پایه | lookback/threshold و signal-on-crossing برای جلوگیری از تکرار سیگنال ماندگار. |
| Liquidity Sweep | تعریف الگوریتمی محدود | نفوذ در سطح و برگشت مشاهده‌شده؛ نه ادعای اثبات Stop Hunt. |
| ICT | زیرمجموعه تعریف‌شده | FVG/MSS، Equal High/Low، Order Block، Premium/Discount، Previous Period؛ پیاده‌سازی‌ها معادل تمام برداشت‌های ICT نیستند و تست DST/سناریوها نیاز به توسعه دارد. |
| Strategy Mix | پیاده‌سازی در موتور و UI پایه | `ALL/ANY/N_OF_M` و پارامتر مستقل هر مؤلفه؛ برای ادعای completeness تست گسترده سناریوهای UI و conflict resolution لازم است. |
| فیلترهای هوشمند | پایه deterministic | EMA trend، RSI range، VWAP side، Session، Kill Zone، ATR min/max و Regime؛ فیلتر مبتنی بر اخبار Forex Factory غیرفعال است. |
| Multi-timeframe H1/M15/M1 | ناقص | هم‌ترازی کامل Context→Setup→Entry، هماهنگی crosshair/time و جلوگیری از leakage بین تایم‌فریم‌ها باقی است. |
| Volume/Market Profile/TPO | غیرفعال | تا پیاده‌سازی محاسبات و data contract و آزمون داده واقعی فعال نمی‌شوند. |
| Delta/Footprint/Absorption/Depth/Heatmap/Options/GEX | غیرفعال | به Tick/Market Depth/Options data و مجوز معتبر نیاز دارند؛ از OHLC یا Tick Volume قابل استنتاج قطعی نیستند. |
| OOS/Walk-Forward/Optimization | ناقص | در Backtest Engine roadmap باقی هستند. |
| Risk Gate و Signal Center کامل | ناقص | محدودیت‌های ریسک و دلیل صدور/عدم صدور در سطح محصول جامع نشده‌اند. |

## 4. ریسک‌ها و مرزهای حقوقی/فنی منابع بیرونی

### Forex Factory

صفحه Notices رسمی Forex Factory تصریح می‌کند که کپی، بازنشر یا توزیع مجدد محتوای دارای حق نشر آن، شامل Calendar schedules/specs و FEED، بدون اجازه کتبی قبلی ممنوع است. بنابراین این نسخه فقط تلاش می‌کند صفحه رسمی را نمایش دهد و لینک رسمی را ارائه می‌کند؛ هیچ ingestion یا استفاده از رویدادها به‌عنوان فیلتر خودکار انجام نمی‌دهد. برای ingest ماشینی، ذخیره یا اعمال روی بک‌تست/ریسک باید از Fair Economy مجوز کتبی و مسیر تحویل مجاز گرفته شود.

منبع رسمی: https://www.forexfactory.com/notices

### TradingView

Advanced Charts/Trading Platform در مخزن خصوصی رسمی ارائه می‌شود و پس از درخواست دسترسی TradingView در اختیار توسعه‌دهنده قرار می‌گیرد. کتابخانه بازتوزیع‌پذیر نیست و نباید محتوای آن داخل مخزن عمومی یا ZIP ثالث کپی شود. FAQ رسمی نیز تصریح می‌کند Pine Script پشتیبانی نمی‌شود و قابلیت‌هایی چون Alerts، Strategy Tester و Bar Replay در کتابخانه‌ها وجود ندارند؛ این ابزارها معادل کل وب‌سایت TradingView نیستند.

منابع رسمی:
- https://www.tradingview.com/charting-library-docs/latest/quick-start/
- https://www.tradingview.com/charting-library-docs/latest/resources/Frequently-Asked-Questions/

## 5. اعتبارسنجی اجراشده در این محیط

| کنترل | نتیجه | تفسیر |
|---|---:|---|
| API + MT5 Agent pytest | **115 passed, 2 skipped** | هر دو Skip تست PostgreSQL هستند و `TEST_POSTGRES_URL` در دسترس نبوده است. |
| OpenAPI/JSON Schema export و `--check` | PASS | contract snapshot با کد فعلی همگام است. |
| Python `compileall` | PASS | کامپایل فایل‌های API، Agent و تست‌ها. |
| Vazirmatn typography contract | PASS | فونت سراسری، chart tokens و license notice تأیید شد. |
| TypeScript transpile syntax | **10 فایل، 0 خطای نحوی** | فقط syntax-level؛ جایگزین `tsc --noEmit` نیست. |
| Alembic روی SQLite موقت | PASS | `upgrade head (0008) → downgrade 0007 → upgrade head (0008)`؛ دیتابیس واقعی کاربر دست‌نخورده ماند. |
| جست‌وجوی `order_send` در MT5 Agent | بدون نتیجه | در Agent فعلی مسیر ارسال سفارش وجود ندارد. |
| npm install / frontend typecheck / lint / production build | NOT RUN / BLOCKED | دسترسی npm registry timeout شد؛ `node_modules` و Lockfile در محیط ساخت حاضر نبودند. |
| Browser E2E / responsive / accessibility | NOT RUN | مرورگر و build آماده در این محیط موجود نبود. |
| PostgreSQL integration / هدف Docker Compose | NOT RUN | دو تست PostgreSQL Skip شدند؛ SQLite جایگزین Postgres نیست. |
| MT5 واقعی روی ویندوز و بروکر | NOT RUN در این نسخه | Agent در تست‌ها با Fake Gateway بررسی شده؛ باید پس از اعمال ZIP روی میزبان واقعی اجرا شود. |
| Ruff | NOT RUN | ابزار در محیط نصب نبود. |

## 6. گیت‌های باز برای پذیرش کامل

1. نصب رسمی Advanced Charts با دسترسی/مجوز کاربر و قراردادن فایل‌ها در `apps/web/public/charting_library/`، سپس E2E واقعی Datafeed history/realtime/marks/resize.
2. اخذ اجازه کتبی Forex Factory و API/دریافت مجاز، سپس Event model، timezone/release parsing، data provenance و News Risk Filter تست‌شده.
3. اجرای MT5 `health`, `list-symbols`, `watch` و بررسی Quote/کندل جاری/SSE در Windows واقعی؛ بازبینی timezone، session و contract specs نماد بروکر.
4. اجرای `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build` و Browser E2E در محیط شبکه‌دار.
5. اجرای PostgreSQL Integration tests و Migration روی دیتابیس آزمایشی PostgreSQL.
6. تکمیل خطوط SL/TP هر معامله، trade drilldown و مدل اجرای دقیق‌تر (Tick، swap، margin، partial fills).
7. تکمیل orchestration چندتایم‌فریمی H1/M15/M1، OOS/Walk-Forward، Risk Gate و Signal Center.
8. فقط پس از داده/مجوز معتبر، فعال‌کردن Volume/Market Profile، Order Flow، Depth و Options.

## 7. نتیجه پذیرش

این نسخه یک افزایش واقعی نسبت به ZIP ورودی دارد و مسیر زنده‌ی read-only MT5، چارت در بالای Workbench و Datafeed اختیاری TradingView در کد وجود دارد؛ اما **به‌علت گیت‌های فوق، Phase 8B و کل Release 1 هنوز پذیرفته/آماده انتشار نیستند**. قابلیت‌های غیرفعال یا نیازمند مجوز نباید به کاربر به‌عنوان قابلیت کامل یا functional معرفی شوند.
