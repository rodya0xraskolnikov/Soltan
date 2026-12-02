# روش‌شناسی Backtest و Forward Test — موتور `0.2.0`

## 1. بک‌تست تاریخی

1. فقط کندل‌های `is_closed=true` وارد موتور می‌شوند. کندل‌های باز/با وضعیت نامعلوم در شمارش استفاده‌شده وارد نمی‌شوند.
2. ورودی‌ها بر اساس زمان مرتب و Timestampها باید یکتا باشند؛ ترتیب زمانی تکراری یا نامعتبر رد می‌شود.
3. سیگنال از اطلاعات کندل بسته‌شده `i` محاسبه می‌شود و اقدام در Open کندل بعدی `i+1` انجام می‌شود. ورود در Close کندلی که سیگنال را ایجاد کرده مجاز نیست.
4. داده با `dataset_hash`، قوانین با `strategy_hash`، مدل هزینه و `ENGINE_VERSION` به نتیجه متصل می‌شوند. تغییر Spec باید hash و اجرای جدید ایجاد کند؛ نتیجه قبلی نباید بازنویسی شود.
5. اگر پوزیشن در پایان دیتاست باز بماند، در Close آخرین کندل بسته‌شده تسویه فرضی می‌شود.

## 2. مدل اجرای معامله و هزینه

- Spread به‌صورت نیم‌spread در هر سمت و Slippage به‌صورت قیمت adverse در هر سمت اعمال می‌شود.
- Commission بر اساس lot و commission per lot per side برای ورود و خروج منظور می‌شود.
- PnL به‌صورت تغییر قیمت × contract units per lot × quantity lots محاسبه می‌شود. `quote_currency` فعلاً برچسب واحد است؛ تبدیل FX خودکار وجود ندارد.
- `stop_loss_atr_multiple` و `take_profit_atr_multiple` اختیاری‌اند؛ فاصله از ATR در کندل سیگنال محاسبه و برای پوزیشن تعیین می‌شود.
- اگر SL و TP در یک کندل OHLC هر دو لمس شوند، **SL مقدم فرض می‌شود** تا نتیجه محافظه‌کارانه باشد؛ OHLC ترتیب واقعی intrabar را نشان نمی‌دهد.
- در صورت Gap از سطح SL/TP، قیمت Open برای خروج در نظر گرفته می‌شود اگر از سطح عبور کرده باشد؛ سپس هزینه adverse اعمال می‌شود.

این مدل هنوز شامل Swap/financing، margin call، partial fills، latency، broker rejection، بازار کم‌عمق، متغیرهای تاریخی spread، market impact و tick-by-tick ordering نیست؛ نباید خروجی را Fill واقعی بروکر دانست.

## 3. Metrics و داده‌های ذخیره‌شده

گزارش شامل gross/net PnL، هزینه کمیسیون، total return، تعداد معاملات، Win/Loss، Win Rate، Net Profit Factor، Expectancy و Maximum Drawdown (مقدار و درصد) است. در نبود مخرج معتبر برای Profit Factor مقدار `null` گزارش می‌شود، نه بی‌نهایت ساختگی. Equity و Trade Ledger، نسخه StrategySpec، مدل اجرا، Dataset hash و موتور برای بازتولید نتیجه نگه‌داری می‌شوند.

## 4. Forward / «بک‌تست لایو»

قابلیت فعلی یک **Closed-Bar Forward/Paper Simulation** است؛ به‌معنای زیر:

- جلسه فقط از Dataset ثبت‌شده توسط Windows MT5 read-only Agent و با نماد/تایم‌فریم منطبق آغاز می‌شود.
- آخرین کندل بسته‌شده در نقطه آغاز، فقط checkpoint است؛ هیچ معامله‌ای روی تاریخچه قبلی ساخته نمی‌شود. پوزیشن و معامله‌های جلسه از کندل‌های جدید بعد از شروع تشکیل می‌شوند.
- هر بار Snapshot جدید برسد، فقط کندل‌های بسته‌شده پس از آخرین checkpoint پردازش می‌شوند. timestamp کندل checkpoint باید در Snapshot جدید وجود داشته باشد و hash محتوای آن تغییر نکرده باشد.
- اگر هم‌پوشانی از بین برود یا کندل قبلی اصلاح شده باشد، جلسه به `NEEDS_RECONCILIATION` می‌رود تا داده از دست‌رفته یا اصلاح بروکر بدون هشدار به معامله تبدیل نشود.
- تازه‌بودن آغاز جلسه از Timestamp آخرین کندل محاسبه می‌شود، نه از زمان import؛ داده قدیمی یا Timestamp بیش‌ازحد آینده رد می‌شود. سقف عمر پایه با حداقل 30 دقیقه یا سه برابر طول timeframe (هرکدام بزرگ‌تر) محاسبه می‌شود.
- خروجی، دفتر معاملات **فرضی** با مدل هزینه یکسان و وضعیت پوزیشن، Equity و Drawdown را ثبت می‌کند. سفارش MT5 ارسال نمی‌شود.
- `mt5_agent.cli watch` فقط بسته‌شدن کندل جدید را پایش می‌کند و Snapshot تازه می‌فرستد؛ تا وقتی این فرآیند فعال نباشد، Forward Test خودکار پیش نمی‌رود. این یک stream پیوسته قیمت/Quote نیست.

### اجرای محلی نمونه

ابتدا از ترمینال MT5 نماد درست را کشف و Snapshot تازه بگیرید:

```bash
python -m mt5_agent.cli list-symbols --contains XAU
python -m mt5_agent.cli sync --symbol XAUUSD --broker-symbol XAUUSD --timeframe M1 --count 1000 --dry-run
python -m mt5_agent.cli sync --symbol XAUUSD --broker-symbol XAUUSD --timeframe M1 --count 1000
```

پس از ورود به UI، Dataset تازه MT5 را انتخاب کنید، مدل اجرای فرضی را کامل کنید و Forward Test را آغاز کنید. سپس Watch را با همان نام دقیق نماد بروکر در یک ترمینال جداگانه اجرا کنید:

```bash
python -m mt5_agent.cli watch --symbol XAUUSD --broker-symbol XAUUSD --timeframe M1 --count 1000 --interval-seconds 15
```

Watch پایدار و پیوسته اجرا می‌شود تا با `Ctrl+C` متوقف شود. اگر Timestamp یا تاریخچه Snapshot بین دو sync سازگار نباشد، جلسه با وضعیت reconciliation متوقف می‌شود؛ سپس baseline جدید و جلسه جدیدی از Snapshot تازه بسازید، نه اینکه نتایج ناهم‌خوان را به هم بچسبانید.

## 5. اندیکاتورها و نقاط چارت

اندیکاتورها از همان Dataset بسته‌شده محاسبه می‌شوند، نه از Feed TradingView. Historical Backtest نقاط Entry/Exit ثبت‌شده در ledger را نشان می‌دهد. Forward Test معاملات شبیه‌سازی‌شده همان جلسه را دارد. دکمه «محاسبه نقاط سیگنال» نشانگرهای نظری را نشان می‌دهد که به Open کندل بعد نگاشت شده‌اند؛ آن‌ها را با Fill یا معامله تکمیل‌شده اشتباه نگیرید.

## 6. اعتبارسنجی آماری هنوز باز است

این نسخه هنوز Walk-Forward، تقسیم کامل Out-of-Sample، Purged/Embargoed validation، parameter sweep، Monte Carlo/Bootstrap، Sharpe/Sortino سالانه‌سازی‌شده، مقایسه آماری چندمدلی و کنترل جامع Data Snooping/Overfitting را عرضه نمی‌کند. نتایج تاریخی یا چند ساعت Paper Test پیش‌بینی سودآوری آینده نیستند. هزینه/قرارداد/Time zone نیز باید با بروکر و Dataset واقعی تأیید شوند.
