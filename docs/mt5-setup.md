# اتصال Read-only به MetaTrader 5 — وضعیت Phase 7

**وضعیت فعلی: PARTIAL.** یک Agent مستقل برای Windows، قرارداد Snapshot سمت API و پنل آخرین Snapshot پیاده شده‌اند. اتصال به ترمینال واقعی، دریافت داده توسط بروکر منتخب و اجرای کامل Compose روی دستگاه هدف هنوز باید توسط کاربر آزمون شود. وجود این کد به معنی اتصال MT5 در حال حاضر نیست.

## معماری

- `services/mt5-agent/` روی Windows میزبان، در همان محیطی اجرا می‌شود که MetaTrader 5 Terminal نصب و باز است.
- `services/api` در Docker یا محیط محلی اجرا می‌شود و خودش بسته `MetaTrader5` را import نمی‌کند.
- Agent از API با حساب دارای نقش `owner` یا ترجیحاً `analyst` وارد می‌شود؛ نشست Cookie سمت سرور و CSRF معتبر استفاده می‌شوند.
- Endpoint `POST /api/v1/mt5/snapshots` فقط داده اعتبارسنجی‌شده از کندل‌های بسته را می‌پذیرد و Dataset مستقل و تغییرناپذیر می‌سازد. Snapshot کاملاً یکسان با همان نسخه ترمینال و مشخصات قرارداد مجدداً استفاده می‌شود.
- Endpoint `GET /api/v1/mt5/status` آخرین Snapshot را گزارش می‌کند و صریحاً می‌گوید که اتصال فعلی ترمینال از API پایش نشده است.
- این فاز **همگام‌سازی افزایشی دائمی** نیست؛ هر بار اجرای `sync` یک Snapshot کامل از تعداد درخواست‌شده کندل‌های بسته می‌فرستد. برای برنامه زمان‌بندی مکرر/دائمی تا زمان طراحی ذخیره‌سازی افزایشی اجرا نکنید، چون هر Snapshot تغییرکرده یک Dataset جدید خواهد بود.

## پیش‌نیازها

- Windows 10/11 یا Windows VPS سازگار، ترمینال رسمی MetaTrader 5 و ورود دستی به حساب/سرور بروکر.
- Python 3.13 x64 (نسخه Agent در این مخزن با `requires-python >=3.13,<3.14` تعریف شده است).
- دسترسی شبکه به API محلی روی `http://localhost:8000` و امکان نصب وابستگی‌ها از PyPI.
- یک حساب اختصاصی API با نقش `analyst`. از گذرواژه حساب معاملاتی MT5 برای API استفاده نکنید.

پکیج رسمی `MetaTrader5` برای Python API فقط وقتی می‌تواند به ترمینال محلی متصل شود که در محیط سازگار نصب شده باشد. مستند رسمی MetaQuotes: <https://www.mql5.com/en/docs/python_metatrader5>.

## نصب Agent در Git Bash ویندوز

ابتدا پروژه اصلی را در آدرسی که استفاده می‌کنید قرار دهید. نمونه زیر فرض می‌کند ریشه پروژه `E:\Project\xauusd-quant-intelligence` است:

```bash
cd /e/Project/xauusd-quant-intelligence/services/mt5-agent
py -3.13 -m venv .venv
source .venv/Scripts/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
export PYTHONPATH="$PWD"
```

بسته `MetaTrader5` فقط برای Windows AMD64 از فایل requirements انتخاب می‌شود؛ اجرای Agent داخل کانتینر Linux API پشتیبانی نمی‌شود، زیرا باید با ترمینال نصب‌شده روی Windows ارتباط برقرار کند.

## پیش از ارسال Snapshot

1. ترمینال MT5 را باز و به حساب/سرور صحیح متصل کنید.
2. Agent هیچ رمز ترمینال یا شماره حسابی به API ارسال نمی‌کند؛ از نشست فعلی ترمینال استفاده می‌کند.
3. فهرست نمادها را بخوانید و نماد دقیق بروکر را پیدا کنید:

```bash
python -m mt5_agent.cli health
python -m mt5_agent.cli list-symbols --contains XAU --limit 100
python -m mt5_agent.cli inspect-symbol --broker-symbol XAUUSD
```

`XAUUSD` فقط برای ترمینالی مناسب است که همین نام را در خروجی `list-symbols` گزارش می‌کند. مقدار `--broker-symbol` باید دقیقاً با نام موجود در همان ترمینال مطابقت داشته باشد؛ پسوندی مانند `m` را فقط وقتی اضافه کنید که واقعاً در فهرست وجود دارد. دستور `list-symbols` فقط می‌خواند و Market Watch را تغییر نمی‌دهد.

## ساخت حساب API برای Agent

حساب مالک را برای استفاده خود کاربر نگه دارید. یک حساب جداگانه با نقش analyst بسازید (پس از Migration موفق):

```bash
cd /e/Project/xauusd-quant-intelligence
docker compose exec api python -m app.cli create-user --username mt5-agent --role analyst
```

گذرواژه را در prompt مخفی CLI وارد کنید. از قراردادن گذرواژه در خط فرمان، فایل Git، log یا اسکریپت زمان‌بندی‌شده خودداری کنید.

## تنظیم ورود Agent به API

از Git Bash، در همان ترمینالی که Agent را اجرا می‌کنید:

```bash
export MT5_API_BASE_URL="http://localhost:8000"
export MT5_API_ORIGIN="http://localhost:3000"
export MT5_API_USERNAME="mt5-agent"
read -r -s -p "API password: " MT5_API_PASSWORD; printf '\n'
export MT5_API_PASSWORD
```

به‌صورت اختیاری، اگر چند ترمینال نصب‌شده دارید:

```bash
export MT5_TERMINAL_PATH="C:/Program Files/MetaTrader 5/terminal64.exe"
export MT5_AGENT_MAX_BARS=10000
export MT5_AGENT_MAX_QUOTE_AGE_SECONDS=60
```

پیش از Sync، فقط داده را دریافت و اعتبارسنجی کنید. دستور dry-run هیچ درخواست Snapshot به API ارسال نمی‌کند:

```bash
python -m mt5_agent.cli sync \
  --symbol XAUUSD \
  --broker-symbol XAUUSD \
  --timeframe M1 \
  --count 1000 \
  --dry-run
```

اگر خلاصه و بازه زمانی دریافتی درست بود، `--dry-run` را حذف کنید:

```bash
python -m mt5_agent.cli sync \
  --symbol XAUUSD \
  --broker-symbol XAUUSD \
  --timeframe M1 \
  --count 1000
```

پس از پایان:

```bash
unset MT5_API_PASSWORD
```

سپس در اپ، «وضعیت MT5 و آخرین Sync» را باز کنید یا وضعیت را تازه‌سازی کنید. `SNAPSHOT_AVAILABLE` فقط ثبت یک Snapshot موفق را نشان می‌دهد؛ اتصال لحظه‌ای ترمینال را تضمین نمی‌کند.

## قرارداد داده و محدودیت‌ها

- برای دریافت کندل، Agent از `copy_rates_from_pos(symbol, timeframe, 1, count)` استفاده می‌کند؛ در MT5 موقعیت صفر کندل جاری را برمی‌گرداند و شروع از یک برای این جریان، کندل در حال شکل‌گیری را حذف می‌کند. مرجع: <https://www.mql5.com/en/docs/python_metatrader5/mt5copyratesfrompos_py>.
- نرخ‌ها به UTC تبدیل و از قدیمی به جدید مرتب می‌شوند. Timestamp تکراری، OHLC نامعتبر، قیمت غیرمثبت و حجم منفی رد می‌شوند.
- `tick_volume` و `real_volume` مستقل نگه داشته می‌شوند. ستون `spread` از MT5 بر حسب **broker points** ثبت می‌شود، نه واحد قیمت؛ این واحد در metadata نشان داده می‌شود. Spread مورد استفاده بک‌تست هنوز باید در مدل هزینه به‌طور صریح تعریف شود.
- Quote فقط در CLI تشخیصی نمایش داده می‌شود، با وضعیت `QUOTE_AVAILABLE`, `STALE` یا `NO_VALID_QUOTE` و زمان/سن آن. Quote در Snapshot ذخیره نمی‌شود و UI فعلی آن را قیمت زنده اعلام نمی‌کند.
- مشخصات قرارداد از Terminal گزارش می‌شوند؛ اصالت بروکر یا درست‌بودن تنظیمات حساب مستقل از ترمینال اثبات نمی‌شود. مقادیر صفر/ناموجود به‌عنوان unknown (`null`) حفظ می‌شوند.
- API منشأ را `USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED` علامت می‌زند؛ هویت Agent یا داده MT5 با امضای رمزنگاری مستقل تصدیق نمی‌شود.
- در صورت نبود terminal، نماد یا تاریخچه، Agent خطای کددار چاپ می‌کند و داده جعلی ایجاد نمی‌کند.
- Agent متدی برای ارسال سفارش ندارد. `order_send` و اجرای زنده خارج از Release 1 هستند.

## آنچه هنوز تکمیل نشده است

- اجرای موفق با ترمینال/بروکر واقعی و ثبت log غیرحساس از آن.
- همگام‌سازی incremental با cursor پایدار، retry/reconnect پس از قطع اتصال در طول کار، Job زمان‌بندی‌شده و سیاست retention.
- دریافت و ذخیره Quote زنده در API، و وضعیت اتصال لحظه‌ای قابل پایش از UI.
- آزمون واقعی PostgreSQL/Docker Compose و typecheck/lint/build نهایی Frontend.

تا بستن این Gateها، این قابلیت را «Agent خواندنی اولیه» بدانید، نه Data Feed دائم یا سرویس تولیدی.

## دریافت Batch محدود Tick تاریخی — Phase 2 (2026-11-06)

نسخه Agent در Phase 2 امکان دریافت Batch تاریخی Tick از همان ترمینال را با `copy_ticks_from` اضافه کرده است. این قابلیت یک Pull محدود است، نه سرویس Streaming دائمی و نه داده‌ی تجمیع‌شده بازار جهانی.

ابتدا مطمئن شوید API در دسترس است و حساب Agent همچنان نقش `analyst` دارد. سپس زمان شروع باید ISO-8601 و دارای UTC offset باشد:

```bash
python -m mt5_agent.cli ticks \\
  --symbol XAUUSD \\
  --broker-symbol <EXACT_MT5_SYMBOL> \\
  --from-utc 2026-11-06T08:00:00Z \\
  --count 1000 \\
  --flags ALL \\
  --dry-run
```

پس از بررسی تعداد، بازه و نماد، `--dry-run` را حذف کنید تا Batch به `POST /api/v1/mt5/ticks` ارسال شود. سقف هر درخواست 5,000 Tick است. `ALL`, `INFO` و `TRADE` دقیقاً نوع Filter دریافتی از ترمینال‌اند؛ انتخاب آن‌ها به معنی طبقه‌بندی Aggressor Side نیست.

Endpointهای داده:

- `GET /api/v1/market/ticks?symbol=XAUUSD&broker_symbol=<EXACT_MT5_SYMBOL>&limit=1000` برای مشاهده Tickهای ذخیره‌شده؛
- `GET /api/v1/market/ticks/candles?symbol=XAUUSD&from_utc=...&to_utc=...&timeframe=M1&price_basis=LAST` برای تجمیع OHLC مبتنی بر Last؛
- `price_basis=MID` میانگین Bid/Ask است و همیشه با `data_classification=ESTIMATED` بازگردانده می‌شود. Tick count حجم معامله نیست و در کندل‌ها حجم ساخته نمی‌شود.

داده با منشأ `BROKER_REPORTED` و نام دقیق نماد بروکر ذخیره می‌شود. Event hash بر پایه زمان میلی‌ثانیه و فیلدهای Tick است؛ چون شناسه بومی یکتا از Provider دریافت نمی‌شود، دو Tick کاملاً یکسان در یک میلی‌ثانیه ممکن است به‌عنوان یک رکورد تکراری شناخته شوند. جدول خام Append-only است؛ اصلاح داده باید در آینده به‌صورت reconciliation/revision جداگانه مدل شود.

این مسیر به‌صورت واقعی روی Windows MT5/بروکر منتخب در محیط حاضر اجرا نشده است. قبل از زمان‌بندی یا اتکا به داده عملیاتی، ابتدا با `--dry-run` و سپس Batch کوچک روی ترمینال واقعی تست شود. برای رفتار و محدودیت دقیق فیلدها به مرجع رسمی MQL5 رجوع کنید: <https://www.mql5.com/en/docs/python_metatrader5/mt5copyticksfrom_py>.
