# ممیزی تطابق Phase 09 با مگاپرامپت و نقشه‌راه

**تاریخ ممیزی:** 2026-10-27  
**مبنای ممیزی:** ZIP دریافت‌شده از کاربر در 2026-10-26، مگاپرامپت جامع XAU/USD و نقشه‌راه اجرایی 15 فازی.  
**قاعده گزارش:** وجود فایل، دکمه یا schema به‌تنهایی قابلیت کامل محسوب نشده است. هرجا بیلد مرورگر، PostgreSQL یا ترمینال واقعی MT5 اجرا نشده، صریحاً «تأییدنشده» اعلام می‌شود.

> **یادداشت نسخه:** این گزارش ممیزی تاریخی Phase 09 در 2026-10-27 است و پیش از افزونه Phase 8B تهیه شده است. وضعیت فعلی فید Quote زنده، Datafeed اختیاری TradingView و پنل Forex Factory در `docs/phase-status.md` و `docs/phase-reports/PHASE08B_FULL_CONFORMANCE_AUDIT_FA.md` ثبت شده است.

## جمع‌بندی اجرایی

Phase 09 اکنون فراتر از یک فرم یا mock منفرد، دارای موتور استراتژی declarative، اعتبارسنجی StrategySpec، اندیکاتورهای داخلی، فیلترهای ترکیبی، بک‌تست تاریخی، Forward/Paper test روی کندل‌های بسته‌شده، نشانگرهای معامله/سیگنال و کتابخانه نسخه‌بندی‌شده استراتژی است. با این وجود، این **به‌معنای تطابق کامل محصول با مگاپرامپت نیست**. پروژه همچنان یک Research Workbench محلی در حال توسعه است؛ release-ready اعلام نمی‌شود.

### تغییرات واقعی این ممیزی نسبت به ZIP ورودی

- اصلاح VWAP برای انتخاب یک منبع حجم سازگار در کل سری: `real_volume` کامل و معتبر در اولویت، و در غیر این صورت `tick_volume` کامل و معتبر؛ هیچ مخلوط‌کردن ردیف‌به‌ردیف انجام نمی‌شود. اگر حجم مناسب وجود نداشته باشد، VWAP ناموجود می‌ماند و بک‌تست/Forward برای استراتژی وابسته به VWAP با خطای صریح متوقف می‌شود.
- قابل‌تنظیم‌کردن Reset و ساعت آغاز Session برای VWAP؛ خروجی سه‌خطی Bollinger Bands با Upper/Middle/Lower.
- اصلاح Momentum از signal-on-level به signal-on-crossing برای جلوگیری از سیگنال تکراری در هر کندل ماندگار بالای آستانه.
- محاسبه حداقل warm-up bars براساس استراتژی، مؤلفه‌های Mix و فیلترهای فعال؛ بک‌تست و ایجاد/پیشروی جلسه‌ی Forward با تاریخچه ناکافی به‌صورت صریح رد می‌شوند.
- فیلتر REGIME با فاصله EMA سریع/آهسته نرمال‌شده با ATR؛ ترکیب فیلترها با `ALL`, `ANY`, `N_OF_M`.
- کتابخانه Strategy Definition و نسخه‌های immutable: API برای ساخت تعریف، لیست‌کردن، افزودن نسخه و فهرست نسخه‌ها؛ hash محتوای canonical و رویداد Audit. دسترسی به تعریف با نقش و سازنده محدود شده است. Migration 0005 schema و migration 0006 triggerهای append-only را اضافه می‌کنند؛ تست خودکار Update/Delete و حذف والد در SQLite مانع mutation را بررسی می‌کند.
- Strategy Mix UI اکنون پارامترهای مجزا برای هر مؤلفه‌ی انتخابی می‌گیرد و هنگام بارگذاری یک نسخه، تنظیمات مؤلفه‌ها بازسازی می‌شوند؛ قبل از اصلاح، پارامترهای چند مؤلفه از فرم مشترک گرفته می‌شدند.
- خروجی Freshness سن کندل آخر پردازش‌شده را از سن Snapshot واردشده جدا می‌کند.
- مستندات وضعیت فاز و محدودیت‌ها اصلاح شده‌اند تا تعداد تست‌های واقعی و گیت‌های باز منعکس شوند.

## تطبیق قابلیت‌های درخواستی

| نیاز مگاپرامپت | وضعیت | شواهد / محدودیت |
|---|---|---|
| نمودار تعاملی مبتنی بر TradingView | پیاده‌سازی پایه | از Lightweight Charts رسمی استفاده شده؛ OHLC را Backend می‌دهد. این کتابخانه خودش datafeed یا indicator آماده ندارد. |
| ریسایز واقعی نمودار | پیاده‌سازی‌شده در کد | تغییر عرض و ارتفاع، کنترل drag و کنترل‌های صفحه‌کلید؛ تست مرورگر responsive هنوز اجرا نشده است. |
| Overlay و pane اندیکاتورها | پیاده‌سازی داخلی | EMA/SMA، RSI، ATR، VWAP، MACD/MACD Signal و Bollinger Bands. پارامتر سفارشی در UI برای EMA/SMA/RSI/ATR موجود است؛ catalog/فرمول‌های همه اندیکاتورهای TradingView نیست. |
| اجرای Pine Script یا اسکریپت‌های Community | پشتیبانی نمی‌شود | Lightweight Charts اجرای Pine ندارد. طبق مستندات رسمی TradingView، Pine Script در Advanced Charts/Trading Platform هم پشتیبانی نمی‌شود؛ custom studies باید با JavaScript و API همان کتابخانه بازپیاده‌سازی شوند. |
| Price Action | پیاده‌سازی محدود | الگوهای Engulfing و Pin Bar با قوانین قطعی؛ الگوی کندلی به‌تنهایی تضمین‌کننده‌ی کیفیت ورود نیست. |
| Trend/Pullback | پیاده‌سازی محدود | EMA crossover و Trend/Pullback با پارامترهای صریح. ارزیابی جامع HH/HL/LH/LL، multi-timeframe context و سناریوهای پیشرفته هنوز کامل نیست. |
| VWAP | پیاده‌سازی با گیت کیفیت | VWAP مبتنی بر منبع حجم سازگار و Reset Session/UTC day؛ اگر حجم قابل‌استفاده نباشد، محاسبه/بک‌تست به‌صورت صریح fail می‌شود. نوع Tick Volume به‌عنوان حجم واقعی مبادله‌شده فرض نمی‌شود. |
| ORB | پیاده‌سازی پایه | ساعت شروع، مدت محدوده و timezone صریح؛ پوشش کامل قوانین خاص هر بازار/بروکر و آزمون همه تنظیمات هنوز نیازمند تست گسترش‌یافته است. |
| Momentum | پیاده‌سازی پایه | threshold و lookback پارامتری؛ صدور سیگنال در عبور از آستانه، نه در هر کندل ماندگار در یک سمت آن. |
| Liquidity Sweep / شکست ناموفق | پیاده‌سازی تعریف‌شده و محدود | Sweep به‌عنوان رفتار قیمت مشاهده‌شده، نه ادعای اثبات Stop Hunt یا نیت بازیگر. حجم/Delta برای تأیید وارد نمی‌شود مگر داده معتبر موجود باشد. |
| ICT/FVG/MSS/Equal High-Low/OB/Premium-Discount/Previous Period | پیاده‌سازی محدود | پیاده‌سازی‌های الگوریتمی مشخص در StrategySpec؛ این برچسب‌ها معادل هر تفسیر رایج یا تمام قوانین تجاری ICT نیستند. Kill Zone و timezone قابل تنظیم‌اند؛ تست DST و پوشش کامل مفهوم‌های ICT نیازمند توسعه بیشتر است. |
| Strategy Mix و فیلتر هوشمند | پیاده‌سازی‌شده در موتور، نیازمند آزمون UI | `ALL/ANY/N_OF_M` برای مؤلفه‌ها و فیلترها؛ فیلترهای EMA trend، RSI range، VWAP side، session، Kill Zone، ATR min/max و regime. پارامترهای اجزای Mix در UI جداگانه‌اند. |
| سیگنال ورود/خروج روی چارت | پیاده‌سازی پایه | سیگنال نظری از fill فرضی جداست؛ مارکرهای معامله از Trade Ledger می‌آیند و اجرا طبق فرض Open کندل بعدی است. |
| خطوط Entry/SL/TP روی چارت | جزئی / ناقص | مارکر ورود و خروج موجود است؛ سطوح تاریخی دقیق SL و TP به‌عنوان فیلدهای مستقل Trade Ledger و خطوط مربوطه روی نمودار هنوز کامل نیستند. SL/TP در مدل اجرا می‌تواند مبتنی بر ATR باشد، اما این با ترسیم سطح واقعی هر معامله یکی نیست. |
| بک‌تست تاریخی تکرارپذیر | پیاده‌سازی پایه | Dataset hash، StrategySpec/hash، مدل هزینه، ledger و equity/drawdown. خروجی OHLC-only است و tick-accurate نیست؛ swap، margin، partial fill و تمام جزئیات اختصاصی اجرای بروکر مدل نشده‌اند. |
| Live Forward/Paper Test | پیاده‌سازی روی Snapshot کندل بسته‌شده | جلسه‌ی ماندگار، checkpoint، تطبیق overlap و ledger؛ Agent Snapshot جدید را بعد از کندل بسته‌شده می‌فرستد. این Quote stream زنده، Tick replay یا ارسال سفارش واقعی نیست. |
| Live order execution | خارج از محدوده | `order_send` عمداً اضافه نشده؛ سفارش واقعی در Release 1 غیرفعال/پیاده‌سازی‌نشده است. |
| OOS و Walk-Forward | هنوز پیاده‌سازی نشده | در roadmap به‌عنوان گیت بعدی موتور بک‌تست باقی است. |
| Risk Gate، Signal Center کامل، AI Strategy Lab/Chat Export، Economic Calendar | ناقص/آغازنشده | اجزای لازم برای محصول کامل مگاپرامپت هنوز پیاده‌سازی نشده‌اند. |
| Volume/Market Profile، Delta/Footprint، Absorption، Depth/Heatmap، Options/GEX | غیرفعال به‌علت نبود داده/ماژول | نباید mock یا عدد تخمینی به‌عنوان داده واقعی نمایش داده شود؛ وضعیت `DISABLED_DATA_UNAVAILABLE` باید حفظ شود. |
| Build/typecheck/lint/E2E وب | تأییدنشده | فقط syntax transpile روی ۹ فایل TypeScript/TSX اجرا شده؛ جایگزین TypeScript typecheck یا Next.js production build نیست. `package-lock.json` همچنان تولید/تأیید نشده است. |
| PostgreSQL / Compose هدف | تأییدنشده | تست‌های وابسته به `TEST_POSTGRES_URL` اجرا نشده‌اند؛ migration تستی SQLite جایگزین PostgreSQL نیست. |

## جزئیات صحت Quant/Backtest

- سیگنال باید از کندل بسته‌شده محاسبه شود؛ fill فرضی در Open کندل بعد انجام می‌شود تا استفاده مستقیم از Close همان کندل برای اجرای معامله، نگاه به آینده ایجاد نکند.
- برخورد هم‌زمان SL/TP در یک کندل OHLC طبق فرض محافظه‌کارانه‌ی مستند حل می‌شود. چون ترتیب مسیر قیمت داخل کندل معلوم نیست، این فرض معادل اجرای واقعی Tick نیست.
- فیلتر و استراتژی وابسته به داده‌ای که وجود ندارد نباید بی‌صدا همه‌ی سیگنال‌ها را رد کند یا حجم ناموجود را صفر در نظر بگیرد؛ در صورت dependency صریح، اجرا با خطا/وضعیت روشن متوقف می‌شود.
- Hash نسخه‌ی Strategy به محتوای canonical وابسته است. نسخه‌های قبلی از API حذف/ویرایش نمی‌شوند و تغییر فقط با ساخت نسخه‌ی جدید ممکن است.
- Forward Test تنها Snapshotهای جدید را پردازش می‌کند؛ timestamp بار آخر مهم‌تر از زمان import است. در زمان تعطیلی بازار یا قدیمی‌بودن کندل، این حالت نباید به‌عنوان قیمت جاری نمایش داده شود.

## تست‌های اجراشده در این بازبینی

در محیط اجرای ممیزی:

- `PYTHONPATH=services/api:services/mt5-agent python -m pytest -q services/api/tests services/mt5-agent/tests` — **107 passed, 2 skipped** در 14.12 ثانیه.
- دو Skip مربوط به `test_postgres_integration.py` و فقدان `TEST_POSTGRES_URL` هستند؛ PASS محسوب نمی‌شوند.
- `PYTHONPATH=services/api python scripts/export_contracts.py` و سپس `PYTHONPATH=services/api:services/mt5-agent python scripts/export_contracts.py --check` — PASS.
- `python -m compileall -q services/api/app services/api/tests services/mt5-agent/mt5_agent services/mt5-agent/tests` — PASS.
- `python scripts/quality/check_typography.py` — PASS.
- TypeScript syntax transpile روی ۹ فایل `ts/tsx` — **۰ خطای نحوی**؛ semantic typecheck انجام نشده است.
- Migration chain و triggerهای immutability روی SQLite در تست خودکار اجرا شده‌اند؛ PostgreSQL trigger path در این محیط اجرا نشده است.

## گیت‌های لازم قبل از پذیرش Phase 09

1. تولید/بازبینی `apps/web/package-lock.json` در محیط دارای registry، سپس `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build`.
2. اجرای `TEST_POSTGRES_URL=...` علیه PostgreSQL تستی و تأیید Migrationهای 0001 تا 0006، شامل triggerهای immutability و تست RBAC.
3. اجرای Compose واقعی در ماشین کاربر و بررسی API readiness، login، کتابخانه Strategy/version history، تنظیم Strategy Mix، اجرای Backtest و تطبیق markerها با Trade Ledger در مرورگر.
4. اجرای MT5 `health`, `list-symbols`, سپس dry-run و Snapshot تازه‌ی XAUUSD؛ Snapshot موجود که کاربر گزارش کرده آخرین کندلش `2026-10-23T22:58:00Z` است و برای شروع تازه‌ی Forward Test در 2026-10-27 قدیمی است.
5. افزودن SL/TP line overlays به نمودار با نگه‌داری سطوح در Trade Ledger، Multi-timeframe orchestration و OOS/Walk-Forward را برای ادعای انطباق کامل انجام دهید.
6. ادامه Phase 10/11/12 roadmap: اجرای بک‌تست مقاوم‌تر، Risk Gate و Signal Center، سپس AI Lab/Chat Export؛ تا آن زمان محصول کامل مگاپرامپت نیست.

## منابع فنی TradingView

- [TradingView — Lightweight Charts vs Advanced Charts](https://www.tradingview.com/charting-library-docs/latest/getting_started/product-comparison/): Lightweight Charts کتابخانه نمودار است، نه datafeed یا مجموعه اندیکاتورهای آماده.
- [TradingView — Custom indicators](https://www.tradingview.com/charting-library-docs/latest/custom_studies/): custom indicators برای Advanced Charts/Trading Platform باید با API جاوااسکریپت ساخته شوند.
- [TradingView — FAQ](https://www.tradingview.com/charting-library-docs/latest/resources/Frequently-Asked-Questions/): Pine Script در Advanced Charts/Trading Platform پشتیبانی نمی‌شود.
