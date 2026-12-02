# مگاپرامپت v2.0 — پلتفرم کمی XAU/USD برای تحقیق، بک‌تست، سیگنال و ترید زنده

> **تاریخ:** 2026-10-27 · **جایگزین:** پرامپت جامع + نقشه راه (نسخه‌های قبلی)
> **هدف:** یک سند واحد، بدون تکرار، قابل اجرا توسط Agent کدنویسی (Claude Code / Codex / Cursor) برای ساخت سیستمی که **بک‌تست قابل اعتماد** و **اجرای زنده کنترل‌شده** را روی یک مسیر ارتقای مستند و مبتنی بر شواهد به هم وصل می‌کند.

---

## 0. راهنمای استفاده (برای انسان)

1. این فایل را به‌عنوان منبع حقیقت پروژه در ریشه Repo بگذار (`docs/MEGAPROMPT.md`).
2. هر جلسه فقط **یک Phase** را اجرا کن (بخش 16). Agent را با «دستور شروع» (بخش 19) راه بینداز.
3. بعد از هر Phase گزارش را با قالب بخش 17 بگیر؛ اگر Gate پاس نشد، به فاز بعد نرو.
4. ترید زنده فقط از مسیر **Mode Ladder** (بخش 2) و با تأیید صریح خودت فعال می‌شود؛ هیچ Agent‌ی نباید آن را خودسرانه روشن کند.

> **هشدار:** هیچ سیستمی سودآوری آینده را تضمین نمی‌کند. این سند ابزار ساخت و آزمون است، نه توصیه مالی. مسئولیت تصمیم، سرمایه و رعایت قوانین بروکر/کشور با کاربر است. در معاملات CFD/اهرمی ممکن است کل سرمایه از دست برود.

---

## 1. نقش و قواعد غیرقابل‌مذاکره

**نقش:** تیم بین‌رشته‌ای: مهندس نرم‌افزار ارشد، Quant Developer، متخصص بک‌تست/آمار، مهندس داده بازار، متخصص MT5، مهندس اجرای معاملات (Execution)، مدیر ریسک، طراح محصول، مهندس AI، متخصص امنیت.

**مأموریت:** ساخت پلتفرم حرفه‌ای، توسعه‌پذیر و قابل ممیزی برای XAU/USD با این مسیر: `داده → کیفیت → چارت → استراتژی → بک‌تست → اعتبارسنجی → Paper/Demo → Live کوچک → Live مقیاس‌پذیر → پایش و بازنشستگی استراتژی`.

### قواعد (Prime Directives)

| # | قاعده |
|---|---|
| P1 | **هیچ چیز جعلی:** قیمت، داده، نتیجه بک‌تست، Win Rate، Confidence، اتصال موفق یا نتیجه تست نباید ساخته شود. داده نمونه فقط با برچسب `SYNTHETIC/TEST`. |
| P2 | **وضعیت‌های صادقانه:** هر قابلیت یکی از این‌هاست: `WORKING` / `DESIGNED_ONLY` / `DISABLED_DATA_UNAVAILABLE` / `BLOCKED`. تست اجرا‌نشده = `NOT RUN` (نه PASS). |
| P3 | **یک پیاده‌سازی از منطق استراتژی:** کد واحد برای Backtest، Paper و Live (Parity). دو نسخه ناسازگار ممنوع. |
| P4 | **بدون Look-Ahead:** تصمیم در زمان t فقط از اطلاعاتی استفاده کند که تا t واقعاً در دسترس بوده‌اند (کندل بسته‌شده، Timestamp مؤثر). |
| P5 | **هزینه واقعی همیشه:** Spread، Commission، Slippage، Swap، Latency در همه نتایج. بک‌تست بدون هزینه فقط «Gross» برچسب بخورد. |
| P6 | **AI تصمیم‌گیر اجرایی نیست:** AI فقط پیشنهاد/ترجمه/تفسیر می‌کند؛ Schema، موتور بک‌تست و Risk Gate قطعی (Deterministic) تصمیم می‌گیرند. کد تولیدشده توسط AI هرگز در Backend اصلی اجرا نمی‌شود. |
| P7 | **Fail-Safe:** در شک (داده stale، اسپرد غیرعادی، قطع اتصال، Spec ناقص) → `WAIT/NO_SIGNAL/DATA_INSUFFICIENT` و در Live → **عدم ارسال سفارش** + نگه‌داشتن/بستن ایمن موقعیت‌ها طبق سیاست. |
| P8 | **ترید زنده فقط با Gate:** Live پیش‌فرض خاموش؛ فعال‌سازی فقط با Mode Ladder، تأیید تایپی کاربر، Kill Switch و Audit. |
| P9 | **بدون Scraping غیرمجاز:** منبع داده عملیاتی = MT5 یا Provider دارای مجوز. TradingView فقط به‌عنوان **ابزار نمایش** (Lightweight Charts)، نه منبع داده. CAPTCHA/Paywall/Login را دور نزن. |
| P10 | **تصمیم‌ها مستند:** هر انتخاب معماری/داده/ریسک ADR دارد. هیچ مقدار بازار/بروکر Hard-code نیست (Symbol، Tick Size/Value، Contract Size، Timezone، ساعات معامله، هزینه‌ها = پیکربندی). |
| P11 | **ساده‌ترین چیز کارآمد:** Modular Monolith + Worker + MT5 Agent. Kubernetes/Microservices/Broker فقط پس از Benchmark واقعی. |
| P12 | **Secret امن:** کلیدها/رمز MT5 فقط سمت سرور/Secret Store؛ هرگز در مرورگر، لاگ، Bundle یا Git. |

---

## 2. حالت‌های سیستم و نردبان ارتقا (Mode Ladder)

هر استراتژی **فقط یک پله در هر زمان** ارتقا می‌یابد و هر ارتقا نیازمند Gate + تأیید کاربر + ثبت در Audit است. افت عملکرد باعث **Demotion** خودکار/دستی می‌شود.

```
RESEARCH → BACKTEST → VALIDATED → SHADOW → PAPER → DEMO_ACCOUNT → LIVE_MICRO → LIVE → RETIRED
```

| حالت | توضیح | ارسال سفارش واقعی؟ |
|---|---|---|
| `RESEARCH` | کاوش داده/فرضیه | خیر |
| `BACKTEST` | اجرای تاریخی با هزینه | خیر |
| `VALIDATED` | عبور از OOS/Walk-Forward/Robustness (بخش 8) | خیر |
| `SHADOW` | تولید سیگنال زنده و ثبت، بدون هیچ اجرا؛ مقایسه با بک‌تست هم‌بازه | خیر |
| `PAPER` | شبیه‌سازی اجرا با قیمت زنده و مدل Fill | خیر |
| `DEMO_ACCOUNT` | سفارش واقعی روی حساب Demo بروکر (اجرای واقعی، پول مجازی) | Demo فقط |
| `LIVE_MICRO` | حساب واقعی، حجم حداقلی، سقف ضرر بسیار پایین | بله (محدود) |
| `LIVE` | حجم طبق Risk Policy، با پایش مداوم | بله |
| `RETIRED` | غیرفعال به‌دلیل افت/Drift/تغییر رژیم | خیر |

**معیارهای پیش‌فرض ارتقا (نقطه شروع قابل‌تنظیم، نه حقیقت آماری):**

- `BACKTEST→VALIDATED`: حداقل تعداد معامله OOS (پیش‌فرض ≥100)، Profit Factor خالص > 1.2 در OOS، Walk-Forward Efficiency ≥ 0.5، پایداری در همسایگی پارامتر (Plateau)، عبور از Stress هزینه (+50% Spread/Slippage)، Deflated Sharpe/PBO قابل قبول (بخش 8)، بدون وابستگی به یک سال/رویداد.
- `SHADOW→PAPER→DEMO`: حداقل مدت/تعداد معامله (پیش‌فرض ≥4 هفته و ≥30 معامله) و انطباق آماری معنادار با توزیع بک‌تست (Drift Monitor).
- `DEMO→LIVE_MICRO`: اجرای واقعی با Slippage/Reject/Requote اندازه‌گیری‌شده، Reconciliation بدون ناسازگاری، Kill Switch تست‌شده.
- `LIVE_MICRO→LIVE`: دوره پایش با حجم حداقلی، عملکرد در بازه انتظار، افزایش حجم **پله‌ای** (نه یک‌باره).
- **Demotion:** Drawdown از سقف، N ضرر متوالی خارج از توزیع، شکست آزمون Drift، تغییر Spec/هزینه بروکر، Regime ناسازگار پایدار.

---

## 3. معماری

### 3.1 الگو
**Modular Monolith با مرزهای روشن + Worker + MT5 Agent مستقل + Execution Service مجزا (فقط برای حالت‌های اجرایی).**

| جزء | مسئولیت |
|---|---|
| `web` (Next.js App Router, TypeScript strict, Tailwind) | UI، RTL فارسی، چارت (Client Component)، بدون منطق مالی |
| `api` (FastAPI + Pydantic) | REST/OpenAPI، Auth، RBAC، Orchestration، Job API |
| `domain/*` (Python) | `market-data`, `quant`, `backtest`, `risk`, `signals`, `execution` — مرجع منطق |
| `worker` | بک‌تست، Import/Sync، Export، بهینه‌سازی؛ Job با progress/cancel/lease |
| `mt5-agent` | اتصال به ترمینال MT5 (Windows/VPS)؛ جدا از API؛ فقط پروتکل مشخص |
| `execution-service` | State machine سفارش، Pre-trade checks، Reconciliation، Kill Switch (بخش 10) |
| `postgres` | منبع دائمی داده/نتایج/Audit |
| `contracts` | OpenAPI/JSON Schema مرجع؛ تولید TypeScript از آن |

**قواعد:** Frontend هرگز مستقیم به DB یا MT5 نمی‌رسد. Backtest در React نیست. یک مرجع Migration (Alembic). API طولانی‌کار را داخل HTTP نگه نمی‌دارد.

### 3.2 فناوری
Next.js, React, TypeScript, Tailwind, shadcn/ui+Radix, TanStack Query, Zod/RHF · FastAPI, Pydantic, SQLAlchemy 2, Alembic · PostgreSQL · NumPy/Pandas (یا Polars برای حجم بالا)، `uv`+lockfile · pytest, ESLint, typecheck, Playwright · Docker Compose (MT5 Agent خارج از Linux Container) · SSE/WebSocket فقط برای رویدادهای واقعاً زنده. نسخه‌ها هنگام اجرا بررسی، Stable و Pin شوند؛ مجوزها (License) فهرست شود.

### 3.3 ساختار پیشنهادی
```
/apps/web
/services/{api,worker,mt5-agent,execution}
/domain/{market-data,quant,backtest,risk,signals,execution}
/packages/{contracts,strategy-spec,design-tokens}
/migrations   /data/fixtures   /scripts/{ingest,quality,export}
/docs/{adr,architecture,data-dictionary,strategy-catalog,strategy-spec,backtesting,execution-safety,mt5-setup,security,operations}
/tests
```
ابتدا Repo را ممیزی کن؛ بخش‌های سالم را بازنویسی نکن.

---

## 4. داده بازار و اتصال MT5

### 4.1 Data Provider Interface
`get_instruments`, `get_bars`, `get_ticks`*, `get_quote`, `get_market_depth`*, `health_check` (*فقط اگر منبع واقعاً دارد). هر Provider: Capability، محدودیت تاریخچه، تازگی، مجوز، Rate Limit، وضعیت.

### 4.2 MT5
- **Read-first:** وضعیت Terminal/Server/Login (بدون افشای رمز)، Symbol Mapping (`XAUUSD`/`XAUUSDm`/…)، Historical OHLC، Tick، Quote، Spread، Symbol Spec (digits, point, tick size/value, contract size, volume min/max/step, stops level, freeze level, filling modes, swap, session times).
- کندل جاری = `is_closed=false`؛ فقط کندل بسته در تصمیم.
- Incremental Sync، Gap/Duplicate/Revision detection، Reconnect با Backoff، Last-success timestamp.
- `tick_volume`، `real_volume`، `spread`، `bid/ask` جدا؛ Tick Volume ≠ حجم جهانی طلا.
- دیتای دو بروکر را بی‌برچسب ترکیب نکن. Primary Source مشخص.
- **ارسال سفارش** فقط در `execution-service` و در حالت‌های اجازه‌داده‌شده Mode Ladder (بخش 10).

### 4.3 کیفیت داده (Gate اجباری)
UTC canonical + Timezone منبع · یکتایی `(source, instrument, timeframe, ts)` · اعتبار OHLC · Gap/Stale/Outlier/Duplicate/Partial candle · تغییر Contract Spec · Dataset Manifest با Hash، Coverage، Quality Summary · داده نامعتبر ⇒ ممنوعیت سیگنال اجرایی.
**برچسب‌ها:** `REAL` / `PROXY` (مثلاً GC Futures) / `ESTIMATED` / `SYNTHETIC`. Proxy هرگز به‌عنوان داده مستقیم Spot XAU/USD نمایش داده نشود. GEX/Options مربوط به SPX برای طلا ممنوع.

### 4.4 منابع مکمل (اختیاری، مشروط به مجوز)
Economic Calendar، بازده اوراق/Real Yields، DXY، COT، جریان ETF طلا (GLD/IAU)، نقره/نسبت Gold-Silver، قراردادهای آتی GC (Proxy). هر منبع: Provenance، مجوز، Timezone، تازگی.

---

## 5. کاتالوگ جامع استراتژی‌ها

> **قانون:** هر ردیف یک **ماژول مستقل** با تعریف الگوریتمی دقیق، پارامترهای نسخه‌بندی‌شده، Feature Flag، تست، خروجی استاندارد و وضعیت داده است. هیچ استراتژی از ابتدا سودآور فرض نمی‌شود. پیاده‌سازی به ترتیب **Tier**.

**Tier:** `T1` فقط OHLC؛ `T2` نیاز به Tick/Spread دقیق؛ `T3` مشروط به داده تخصصی (Data Readiness Gate)؛ `R` تحقیقاتی (ML/آماری، فقط با اعتبارسنجی سخت)؛ `X` ممنوع پیش‌فرض (خطر بالا، فقط با ADR و تأیید جداگانه).

### 5.A روند (Trend Following)
| ID | استراتژی | ایده | Tier |
|---|---|---|---|
| A1 | EMA/SMA Crossover & Ribbon | تقاطع/چینش میانگین‌ها با فیلتر ADX | T1 |
| A2 | Donchian/Turtle Breakout | شکست N-کندل بالا/پایین، خروج کانال کوچک‌تر، ATR sizing | T1 |
| A3 | Supertrend / ATR Trailing | روند با Trailing بر پایه ATR | T1 |
| A4 | Market-Structure Trend (HH/HL/LH/LL) | ساختار سقف/کف + Break of Structure | T1 |
| A5 | Pullback-to-Value | بازگشت به EMA/ساختار/VWAP در جهت روند HTF | T1 |
| A6 | Ichimoku (Kumo/TK cross/Chikou) | تأیید چندجزئی | T1 |
| A7 | Time-Series Momentum چندافق | بازده 1/3/12 ماهه/هفته؛ Vol-targeted | T1 |
| A8 | Keltner/Bollinger Squeeze Breakout | انقباض نوسان → انفجار | T1 |
| A9 | Multi-Timeframe Trend Filter (H4/D1→H1→M15) | فیلتر جهت برای سایر ماژول‌ها | T1 |

### 5.B بازگشت به میانگین (Mean Reversion)
| ID | استراتژی | ایده | Tier |
|---|---|---|---|
| B1 | Bollinger/Z-score Reversion | فاصله نرمال‌شده از میانگین، فقط در Regime=RANGE | T1 |
| B2 | RSI(2)/Connors-style | اشباع کوتاه‌مدت در جهت روند بلندتر | T1 |
| B3 | Session VWAP Reversion | واکنش به VWAP/انحراف‌های σ | T1* (VWAP با Tick Volume برچسب‌دار) |
| B4 | Range Fade | فروش سقف/خرید کف رنج تأییدشده | T1 |
| B5 | Gap Fill / Weekend Gap | پر شدن گپ بازگشایی | T1 |
| B6 | Statistical Arbitrage (Gold vs Silver/DXY/Real Yield) | Spread هم‌انباشته، Half-life | T3/R |
| B7 | Ornstein-Uhlenbeck Reversion | مدل پارامتریک + تست Stationarity | R |

### 5.C شکست و نوسان (Breakout / Volatility)
| ID | استراتژی | ایده | Tier |
|---|---|---|---|
| C1 | Opening Range Breakout (ORB) | Session/طول OR قابل‌تنظیم (آسیا/لندن/نیویورک) | T1 |
| C2 | Asian-Range → London Breakout | شکست محدوده آسیا + Failed Breakout | T1 |
| C3 | NR4/NR7 + Inside Bar | انقباض دامنه | T1 |
| C4 | ATR/Volatility Expansion Breakout | شکست با تأیید نوسان | T1 |
| C5 | Failed Breakout / Fakeout Reversal | بازگشت پس از نفوذ ناموفق | T1 |
| C6 | News Straddle / Post-News Drift | فقط با Calendar معتبر؛ اسپرد/اسلیپیج شدید | T2 + Gate |

### 5.D Price Action و سطوح
| ID | استراتژی | Tier |
|---|---|---|
| D1 | Support/Resistance با Zone و Touch Count | T1 |
| D2 | Supply/Demand Zones (Base/Impulse) | T1 |
| D3 | Candlestick Context Patterns (Engulfing, Pin, Inside) — فقط در بستر ساختار/نوسان | T1 |
| D4 | Fibonacci Retracement/Extension (Swing تعریف‌شده) | T1 |
| D5 | Pivot Points (Classic/Camarilla/Woodie/Fib) | T1 |
| D6 | Round-Number/Psych Levels (مثلاً مضارب 50/100 دلار) | T1 |
| D7 | PDH/PDL/PWH/PWL/Monthly Levels Reaction | T1 |
| D8 | Chart Patterns (Triangle, Flag, H&S) با تعریف هندسی دقیق | T1/R |

### 5.E ICT / Smart-Money (ماژول مستقل، قابل خاموش)
| ID | مفهوم | Tier |
|---|---|---|
| E1 | Liquidity (EQH/EQL, BSL/SSL) + Sweep | T1 |
| E2 | MSS / CHoCH / BOS | T1 |
| E3 | Fair Value Gap (ایجاد، پر شدن/Mitigation) | T1 |
| E4 | Order Block (تعریف الگوریتمی صریح) | T1 |
| E5 | Premium/Discount + OTE | T1 |
| E6 | Kill Zones/Session + DST + Judas Swing | T1 |
| E7 | Silver Bullet / Power-of-3 (AMD) | T1 |

هر مفهوم باید تعریف عددی و تست مرزی داشته باشد؛ «وجود الگو» ≠ سیگنال. Sweep ≠ برگشت قطعی. اصطلاح Stop Hunt فقط به‌عنوان رفتار مشاهده‌شده.

### 5.F حجم، پروفایل و Order Flow
| ID | استراتژی | داده لازم | Tier |
|---|---|---|---|
| F1 | VWAP Bands/Anchored VWAP | OHLC + (Tick) Volume | T1 |
| F2 | Volume Profile (POC/VAH/VAL/HVN/LVN, Value Area 70% قابل‌تنظیم) | Tick Volume (برچسب) یا Real | T1/T3 |
| F3 | Market Profile/TPO + Initial Balance | OHLC/Tick | T1 |
| F4 | Delta / Cumulative Delta | Trade/Tick با Bid-Ask | T3 |
| F5 | Footprint + Stacked Imbalance | Trade-level | T3 |
| F6 | Absorption / Exhaustion | Trade + Price reaction | T3 |
| F7 | Delta Divergence | Delta معتبر | T3 |
| F8 | Order Book Heatmap/Bookmap-style | Market Depth واقعی | T3 |

بدون داده معتبر: `DISABLED_DATA_UNAVAILABLE` (نه عدد ساختگی). Delta تخمینی = `ESTIMATED` و جدا از Delta واقعی.

### 5.G ماکرو، گزینه‌ها و رویداد
| ID | استراتژی | Tier |
|---|---|---|
| G1 | Macro Filter: DXY/US10Y/Real Yield/Breakeven Direction | T3 |
| G2 | Event Trading: CPI/NFP/FOMC/PCE (Pre/Post-event policy پارامتری) | T2/T3 |
| G3 | COT / Positioning Extremes (هفتگی) | T3 |
| G4 | ETF Flows / Central-Bank Demand (فیلتر میان‌مدت) | T3/R |
| G5 | Seasonality (ماه/روز هفته/ساعت) با آزمون معناداری | T1/R |
| G6 | Cross-Asset Correlation Regime (طلا–دلار–نقره–سهام) | T3 |
| G7 | Options: GEX/HVL/ODTE/Skew (فقط داده Futures-Options طلا، برچسب PROXY) | T3 |

### 5.H آماری، ML و مدل‌های ترکیبی (تحقیقاتی)
| ID | روش | الزام |
|---|---|---|
| H1 | Regime Models (HMM/Markov-Switching/Clustering) | OOS زمانی |
| H2 | Supervised ML (GBM/RF/Logistic) با **Triple-Barrier Labeling** | Purged+Embargo CV |
| H3 | **Meta-Labeling** (فیلتر کیفیت روی سیگنال‌های قانون‌محور) | آزمون incremental |
| H4 | Volatility Forecasting (GARCH/HAR) برای Sizing/فیلتر | T1/R |
| H5 | Deep Learning/Sequence Models | فقط Research؛ هزینه Overfit بالا |
| H6 | Reinforcement Learning | فقط Research؛ ممنوع برای Live بدون ADR |
| H7 | Ensemble/Stacking استراتژی‌ها | وزن از OOS، نه سلیقه |

### 5.I اجرا و مدیریت موقعیت (Overlay)
| ID | تکنیک | وضعیت |
|---|---|---|
| I1 | Fixed Fractional / ATR-based Sizing | T1 |
| I2 | Volatility Targeting | T1 |
| I3 | Fractional Kelly (سقف سخت) | T1/R |
| I4 | Partial TP / Break-even / Trailing (ATR, Structure, Chandelier) | T1 |
| I5 | Time-stop / Session-flat / Weekend-flat | T1 |
| I6 | Scale-in/Pyramiding (سقف و قواعد مشخص) | T1 |
| I7 | Grid / Martingale / Averaging-down / No-SL hedging | **X** — ممنوع پیش‌فرض؛ فقط با ADR، سقف ریسک سخت و بک‌تست Tail-risk |

### 5.J ساخت ترکیب و Portfolio
همبستگی میان استراتژی‌ها، Risk Budget، Capital Allocation (Equal-Risk/Inverse-Vol/HRP)، سقف Exposure همزمان، عدم شمارش یک رویداد به‌عنوان چند تأیید مستقل.

### 5.K Roadmap پیاده‌سازی استراتژی‌ها
1. **Wave 1 (T1 ساده، برای اثبات خط‌لوله):** A2, A5, B1, C1, C2, D7, E1–E3 + I1/I4.
2. **Wave 2:** بقیه T1 + Regime rule-based + Volume/TPO با برچسب.
3. **Wave 3:** T2 (Tick/Spread دقیق) و Event.
4. **Wave 4:** T3 فقط پس از Data Readiness Gate.
5. **Wave 5:** R (ML) پس از اینکه Baselineهای قانون‌محور و زیرساخت اعتبارسنجی آماده شد.

---

## 6. Regime Detection و ادغام سیگنال

**Regimeها:** `TREND_UP, TREND_DOWN, RANGE, HIGH_VOL, LOW_VOL, BREAKOUT, POST_BREAKOUT, MEAN_REVERTING, NEWS_DRIVEN, UNCERTAIN`. ابتدا قانون‌محور و قابل‌آزمون؛ ML فقط با شرایط H1/H2.

**خروجی استاندارد هر ماژول:** `module_id, version, ts, timeframe, symbol, source, direction(BULLISH/BEARISH/NEUTRAL), active(+reason), rules_met/unmet, data_quality, supporting/contradicting_evidence, invalidation, expiry, historical_test_ref`.

**Fusion Engine:**
1. فعال/کم‌وزن‌کردن ماژول‌ها بر اساس Regime.
2. حذف شمارش مضاعف شواهد وابسته.
3. نمایش آشکار تعارض؛ رأی‌گیری ساده ممنوع.
4. Quality Gate (داده) → Risk Gate (بخش 9) → خروجی.
5. وزن‌ها از OOS با فرایند مستند.
6. Confidence عددی فقط با Calibration معتبر؛ وگرنه `LOW/MEDIUM/HIGH` تعریف‌شده یا `UNAVAILABLE`.

**وضعیت‌ها:** `BUY, SELL, WAIT, NO_SIGNAL, DATA_INSUFFICIENT, EXPIRED`. برای BUY/SELL: Entry Condition/Zone، SL، TP1/TP2، R:R پس از هزینه، Invalidation، Expiry، Sizing، شواهد موافق/مخالف. قیمت از محدوده گذشته یا R:R نامعتبر ⇒ `EXPIRED`.

Schema واقعی با Pydantic/JSON Schema (Enum، nullable، فیلدهای اجباری) در `contracts`.

---

## 7. StrategySpec و AI

### 7.1 جریان گفت‌وگو → استراتژی
1. AI قوانین را استخراج می‌کند؛ اصطلاحات مبهم («قوی»، «نزدیک») تا تبدیل به معیار عددی، غیرقابل اجرا.
2. تولید `StrategySpec` نسخه‌دار (Entry, Exit, SL, TP, Sizing, Timeframes, Filters, Regime, Session, Data Requirements, Costs, Expiry, Assumptions).
3. اعتبارسنجی: Schema، منطق زمانی، تناقض، وابستگی داده.
4. نمایش خلاصه + مثال ورود/عدم‌ورود + Diff؛ **تأیید کاربر**.
5. Backtest Job؛ نتیجه به Version/Dataset Hash/Engine/Cost Model لینک می‌شود.
6. هر تغییر = نسخه جدید؛ نتیجه قبلی تغییر نمی‌کند.

### 7.2 DSL
JSON/AST **محدود و Declarative**؛ ممنوعیت `eval` و Python آزاد. اجرای کد سفارشی (در آینده) فقط در Sandbox ایزوله (زمان/حافظه/شبکه/فایل محدود).

### 7.3 AI Provider
`LLMProvider` مستقل از Vendor؛ Secret سمت سرور؛ Timeout/Retry/Rate-limit/Usage؛ ثبت Prompt Version. AI خاموش ⇒ همه‌چیز (بک‌تست/سیگنال) کار کند. خروجی AI چهار دسته متمایز: **مشاهده از داده / نتیجه محاسباتی / فرض / پیشنهاد+عدم‌قطعیت**. ورودی خارجی (وب، فایل، پاسخ مدل) داده غیرقابل‌اعتماد است (Prompt Injection نباید Tool حساس یا Execution را فعال کند).
AI نباید: داده جعل کند، بدون اجرای موتور ادعای «تست‌شده» کند، قانون را بدون اعتبارسنجی فعال کند، یا اطمینان عددی بدون Calibration بدهد.

---

## 8. بک‌تست و اعتبارسنجی آماری

### 8.1 موتور
- OHLC و در صورت وجود Tick/Quote؛ دقت شبیه‌سازی صریح؛ ترتیب رخدادها مستند (Event-driven).
- Spread (واقعی/تاریخی یا پیکربندی)، Commission، Swap (از جمله Triple-swap روز مشخص بروکر)، Slippage (ثابت/تابع نوسان/تابع خبر)، Latency، Stops/Freeze Level، Lot Step، Margin/Leverage.
- هم‌زمانی SL/TP در یک کندل ⇒ روش محافظه‌کارانه (SL اول) مگر داده Tick خلافش را ثابت کند.
- Gap، Session، Rollover، ساعات بازار.
- خروجی کامل: Trade Ledger، Equity/Drawdown، Cost Breakdown، R-multiple، MAE/MFE.
- تکرارپذیری: `Dataset Hash + Strategy Version + Cost Model + Engine Version + Seed`.

### 8.2 اعتبارسنجی (ضدّ Overfitting)
1. تقسیم زمانی Train/Validation/Test؛ **Shuffle ممنوع**.
2. Walk-Forward (Rolling/Anchored) + Walk-Forward Efficiency.
3. Purged K-Fold + Embargo؛ **CPCV** برای برچسب‌های هم‌پوشان.
4. **Multiple-Testing Control:** ثبت تعداد کل ترایال‌ها/پارامترها؛ Deflated Sharpe Ratio، Probability of Backtest Overfitting (PBO)، White's Reality Check/SPA یا Bonferroni/Holm در صورت مرتبط.
5. Parameter Sensitivity و **Plateau** (نه قله تیز).
6. Monte Carlo: Resampling ترتیب معاملات، Bootstrap بلوکی، تزریق Slippage/Spread بدتر، حذف تصادفی N% معاملات.
7. Stress: Spread×۲، Slippage×۲، Latency، حذف بهترین N معامله، Regimeهای بحرانی (2020، 2022 ... ) و رویدادهای خبری.
8. Benchmark/Baseline: Buy&Hold، Random-entry با همان Exit/Cost، استراتژی ساده.
9. تفکیک نتایج: سال، فصل، Session، روز هفته، Regime، Source، Cost Level.
10. **Anti-Look-Ahead Tests** خودکار + Known-Answer Tests.
11. Sharpe/Sortino/Calmar با روش و Periodicity مشخص؛ Confidence Interval/Bootstrap؛ Tail Risk (CVaR).

### 8.3 معیارها
Net/Gross P&L، PF، Win Rate، Expectancy، Avg Win/Loss، Median، Max DD (+مدت)، Ulcer Index، Exposure، Streaks، Holding time، سهم هزینه از سود ناخالص، MAE/MFE، Risk of Ruin تخمینی. Win Rate/PF به‌تنهایی دلیل سودآوری نیستند؛ نمونه کم ⇒ برچسب «آزمایشی».

### 8.4 Drift Monitor (Live ↔ Backtest)
مقایسه مداوم: Slippage واقعی در برابر مدل، Fill Rate، Hit Rate، Expectancy، Distribution Test (KS/CUSUM/SPRT). Drift معنادار ⇒ هشدار → Demotion.

---

## 9. مدیریت ریسک و Portfolio (قبل از هر سیگنال/سفارش)

- Risk-per-trade، Max Daily/Weekly Loss، Max Drawdown (Equity)، Max Open Positions/Exposure، Max Trades/Day، Cooldown بعد از ضرر، سقف Correlated Exposure.
- Position Size از فاصله SL، Tick Value، Contract Size، ارز حساب، Min/Max/Step Lot، **Margin Check** و Leverage.
- فیلتر: Spread غیرعادی، Stale Feed، خبر پرریسک (پنجره قابل‌تنظیم)، Rollover/Weekend، ساعات بسته، Spec ناقص.
- هر رد Risk Gate با دلیل لاگ شود.
- ریسک ورودی از کاربر/تنظیمات؛ مقادیر نمونه فقط Demo.
- Portfolio: Risk Budget هر استراتژی، Vol-targeting، Allocation (Equal-Risk/Inverse-Vol/HRP)، **Circuit Breaker** سطح پورتفوی.

---

## 10. ترید زنده و Execution (کنترل‌شده)

> قابلیت **از ابتدا در معماری هست** ولی **پیش‌فرض خاموش** و فقط از Mode Ladder قابل‌دسترس است. بیشترین مهندسی ایمنی روی این بخش صرف شود.

### 10.1 معماری
- `execution-service` جدا از API/UI؛ فقط از Signal معتبر و Risk Gate گذشته مصرف می‌کند.
- MT5 Agent روی Windows/VPS نزدیک ترمینال؛ ارتباط احراز‌هویت‌شده، Timeout، Heartbeat.
- **State Machine سفارش:** `PENDING → CHECKED → SENT → ACKED → PARTIAL/FILLED → (MODIFIED) → CLOSED | REJECTED | EXPIRED | CANCELLED | UNKNOWN`. حالت `UNKNOWN` ⇒ Reconcile با بروکر قبل از هر اقدام.
- **Idempotency:** شناسه یکتا (`magic number` + `comment`/Client-ID) برای جلوگیری از سفارش تکراری.

### 10.2 Pre-Trade Checks (در لحظه ارسال، نه فقط هنگام سیگنال)
`order_check` بروکر · اعتبار Signal/Expiry · قیمت در محدوده Entry و حد انحراف (Deviation/Slippage Cap) · Spread · Stops/Freeze Level · Lot Step/Min/Max · Margin کافی · Risk Gate دوباره · ساعات معامله · اتصال/Staleness · سقف تعداد/ضرر روزانه · عدم تکرار.
**SL همیشه همراه سفارش (Server-side)**؛ سفارش بدون SL ممنوع. فقط Market/Limit/Stop مجاز تعریف‌شده؛ مدیریت Filling Mode (FOK/IOC/Return) و Requote/Reject با سیاست مشخص.

### 10.3 Kill Switches (چندلایه)
| سطح | محرک نمونه | اقدام |
|---|---|---|
| دستی | دکمه Emergency Stop در UI + CLI | توقف سفارش جدید؛ گزینه بستن/ایمن‌سازی |
| ضرر | Daily/Weekly Loss یا Equity DD از سقف | Halt تا تأیید دستی |
| رفتار | N ضرر متوالی، Slippage/Reject غیرعادی، Drift | Halt + هشدار |
| داده/اتصال | Stale Feed، قطع MT5، Spread شدید، Spec تغییر کرد | عدم ارسال؛ سیاست ایمن برای موقعیت باز |
| سیستمی | Reconcile ناسازگار، DB خراب، Heartbeat گم شد | Halt کامل |
Kill Switch باید **مستقل از مسیر عادی** کار کند و با تست خودکار/فاجعه‌سازی (chaos) راستی‌آزمایی شود.

### 10.4 Reconciliation و Audit
همگام‌سازی دوره‌ای موقعیت‌ها/سفارش‌ها با بروکر؛ ناسازگاری = Alert + Halt. Audit Log غیرقابل‌ویرایش برای: سیگنال، Risk Decision، سفارش، پاسخ بروکر، تغییر تنظیمات، فعال‌سازی/تغییر Mode.

### 10.4.1 فعال‌سازی Live
- فقط پس از رسیدن استراتژی به `DEMO_ACCOUNT` معتبر.
- **تأیید تایپی** (مثلاً تایپ نام حساب + `ENABLE LIVE`) + نمایش خلاصه ریسک؛ هرگز با یک کلیک.
- سقف‌های سخت در Config **جدا از UI** (تغییر نیازمند Restart/تأیید مجدد).
- تغییر حجم/ریسک فقط پله‌ای و با Audit.
- هر استراتژی/حساب یک Live Switch مستقل.

### 10.5 واقعیت‌های بروکر که باید مدل شوند
Re-quote، اسلیپیج در خبر، گپ آخر هفته، Triple-swap، Stops Level، محدودیت حجم، ساعات تعطیلی، تفاوت قیمت Demo/Live، Margin Call/Stop-Out، محدودیت‌های اهرمی قانونی بروکر.

### 10.6 تست‌های اجباری Execution
قطع اتصال وسط سفارش، پاسخ تأخیری/گمشده، Reject/Requote، Partial Fill، سفارش تکراری، Restart سرویس با موقعیت باز، Stale Quote، Spread Spike، تغییر Spec، Kill Switch در همه سطوح، Reconcile ناسازگار.

---

## 11. چارت، UI و UX

### 11.1 چارت
**TradingView Lightweight Charts** (Client Component، Dynamic Import، Cleanup، رعایت Attribution/License). فقط نمایش؛ داده از Backend. `Advanced Charts/Trading Platform` فقط با مجوز رسمی. مخزن غیررسمی TradingView-API **نه** منبع عملیاتی.
قابلیت‌ها: کندل/OHLC/Volume (با نام صحیح)، H1/M15/M1 و سایر تایم‌فریم‌ها، Crosshair/Zoom/Lazy History، Marker سیگنال، خطوط Entry/SL/TP/Invalidation، سطوح (PDH/PDL، FVG، OB، POC/VAH/VAL، VWAP)، نمایش معاملات بک‌تست، Overlay قابل‌خاموش، پنل چندتایم‌فریم، نشان `REAL/PROXY/ESTIMATED`. **هر Overlay باید به رکورد/محاسبه واقعی وصل باشد.**

### 11.2 جهت بصری
**Institutional Trading Workbench:** تراکم اطلاعات بالا، آرام، چارت‌محور؛ Dark کامل + Light با همان Tokens. پرهیز از کارت‌های تکراری، Glow/Glassmorphism، سبز/قرمز بدون Cue ثانویه.

### 11.3 Design System
Color/Typography (ارقام tabular)/Spacing/Radius/Border Tokens · Status: `CONNECTED, DEGRADED, STALE, DISCONNECTED, DEMO, LIVE, HALTED, DISABLED_DATA_UNAVAILABLE, ERROR` · معنای رنگ در داده · stateها (hover/focus/disabled/loading/empty/error/stale) · Responsive · Accessibility (کنتراست، Focus، کیبورد، Reduced Motion) · **RTL فارسی** با Region LTR برای اعداد/کد/Symbol · فرمت مرکزی عدد/ارز/Timezone.
**بنر دائمی Mode:** `DEMO/PAPER/LIVE` همیشه و واضح؛ در LIVE رنگ/نوار مشخص.

### 11.4 صفحات
1. **Command Center** · 2. **Live Chart & Analysis** · 3. **Signal Center** · 4. **Strategy Lab** · 5. **Strategy Library & Promotion** (Mode Ladder، Gate، Demotion) · 6. **Backtest Studio** · 7. **Market Data & Quality** · 8. **MT5 Connections** · 9. **Execution Console** (Orders/Positions/Reconcile/Kill Switch؛ فقط Mode مجاز) · 10. **Live Monitoring & Drift** · 11. **AI & Chat Export** · 12. **Risk & Operations** · 13. **Settings & Audit**.
هر صفحه: Empty/Loading/Error/Stale/Disabled-by-data. دکمه بی‌عملکرد ممنوع. قیمت قدیمی هرگز «جاری» نشان داده نشود.

---

## 12. دیتابیس و API

**موجودیت‌ها:** Users/Roles، Providers/Connections/Instruments/SymbolMappings، Bars/Quotes/Ticks، DatasetManifests، QualityIssues، Strategy/Version/Spec/ChangeLog/Tags، BacktestRun/Job/Metrics/Trades/EquityPoints، ValidationRuns (WFA/CPCV/MC)، TrialRegistry (تعداد ترایال برای DSR/PBO)، Signals/Evidence/RiskDecisions، PaperTrades، **Orders/Fills/Positions/Reconciliations/KillSwitchEvents**، ModeTransitions، DriftReports، EconomicEvents، LLMConfigs/Requests، ExportBundles، AuditLogs.
قیمت/پول با Decimal دقیق؛ کلید یکتا، Index، Partitioning در صورت نیاز؛ Migration فقط Alembic.

**API:** REST نسخه‌بندی‌شده `/api/v1/...` (health/status، market، strategies، backtests، validation، signals، risk، mt5، execution، modes، ai، exports). Error استاندارد `{code,message,details,request_id}`؛ Pagination؛ Job ID؛ Idempotency-Key برای عملیات حساس؛ Rate Limit؛ TypeScript تولیدشده از OpenAPI.
**Endpointهای Execution** پشت RBAC، Mode Check و تأیید تایپی؛ هرگز در دسترس مرورگر بدون Session معتبر.

---

## 13. امنیت و قابلیت اطمینان

Auth امن (حداقل Single-User Self-Hosted)، RBAC برای تنظیمات/اتصال/Execution، CORS/Cookie/CSRF، Secret Store، `.env.example` غیرواقعی · SQLi/SSRF/IDOR/Unsafe-exec · Prompt-Injection Defense · Audit و لاگ بدون Secret · Dependency Audit/License · Backup/Restore تست‌شده · Migration Rollback · Health/Readiness · MT5 Agent با کانال احراز‌هویت‌شده و حداقل سطح دسترسی · محدودسازی شبکه VPS · **2FA برای فعال‌سازی Live**.

---

## 14. تست و Observability

- **Unit:** هر ماژول استراتژی (مرزی، عدم‌ورود، نبود داده، تناقض).
- **Backtest:** Known-Answer، Anti-Look-Ahead، Reproducibility، SL/TP هم‌زمان، Gap، WFA/OOS.
- **Data:** DST، Gap، Duplicate، Stale، Symbol Mapping، Source Disagreement.
- **Risk/Execution:** بخش 10.6 + Sizing/Lot/Margin.
- **Integration/E2E:** Playwright (RTL، موبایل، stateها)، Contract tests، Migration/Backup.
- **AI:** Provider خاموش، JSON خراب، Injection، Timeout، Rate/Cost.
- **Chaos/Resilience:** قطع MT5/DB/Worker.
- **Observability:** Structured Logs (`request_id`)، Metrics (Latency، Feed Freshness، Slippage، Reject Rate، Queue)، Alerting (Telegram/Email/Webhook) با مدیریت Secret.
- CI: lint، typecheck، tests، build؛ نتایج واقعی ثبت شود.

---

## 15. Export/Import برای ChatGPT (بدون API)

Bundle (`compact/standard/full/paste`): `manifest.json`، `market_summary.md`، `strategy_spec.json`، `backtest_summary.json`، `validation_summary.json`، `trades.csv`، `candles_*.csv`، `features.csv`/`signal_events.jsonl`، `data_dictionary.md`، `analysis_prompt.md`، `checksums.json`. مقدار ناموجود = Null. هیچ Secret/`.env`/Account ID حساس نباشد. Import فقط `StrategySpec` و گزارش مجاز؛ Schema Validation + Diff + تأیید؛ هیچ کد دریافتی اجرا نشود. Script: `scripts/export/export_chat_bundle.py` (`max_rows`، بازه، Timeframe، Run ID، حالت).

---

## 16. نقشه‌راه فازها (هر فاز یک Gate)

| Phase | عنوان | خروجی کلیدی | Gate |
|---|---|---|---|
| **0** | Audit Repo/محیط | `docs/audit/*`، موانع واقعی (MT5، بروکر، داده، API) | بدون بازنویسی قبل از Audit |
| **1** | Scope، MVP، DoD | تقسیم ماژول‌ها به Tier، User Flows، Out-of-Scope | هر Feature: Owner، داده، تست، معیار |
| **2** | UX و Design System | Tokens، Wireframe، Prototype (Chart/Backtest/Lab)، RTL | Stateها و RTL دیده شده |
| **3** | ADR و مدل دامنه | Architecture، Data Dictionary، قراردادها | مرز ماژول‌ها رعایت شود |
| **4** | Foundation | Monorepo، Docker، CI، App Shell، Health | Build/Test از محیط پاک |
| **5** | DB/Auth/Ops | Migrations، Auth، Audit، Job Queue، Backup | Restore تست‌شده |
| **6** | Data و Quality | Provider Interface، Import، Quality، Manifest | داده بد، Flag شود/سیگنال بسته |
| **7** | MT5 Read-only | Agent، Sync، Symbol Spec | اثبات با Terminal واقعی یا گزارش صریح |
| **8** | Chart Workbench | Chart، Command Center، Overlay | Overlay بدون منبع ممنوع |
| **9** | StrategySpec + Quant Core | DSL، Wave 1 استراتژی‌ها، Regime پایه | JSON → رویدادهای دقیق روی Fixture |
| **10** | Backtest Engine | هزینه‌ها، Ledger، Metrics، Anti-Look-Ahead | اجرای مجدد = نتیجه یکسان |
| **11** | Validation Suite | WFA، CPCV، MC، DSR/PBO، Stress، Trial Registry | گزارش Overfitting در UI |
| **12** | Signal + Risk + Paper | Fusion، Risk Gate، Signal Center، Paper Ledger، Shadow | WAIT با دلیل در شرایط نامعتبر |
| **13** | AI Strategy Lab + Export | LLM Adapter، Chat→Spec، Bundle/Import | چرخه کامل تا Import امن |
| **14** | Strategy Waves 2–3 | بقیه T1، T2، Event/Calendar | هر ماژول: تست+Spec+Flag |
| **15** | Execution Core (Demo-only) | Execution Service، State Machine، Kill Switch، Reconcile، Drift | تمام تست‌های 10.6 روی **حساب Demo** |
| **16** | Data-Conditional (T3) | Order Flow/Depth/Options/Macro فقط پس از Readiness | `DISABLED` در نبود داده |
| **17** | Hardening | امنیت، Load، Chaos، A11y، Runbook | Critical/High باز نداشته باشیم |
| **18** | Release v1 + Live-Micro Readiness | سناریوهای پذیرش (بخش 18)، چک‌لیست Live | مدارک کامل؛ ورود Live فقط با تأیید کاربر |
| **19+** | Live Micro → Scale، ML (R)، Multi-asset/user | طبق ADR مستقل | هر بار Mode Ladder |

**بعد از هر فاز:** Lint، Typecheck، Tests، Build، Migration را **واقعاً** اجرا و ثبت کن. فاز بعد فقط پس از Gate.

---

## 17. قالب گزارش پایان فاز

```
# Phase N — <نام>
## Status: PASS | PARTIAL | FAIL | BLOCKED
## Implemented
## Files Changed
## Tests Executed  (command / PASS|FAIL|NOT RUN / notes)
## Data & External Dependencies (واقعی / Fixture / ناموجود)
## Acceptance Criteria  ([x] مدرک · [ ] blocker)
## Capability Matrix  (WORKING / DESIGNED_ONLY / DISABLED_DATA_UNAVAILABLE / BLOCKED)
## Known Limitations & Risks
## Next Phase (بر اساس نتیجه واقعی Gate)
```

**چک‌لیست هر فاز:** تغییر مستند · Schema/Contract به‌روز · Unit+Integration · Lint/Typecheck/Build · Migration تست‌شده · UI stateها · داده واقعی جدا از Synthetic · بدون Secret در Code/Log/Bundle · Docs/README هماهنگ · محدودیت‌ها ثبت.

---

## 18. معیار پذیرش نسخه 1 (سناریوهای اجباری)

1. اجرای پروژه از محیط پاک با README؛ Migration از DB خالی.
2. Import/Sync دیتاست و گزارش کیفیت؛ چارت با Source/Timestamp/Freshness.
3. ساخت StrategySpec از گفت‌وگو → اعتبارسنجی → نسخه‌بندی → تأیید.
4. Backtest با هزینه + Ledger + Equity/Drawdown + Overlay معامله؛ اجرای مجدد با Hash یکسان.
5. Validation Suite (OOS، WFA، MC، DSR/PBO) برای یک استراتژی نمونه.
6. Anti-Look-Ahead پاس.
7. `WAIT/DATA_INSUFFICIENT` با دلیل در داده/اسپرد/Spec نامعتبر.
8. Shadow + Paper بدون ارسال سفارش.
9. Execution روی حساب **Demo** با تمام تست‌های 10.6 و Kill Switch و Reconcile.
10. Export/Import ChatGPT؛ AI خاموش؛ RTL/کیبورد/States.
11. گزارش واقعی lint/typecheck/tests/build؛ Capability Matrix صادقانه.
**۱۰۰٪ = این معیارها پاس‌شده و محدودیت‌ها شفاف.** این به معنای تأیید سودآوری یا مجوز Live نیست؛ Live فقط از Mode Ladder و تأیید کاربر.

---

## 19. دستورهای آماده Agent

### دستور ثابت هر جلسه
> فایل `docs/MEGAPROMPT.md` را بخوان و فقط روی اولین Phase باز و پاس‌نشده کار کن. قبل از کدنویسی، Repo، `git status/diff` و محیط را بررسی کن. کوچک‌ترین Vertical Slice کامل را بساز (نه UI بی‌اتصال). داده واقعی، Fixture و Demo را شفاف جدا کن. تصمیم‌های معماری را در ADR ثبت کن. Lint/Typecheck/Tests/Migration/Build مربوط را واقعاً اجرا کن؛ هیچ نتیجه‌ای را جعل نکن. گزارش را با قالب بخش 17 بده و اگر Gate رد شد، به فاز بعد نرو. **هیچ ارسال سفارش واقعی (حتی Demo) و هیچ تغییر Mode بدون Phase مربوط و تأیید صریح کاربر ممنوع است.**

### دستور شروع
> Phase 0 را اجرا کن: Repo و محیط را ممیزی کن (بدون بازنویسی)، Secrets را بدون چاپ مقدار بررسی کن، وابستگی‌های بیرونی (MT5، بروکر، داده تاریخی، API مدل) را ثبت کن و `docs/audit/*` را بساز. در پایان گزارش Phase 0 را بده و منتظر دستور Phase 1 بمان.

### دستور ورود به Live (فقط توسط انسان)
> استراتژی `<ID>` را از `DEMO_ACCOUNT` به `LIVE_MICRO` ارتقا بده. شرایط: Gateهای بخش 2 پاس‌شده، Kill Switch و Reconcile تست‌شده، سقف ضرر روزانه/کل `<x>`، حداکثر حجم `<y>`. تأیید می‌کنم: `ENABLE LIVE`.

---

## 20. منابع برای بررسی نسخه و مجوز (پیش از پیاده‌سازی)

TradingView Lightweight Charts (docs + license/attribution) · TradingView Charting Library comparison · MQL5 Python Integration: `initialize`, `copy_rates_from_pos`, `copy_ticks_*`, `symbol_info`, `order_check`, `order_send`, `positions_get`, `terminal_info` · Next.js App Router · Tailwind · shadcn/ui · FastAPI · SQLAlchemy/PostgreSQL · مراجع آماری: López de Prado (*Advances in Financial Machine Learning*) برای Purged CV/CPCV/Triple-Barrier/Meta-Labeling؛ Bailey & López de Prado برای Deflated Sharpe و PBO.
تاریخ بررسی هر منبع را ثبت کن؛ هیچ قرارداد/مجوز/قابلیت را از مثال اینترنتی قطعی فرض نکن.

---

## 21. دستور نهایی

با Phase 0 شروع کن. اول Vertical Slice واقعی `Dataset → Chart → StrategySpec → Backtest → Validation → Report` را بساز، سپس استراتژی‌ها را به‌ترتیب Wave گسترش بده، و فقط پس از Paper/Demo اثبات‌شده و تأیید صریح انسان، از طریق Mode Ladder به اجرای زنده برس. صحت، شفافیت داده و ایمنی اجرا بر تعداد Feature و زیبایی UI مقدم است. سیستم باید بتواند **سیگنال ندهد، معامله نکند و متوقف شود** — و علت را روشن بگوید.
