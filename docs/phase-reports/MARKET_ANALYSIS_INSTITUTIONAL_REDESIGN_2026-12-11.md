# گزارش بازطراحی تب تحلیل بازار — ۱۱ دسامبر ۲۰۲۶

## دامنه

این تغییر صرفاً برای صفحهٔ `market-analysis` و اتصال‌های ضروری آن در Shell انجام شده است. هیچ‌یک از صفحات Dashboard، Live Trading، ICT Analysis و سایر تب‌ها عمداً بازطراحی یا restyle نشده‌اند. برای استفاده از نمودار مشترک و قابلیت بارگذاری تاریخچه، دو اتصال محدود در `QuantWorkbench` و `MarketChart` تغییر کرده‌اند؛ تغییرات `MarketChart` فقط وقتی در کانتینر مخصوص Market Analysis قرار دارد فعال می‌شوند.

## مبنای طراحی

مگاپرامپت موجود در `docs/MEGAPROMPT.md`، بخش‌های ۱۱.۱ تا ۱۱.۳، سه اصل را الزام می‌کند:

- **Chart-centric:** نمودار OHLC تعاملی با Crosshair، Zoom، تاریخچهٔ قبلی، Volume و لایه‌های تحلیلی.
- **Institutional Trading Workbench:** تراکم اطلاعاتی بالا، سلسله‌مراتب واضح، سطوح آرام و داده‌محور؛ پرهیز از کارت‌های تکراری، Glow و Glassmorphism اغراق‌شده.
- **Data provenance:** تفکیک REAL / PROXY / ESTIMATED و نمایش unavailable به‌جای ساختن داده.

## مشکلات شناسایی‌شده و اصلاحات

### ساختار و تجربهٔ کاربری

1. صفحه فاقد نمودار اصلی تعاملی و Chart-centric بود و فقط به نمودارهای کوچک تایم‌فریم متکی بود. اکنون نمودار اصلی با استفاده از کامپوننت مشترک Lightweight Charts در مرکز Workspace قرار دارد.
2. هشت تب تحلیلی و مقصدهای پیمایش آن‌ها حفظ شده‌اند؛ ساختار صفحه شامل KPI، نمودار اصلی، تحلیل چندتایم‌فریم، پروفایل، Insights، Order Flow، Correlation، Sentiment، Calendar و Performance است.
3. نوار OHLC با Crosshair هماهنگ شده و در نبود Crosshair آخرین کندل بسته را نمایش می‌دهد.
4. عرض و ارتفاع نمودار از طریق کنترل‌های موجود `MarketChart` قابل تنظیم و در Local Storage ذخیره می‌شوند. تنظیمات ذخیره‌شدهٔ خراب بدون متوقف‌کردن صفحه نادیده گرفته می‌شوند.
5. بارگذاری تاریخچهٔ قدیمی از loader موجود Workbench متصل شده و هنگام Replay غیرفعال است.
6. استایل‌ها زیر `.market-analysis-page` محدود شده‌اند. یک override محدود و نهایی، پوستهٔ عمومی قدیمی را که بعدتر در Cascade روی کلاس‌های `ma-card` گرادیان، Glow و Blur تحمیل می‌کرد، فقط برای این صفحه خنثی می‌کند.
7. نسخهٔ Dark و Light، breakpoints تبلت/موبایل، focus-visible، حالت reduced-motion، و مرزبندی RTL فارسی / LTR اعداد و زمان‌ها حفظ یا تکمیل شده‌اند.

### صحت داده و محاسبات

1. OHLCهای نامعتبر (مقادیر غیرمتناهی یا هندسهٔ ناسازگار High/Low)، timestamp نامعتبر و رکوردهای تکراری بر اساس epoch حذف/یکپارچه می‌شوند.
2. فقط کندل‌هایی که `is_closed === true` دارند وارد نمودار تحلیلی و محاسبات تصمیم‌محور می‌شوند؛ وضعیت نامعلوم به‌اشتباه بسته‌شده فرض نمی‌شود.
3. برای یک Dataset فقط یک مبنای حجم انتخاب می‌شود: Real Volume یا Tick Volume. این دو در یک سری ترکیب نمی‌شوند و پوشش منبع پس از deduplicate محاسبه می‌شود تا duplicateها نتیجه را منحرف نکنند.
4. اگر منبع حجم وجود داشته باشد اما در پنجرهٔ موردنیاز مشاهدهٔ مثبت نداشته باشد، محاسبات حجم unavailable می‌مانند؛ شمارش کندل جایگزین حجم واقعی نمی‌شود.
5. EMA با seed مبتنی بر SMA کامل آغاز می‌شود و تا تکمیل دوره مقدار نمی‌دهد. ATR از روش Wilder و پس از تکمیل نمونهٔ لازم محاسبه می‌شود.
6. Correlation بر اساس بازده‌هایی محاسبه می‌شود که هم ابتدا و هم انتهای بازهٔ زمانی‌شان در دو سری یکی است. حداقل ۸ زوج لازم است و سری ثابت/کم‌نمونه مقدار ساختگی تولید نمی‌کند.
7. FVG پس از Mitigation کامل از فهرست نواحی تازه حذف می‌شود و Mitigation جزئی جداگانه علامت می‌خورد.
8. Delta و CVD از OHLC و حجم کندل، فقط به‌صورت تخمینی محاسبه می‌شوند و با برچسب `ESTIMATED` مشخص‌اند؛ Footprint و Bid/Ask Imbalance بدون معاملات Bid/Ask یا Level-2 غیرفعال می‌مانند.
9. TPO از Volume Profile تفکیک شده و وقتی پروفایل TPO انتخاب شود، برچسب TPO نمایش داده می‌شود؛ دیگر به اشتباه Profile یا VP نامیده نمی‌شود.
10. Key Insights فقط مواردی را نشان می‌دهد که از دادهٔ موجود قابل استنتاج باشند؛ Sweep یا رویداد خبری تأییدنشده جعل نمی‌شود.
11. نتایج Multi-timeframe و Correlation هنگام تغییر Dataset با پاسخ Dataset قبلی نمایش داده نمی‌شوند.
12. Tone وضعیت‌ها اصلاح شده است: وضعیت unavailable خنثی، Bullish سبز، Bearish قرمز، Consolidation فیروزه‌ای و وضعیت‌های High/Low volatility معنای جدا دارند.

## فایل‌های تغییرکرده

- `apps/web/components/terminal/MarketAnalysisPage.tsx`
- `apps/web/components/QuantWorkbench.tsx` (اتصال props تاریخچه/داده فقط برای Market Analysis)
- `apps/web/components/MarketChart.tsx` (پشتیبانی محدود از عرض کانتینر Market Analysis)
- `apps/web/lib/market-analysis.ts` (ماژول pure helper جدید برای normalization و محاسبات)
- `apps/web/app/globals.css` (پوستهٔ اختصاصی و override نهایی فقط برای Market Analysis)
- `scripts/quality/check_market_analysis.py`
- `scripts/quality/market-analysis-runtime-smoke.cjs` (تست Runtime جدید)
- `docs/ui/MARKET_ANALYSIS_IMPLEMENTATION.md`
- `docs/phase-reports/MARKET_ANALYSIS_INSTITUTIONAL_REDESIGN_2026-12-11.md`

## اعتبارسنجی انجام‌شده

| بررسی | نتیجه |
|---|---:|
| قراردادهای اختصاصی Market Analysis | PASS — ۳۸ قرارداد |
| Runtime smoke محاسبات بازار | PASS — ۲۶ assertion |
| Persian RTL contract | PASS |
| Transpile چهار فایل TS/TSX در دامنه | ۰ خطای نحوی |
| Parse کل `globals.css` | ۰ خطای نحوی |
| تطبیق baseline checkerهای Dashboard / Design System / Build Contracts | همان خطاها در ZIP اولیه و سورس اصلاح‌شده تکرار شدند |

### خطاهای baseline خارج از دامنه

سه checker عمومی `check_reference_dashboard.py`، `check_phase2_design_system.py` و `check_frontend_build_contracts.py` در سورس ورودی نیز دقیقاً با همین موارد شکست می‌خوردند: قراردادهای قدیمی هندسه و استایل Dashboard، انتظار وجود فایل مشترک `TerminalGlassTheme.css`، و انتظار تعریف explicit برای Turbopack root. این موارد از سورس اولیه به ارث رسیده‌اند و خارج از دامنهٔ اصلاح Market Analysis باقی گذاشته شدند.

### محدودیت اعتبارسنجی

نصب وابستگی‌های npm در محیط اجرا کامل نشد/به timeout رسید؛ در نتیجه اجرای کامل `next build`، ESLint و typecheck سراسری با وابستگی‌های lockشده در این محیط تأیید نشده است. بررسی‌های نحوی، تست‌های اختصاصی و smoke testهای بالا جایگزین Build کامل نیستند. Build نهایی باید روی محیط توسعه با `npm ci` موفق اجرا شود.

## دستورهای پیشنهادی برای اعتبارسنجی روی سیستم توسعه

از مسیر `apps/web`:

```bash
npm ci --no-audit --no-fund
npm run typecheck
npm run lint
npm run build
```

از ریشهٔ Repository:

```bash
python scripts/quality/check_market_analysis.py
node scripts/quality/market-analysis-runtime-smoke.cjs
python scripts/quality/check_persian_rtl.py
```
