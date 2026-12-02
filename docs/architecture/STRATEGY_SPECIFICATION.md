# Strategy Specification & Runtime Contract

**وضعیت سند:** Bounded StrategySpec and immutable versions exist; the complete strategy catalog is future work  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 9. Strategy, Signal & Regime Architecture

### 9.1 Declarative StrategySpec

Continue the existing versioned Pydantic `StrategySpec`; do not execute arbitrary user or AI-generated Python. Strategy definitions are immutable versions with canonical JSON hash and audit events.

Each strategy must declare:

- module/type and semantic version
- instrument scope and timeframes
- required data capabilities and data classifications
- warm-up/history requirements
- entry and exit rules
- invalidation logic
- stop/target method
- filters and session/timezone definition
- allowed regime(s)
- risk constraints
- parameters with type/range/default and validation
- backtest compatibility and known assumptions

### 9.2 Engine protocol

`StrategyEvaluator` is pure and deterministic for a fixed input window + spec + engine version. Add separate handlers for bars, ticks and depth only where required. Each strategy declares its input granularity; a bar-only strategy must not pretend it used footprint/depth confirmation.

### 9.3 MTF orchestration

Use completed H1 context → M15 setup → M1 trigger in a time-causal orchestrator. Each timeframe has a watermark/last completed timestamp. A faster timeframe cannot consume a future higher-timeframe bar. Conflicts are surfaced, not hidden in a single averaged score.

### 9.4 Signals

Signal lifecycle: `CANDIDATE → CONFIRMED → TRIGGERED → INVALIDATED | EXPIRED | CLOSED`.

Signal payload contains strategy/version, direction, timestamp, entry zone/price, stop, targets, RR, estimated risk, regime, data provenance, supporting/conflicting evidence, expiry, and invalidation condition. Probability must be labeled as calibrated probability only after out-of-sample calibration; otherwise show an uncalibrated score with explicit wording.

### 9.5 Ensemble

Ensemble logic must group correlated/overlapping evidence and avoid double-counting several indicators that derive from the same prices. Each sub-strategy result stays independently inspectable; meta-decision rules are deterministic and versioned.

---


## Current implementation specification

# StrategySpec و Quant Core — فاز ۹

**نسخه قرارداد:** `1.0.0`  
**نسخه موتور سیگنال:** کد فعلی API (نسخه‌پذیری دقیق در hash استراتژی و گزارش اجرا ثبت می‌شود)  
**سیاست اجرا:** فقط داده کندل بسته‌شده، شبیه‌سازی/تحلیل؛ هیچ سفارش واقعی ارسال نمی‌شود.

## اصول قرارداد

`StrategySpec` یک DSL محدود و declarative است. فیلدهای ناشناخته رد می‌شوند؛ اجرای `eval`، Python، SQL یا Pine Script دلخواه وجود ندارد. hash canonical محتوا، شناسه تکرارپذیر قوانین است و هر تغییر پارامتر باید یک Spec/hash جدید بسازد. اعتبارسنجی Schema به معنای اثبات سودآوری یا مناسب بودن استراتژی نیست.

در همه ماژول‌ها، سیگنال با اطلاعات کندل بسته‌شده `i` تعیین می‌شود و اجرای فرضی در Open کندل بعدی `i+1` شبیه‌سازی می‌شود؛ سیگنال آخرین کندل اگر کندل بعدی موجود نباشد، Marker اجرای آتی ندارد. ارزیابی با کندل باز رد می‌شود.

## ماژول‌های اجرایی در این نسخه

هر ماژول زیر در `services/api/app/domain/signals.py` به‌صورت deterministic پیاده‌سازی شده است. تعریف‌های ICT و Price Action معیارهای اجرایی مشخص این محصول‌اند و معادل همه برداشت‌های رایج یا تأیید رسمی یک سبک معاملاتی نیستند.

| نوع | تعریف فعلی / محدودیت مهم |
|---|---|
| `EMA_CROSSOVER` | تقاطع EMA سریع/کند؛ seed اولین EMA با SMA شروع می‌شود. |
| `PRICE_ACTION` | Engulfing و/یا Pin Bar بر اساس بدنه و سایه کندل بسته‌شده؛ الگوی منفرد تضمین برگشت نیست. |
| `TREND_PULLBACK` | ترتیب EMA سریع/کند و لمس EMA سریع با برگشت و بسته‌شدن هم‌جهت. |
| `VWAP_MEAN_REVERSION` | برگشت از باند VWAP به فاصله ATR مشخص؛ نیازمند real volume یا tick volume مثبت و معتبر است. برای CFD، tick volume حجم واقعی کل بازار نیست. |
| `ORB_BREAKOUT` | شکست سقف/کف Opening Range پس از پایان پنجره آغازین با IANA timezone. فقط سشن/مدت تعریف‌شده در Spec؛ ساعت‌های بازار Spot و Futures یکسان فرض نمی‌شوند. |
| `MOMENTUM` | بازده جهت‌دار در lookback بر حسب basis points و آستانه صریح. |
| `LIQUIDITY_SWEEP` | نفوذ در سقف/کف lookback قبلی و بسته‌شدن دوباره داخل آن؛ صرفاً رفتار قیمت است، نه اثبات نیت بازیگر بازار یا برگشت قطعی. |
| `ICT_FVG_MSS` | تشخیص محدود FVG سه‌ کندلی و تغییر ساختار (MSS) با قواعد کدنویسی‌شده. پوشش کامل همه مفاهیم ICT ادعا نمی‌شود. |
| `ICT_EQUAL_HIGHS_LOWS` | سطوح مشابه با تحمل بر حسب ATR و مشاهده نفوذ/بازگشت. |
| `ICT_ORDER_BLOCK` | ناحیه تعریف‌شده از آخرین کندل مخالف قبل از شکست ساختار lookback و سیگنال بازآزمایی/mitigation. یک تعریف الگوریتمی قراردادی است، نه تعریف یگانه بازار. |
| `ICT_PREMIUM_DISCOUNT` | یک‌چهارم بالایی/پایینی دامنه lookback و کندل تأییدی؛ pivot آینده یا swing تأییدشده با نگاه به آینده استفاده نمی‌شود. |
| `PREVIOUS_PERIOD_BREAKOUT` | شکست سقف/کف دوره قبلی در timezone تنظیم‌شده؛ `DAY` یا هفته تقویمی ISO (`WEEK`). نتایج وابسته به پوشش واقعی Dataset هستند. |
| `STRATEGY_MIX` | ترکیب حداقل دو مؤلفه leaf با `ALL`، `ANY` یا `N_OF_M`؛ تنها جهت مورد تأیید ترکیبی پذیرفته می‌شود. مؤلفه‌های مخالف با هم جمع نمی‌شوند. |

### فیلترهای هوشمند (قواعد قطعی و قابل ممیزی)

- `EMA_TREND`: جهت EMA سریع/کند.
- `RSI_RANGE`: محدود کردن ورود به بازه RSI تعریف‌شده.
- `VWAP_SIDE`: خرید بالای VWAP یا فروش پایین آن؛ نیازمند حجم مثبت.
- `SESSION`: پنجره ساعتی با IANA timezone.
- `KILL_ZONE`: پنجره‌های ثابت و مستند لندن، نیویورک یا بازه قراردادی overlap؛ محاسبه بر اساس timezone محلی و DST. این زمان‌ها تنظیمات معاملاتی این نسخه‌اند، نه تعریف جهانی و رسمی تمام kill zoneها.
- `ATR_MIN` / `ATR_MAX`: حداقل/حداکثر ATR در واحد قیمت نماد.

فیلترهای ثبت‌شده به‌صورت `AND` به خروجی سیگنال اعمال می‌شوند. ترکیب `ALL`/`ANY`/`N_OF_M` برای **مؤلفه‌های استراتژی** در Strategy Mix است. «هوشمند» بودن به معنی مدل ML یا قضاوت AI نیست؛ این قوانین deterministic هستند.

## اندیکاتورهای چارت

`GET /api/v1/market/indicators` اندیکاتورها را سمت سرور از داده‌های بسته‌شده دیتاست انتخاب‌شده محاسبه می‌کند. در نسخه فعلی:

- EMA و SMA با دوره تنظیم‌شده، مانند `EMA_9`, `EMA_21`, `SMA_20`, `SMA_50`؛
- RSI و ATR با دوره مشخص؛
- Session VWAP؛
- MACD و MACD Signal؛
- Bollinger Bands با پارامتر ثابت 20 دوره و 2 انحراف معیار (`BB_UPPER_20_2`, `BB_MIDDLE_20_2`, `BB_LOWER_20_2`).

چارت می‌تواند line series را به‌صورت overlay یا paneهای جداگانه برای RSI/MACD/ATR نشان دهد. API تعداد کلیدهای درخواست‌شده را محدود می‌کند و مقادیر ناموجود را `null` نگه می‌دارد. VWAP بدون volume مثبت محاسبه معتبر ندارد. برای پرهیز از ابهام، این‌ها **پیاده‌سازی داخلی فرمول‌های اندیکاتور** هستند؛ اجرای اسکریپت‌های دلخواه TradingView/Pine یا import خودکار اندیکاتورهای Community در Lightweight Charts پشتیبانی نمی‌شود. کتابخانه چارت خودش منبع قیمت نیست.

## Markerهای سیگنال و معامله

- `POST /api/v1/market/signals` سیگنال‌های نظری StrategySpec را از کندل بسته‌شده محاسبه می‌کند و Open کندل بعدی را به‌عنوان قیمت اجرای فرضی گزارش می‌دهد؛ این Markerها Trade Ledger نیستند.
- اجرای تاریخی `POST /api/v1/backtests` معامله‌ها را در ledger ذخیره می‌کند؛ چارت برای این حالت از Entry/Exit واقعی داخل **شبیه‌سازی بک‌تست** استفاده می‌کند.
- Forward Test نیز دفتر معاملات مستقلی در سطح جلسه دارد. هیچ‌کدام از این Markerها به معنی سفارش بروکر یا Fill واقعی نیستند.

## ماژول‌های غیرفعال/خارج از Runtime

این قابلیت‌ها در validation به‌عنوان پشتیبانی‌نشده گزارش می‌شوند و سیگنال یا سطح ساختگی تولید نمی‌کنند:

- `VOLUME_PROFILE`, `MARKET_PROFILE`؛
- `DELTA_FOOTPRINT`, `MARKET_DEPTH_HEATMAP`، Absorption/Depth؛
- `OPTIONS_GEX` و Greeks/Options Flow؛
- `PINE_SCRIPT_RUNTIME` و اجرای کد/اندیکاتور دلخواه TradingView.

فعال‌سازی چنین قابلیت‌هایی نیازمند داده معتبر و دارای مجوز، تعریف الگوریتمی دقیق، Interface مستقل و تست‌های known-answer است.

## اعتبارسنجی و امنیت

- `POST /api/v1/strategies/validate` نسخه Schema، hash، قابلیت‌های پیاده‌سازی‌شده و محدودیت‌ها را برمی‌گرداند.
- `POST /api/v1/market/signals` و ایجاد/توقف Forward Test در سمت API با RBAC و Audit محافظت می‌شوند.
- AI (در صورت اضافه شدن در فاز آینده) صرفاً باید Spec محدود بسازد یا تحلیل کند؛ خروجی آن مستقیم اجرا نمی‌شود.
- پارامتر نامعتبر یا وابستگی داده ناموجود باید به خطای صریح ختم شود؛ سیگنال معتبر از داده ناقص جعل نمی‌شود.

## گام‌های باز

ماژول‌های core حاضر به معنی تکمیل همه نقشه‌راه نیست: Multi-timeframe H1/M15/M1، regime detection کامل، سنجش کیفیت/تعارض سیگنال، Risk Gate جامع، OOS/Walk-Forward، جست‌وجوی پارامتر، سشن‌های اقتصادی/خبر و Strategy Lab مبتنی بر AI در گام‌های بعدی باقی می‌مانند.
