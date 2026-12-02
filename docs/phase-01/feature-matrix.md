# Feature Matrix — خلاصه اجرایی

این جدول خلاصهٔ انسانی است؛ منبع ماشینی حقیقت [`feature-matrix.json`](feature-matrix.json) است. هر مورد باید Owner، داده، قرارداد خروجی، UI stateها، تست، معیار پذیرش و شواهد فعلی داشته باشد.

| ID | قابلیت | اولویت | Release هدف | وضعیت فعلی | مالک پاسخ‌گو | Phase |
|---|---|---|---|---|---|---|
| `PLAT-001` | Session, Authentication و RBAC | `MUST` | `MVP_CORE` | `WORKING` | Security / API | Phase 5 |
| `DATA-001` | Import فایل CSV و Snapshot Dataset | `MUST` | `MVP_CORE` | `WORKING` | Market Data / API | Phase 6 |
| `DATA-002` | Data Quality Gate و Manifest | `MUST` | `RELEASE_V1` | `WORKING` | Market Data / QA | Phase 6 |
| `DATA-003` | MT5 Read-only Agent و Import Snapshot | `SHOULD` | `RELEASE_V1` | `BLOCKED` | MT5 / Market Data | Phase 7 |
| `DATA-004` | Provider Interface و Sync افزایشی | `MUST` | `RELEASE_V1` | `DESIGNED_ONLY` | Market Data / API | Phase 6 |
| `CHART-001` | نمودار تاریخچه Dataset و صفحه‌بندی | `MUST` | `MVP_CORE` | `WORKING` | Frontend / Market Data | Phase 8 |
| `CHART-002` | اندیکاتورها و Overlayهای قابل ردیابی | `SHOULD` | `RELEASE_V1` | `WORKING` | Frontend / Quant Domain | Phase 8 |
| `STRAT-001` | StrategySpec declarative، validation و versioning | `MUST` | `MVP_CORE` | `WORKING` | Quant Domain / API | Phase 9 |
| `STRAT-002` | Wave 1 strategy coverage و Parity | `MUST` | `RELEASE_V1` | `BLOCKED` | Quant Domain / QA Statistics | Phase 9 |
| `BT-001` | Backtest deterministic و Trade Ledger پایه | `MUST` | `MVP_CORE` | `WORKING` | Quant Domain / QA Statistics | Phase 10 |
| `BT-002` | هزینه‌ها و مدل اجرای کامل بروکر | `MUST` | `RELEASE_V1` | `BLOCKED` | Quant Domain / Execution QA | Phase 10 |
| `VAL-001` | Validation Suite و کنترل Overfitting | `MUST` | `RELEASE_V1` | `DESIGNED_ONLY` | QA / Statistics | Phase 11 |
| `SIG-001` | سیگنال‌های deterministic و markerهای مبتنی بر داده | `MUST` | `RELEASE_V1` | `WORKING` | Quant Domain / API | Phase 12 |
| `RISK-001` | Risk Gate و Portfolio Circuit Breaker | `MUST` | `RELEASE_V1` | `DESIGNED_ONLY` | Risk / Execution Domain | Phase 12 |
| `PAPER-001` | Shadow / Paper / Closed-bar Forward Simulation | `MUST` | `RELEASE_V1` | `WORKING` | Quant Domain / QA Statistics | Phase 12 |
| `AI-001` | AI Strategy Lab با خروجی declarative | `SHOULD` | `RELEASE_V1` | `DESIGNED_ONLY` | AI Platform / Quant Domain | Phase 13 |
| `EXP-001` | ChatGPT Export/Import Bundle | `SHOULD` | `RELEASE_V1` | `DESIGNED_ONLY` | API / Security | Phase 13 |
| `EXEC-001` | Demo Account Execution Core | `MUST` | `DEMO_RELEASE_V1` | `DESIGNED_ONLY` | Execution / Security / QA | Phase 15 |
| `EXEC-002` | Live / LIVE_MICRO Execution | `OUT_OF_SCOPE` | `LIVE_POST_V1` | `BLOCKED` | Execution / Risk / Security | Phase 19+ |
| `OPS-001` | Audit، Backup/Restore و Recovery | `MUST` | `RELEASE_V1` | `BLOCKED` | Operations / Security | Phase 5 و 17 |
| `UI-001` | Institutional Workbench Design System | `MUST` | `RELEASE_V1` | `BLOCKED` | Frontend / UX / Accessibility | Phase 2 و 8 |
| `OPS-002` | Frontend reproducible install و CI quality gates | `MUST` | `MVP_CORE` | `BLOCKED` | Frontend / DevEx | Phase 4 |
| `DATA-005` | Order Flow / Depth / Options و ماژول‌های T3 | `LATER` | `CONDITIONAL` | `DISABLED_DATA_UNAVAILABLE` | Market Data / Quant Research | Phase 16 |
| `OPS-003` | Worker/Background jobs با progress/cancel | `SHOULD` | `RELEASE_V1` | `DESIGNED_ONLY` | Platform / API | Phase 4 و 10 |
| `PORT-001` | Portfolio risk budget و correlation | `LATER` | `POST_V1` | `DESIGNED_ONLY` | Risk / Quant Research | Phase 19+ |
| `REL-001` | Release 1 end-to-end acceptance | `MUST` | `RELEASE_V1` | `DESIGNED_ONLY` | Product / QA / Operations | Phase 18 |

## معنی status

| وضعیت | معنی اجرایی |
|---|---|
| `WORKING` | قابلیت در کد وجود دارد؛ محدودیت پذیرش در یادداشت و معیارها مشخص است. |
| `DESIGNED_ONLY` | قابلیت به‌عنوان نیاز/قرارداد تعریف شده، اما پیاده‌سازی کامل تأیید نشده است. |
| `DISABLED_DATA_UNAVAILABLE` | بدون منبع معتبر/مجوز/پوشش داده غیرفعال می‌ماند. |
| `BLOCKED` | به وابستگی، گیت یا شواهد تأییدنشده نیاز دارد؛ فعلاً آماده ادعای تکمیل نیست. |

## قوانین استفاده

- `WORKING` یعنی قابلیت محدودشده‌ای در کد وجود دارد؛ لزوماً Release-ready نیست.
- `DESIGNED_ONLY` به معنی نیازمندی/طرح است، نه پیاده‌سازی.
- `BLOCKED` هر وابستگی یا Gate تأییدنشده را روشن می‌کند.
- `DISABLED_DATA_UNAVAILABLE` برای قابلیت‌های داده‌محور بدون منبع/مجوز معتبر است.
- تست اجرا‌نشده `NOT RUN` است و از این جدول PASS استنتاج نمی‌شود.
- Live execution خارج از Scope فعلی است؛ تغییر این تصمیم نیازمند ADR و تأیید انسانی مستقل است.
