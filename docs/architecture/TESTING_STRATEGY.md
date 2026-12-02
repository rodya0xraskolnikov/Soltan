# Testing Strategy & Release Gates

**وضعیت سند:** Unit/API/Agent/quality checks exist; PostgreSQL CI, frontend and browser gates are being established  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 18. Coding Standards & Definition of Done

- TypeScript strict mode; no silent `any`; component props and API types generated from contracts.
- Python type hints, small domain services and explicit dependency injection.
- Domain functions are pure where possible and have deterministic fixtures.
- Avoid business logic inside React components or FastAPI route functions.
- Use Decimal for financial values; chart conversion to JS number happens only at the rendering boundary.
- No strategy can bypass Risk Engine.
- Every external call has timeout, retry policy, circuit-breaker behavior where appropriate, safe error mapping and provider health state.
- Every data-dependent feature advertises required capabilities and classification.
- Every persistent write that changes a strategy, signal, account or order has actor, timestamp, request ID and audit record.
- Every phase has unit/integration/E2E tests appropriate to its acceptance; tests are reported as pass/skip/not-run without conflation.
- A UI mock, fixture, disabled button or API route alone is not feature completion.

---


## Existing acceptance plan

# Phase 1 — Acceptance Test Plan

**هدف:** تبدیل Scope مگاپرامپت به سناریوهای قابل اثبات؛ این فهرست برنامه آزمون است و نتیجه اجرای فعلی را نشان نمی‌دهد.

## قواعد ثبت نتیجه

هر مورد باید با `PASS`, `FAIL`, `BLOCKED` یا `NOT RUN` ثبت شود. `NOT RUN` و `BLOCKED` هرگز PASS محسوب نمی‌شوند. گزارش هر اجرای تست شامل commit/نسخه، محیط، داده/fixture، فرمان، exit code، مدت و artifact مرتبط باشد. داده مصنوعی باید `SYNTHETIC/TEST` برچسب بخورد.

## آزمون‌های پذیرش الزامی

| ID | سناریو | روش/منبع تست | انتظار پذیرش | وضعیت مبنا در این فاز |
|---|---|---|---|---|
| AT-001 | اجرای محیط پاک | README + `docker compose up` در محیط Docker واقعی | راه‌اندازی بدون فایل پنهان/credential؛ readiness معتبر | NOT RUN در محیط فعلی |
| AT-002 | Migration از DB خالی و برگشت | Alembic SQLite و PostgreSQL واقعی | upgrade/downgrade/upgrade بدون drift | SQLite قبلاً پاس؛ PostgreSQL NOT RUN |
| AT-003 | Session/Auth/RBAC/CSRF | `test_auth.py`, `test_api.py` + مرورگر | Viewer فقط‌خواندنی؛ درخواست غیرمجاز رد شود | API unit tests دارند؛ Browser E2E NOT RUN |
| AT-004 | Import CSV معتبر و نامعتبر | `test_market_data.py`, `test_api.py` | Hash/manifest ثبت؛ خطاها صریح؛ داده بد بی‌صدا پذیرفته نشود | Unit tests موجود؛ coverage کامل باید مرور شود |
| AT-005 | برچسب Synthetic و provenance | Fixture و `DatasetSummary` | داده نمونه آشکار؛ Source/Classification هرجا لازم ذخیره شود | Unit/API tests؛ E2E NOT RUN |
| AT-006 | نمایش نمودار/صفحه‌بندی | API bars + browser | بدون کندل تکراری؛ visible range حفظ؛ timestamp/source/freshness دیده شود | API و کد UI موجود؛ Browser E2E NOT RUN |
| AT-007 | اندیکاتور/Volume source | `test_quant_phase09.py` و indicator API tests | Volume واقعی و Tick Volume تفکیک؛ منبع ناسازگار پذیرفته نشود | بخشی تست شده؛ UI E2E NOT RUN |
| AT-008 | StrategySpec Schema و نسخه | `test_quant_phase09.py`, `test_strategy_version_migration.py`, contract snapshot check | پارامتر نامعتبر رد؛ نسخه immutable و hash پایدار | Unit/SQLite migration tests موجود |
| AT-009 | اجرای بک‌تست Known-Answer | `test_backtest.py`, `test_quant_phase09.py` | ورودی ثابت → Ledger/Metrics معلوم و تکرارپذیر | پایه تست موجود؛ تکمیل Known-Answer جامع بررسی شود |
| AT-010 | Anti-Look-Ahead | fixtures با signal روی کندل بسته و fill در Open بعدی | سیگنال روی همان Close قابل Fill نباشد؛ کندل باز حذف/رد شود | برخی قواعد پیاده شده؛ suite جامع Release Gate است |
| AT-011 | هزینه‌ها و برخورد SL/TP | backtest tests | Gross/Net، spread/slippage/commission و برخورد همزمان محافظه‌کارانه درست | بخشی در موتور فعلی؛ swap/margin/partial fill NOT READY |
| AT-012 | Validation Suite | OOS/WFA/CPCV/MC/DSR/PBO و trial registry | تفکیک زمانی، گزارش trialها و محدودیت نمونه | NOT IMPLEMENTED/NOT RUN |
| AT-013 | داده stale/Spec ناقص | API/domain fixture | `WAIT`/`NO_SIGNAL`/`DATA_INSUFFICIENT` با دلیل؛ عدم ارتقای Mode | تست جامع محصول هنوز لازم است |
| AT-014 | Shadow/Paper isolation | API/Execution boundary test | صفر broker order؛ ثبت fill فرضی و drift مجزا | محدود؛ پذیرش کامل NOT RUN |
| AT-015 | MT5 Read-only واقعی | Terminal Windows واقعی، Symbol Spec و Snapshot جدید | mapping تأیید؛ فقط کندل بسته؛ timestamp تازه؛ هیچ order-send | Fake gateway tests هستند؛ terminal واقعی NOT RUN |
| AT-016 | Demo execution fail-safe | Broker Demo و تست‌های 10.6 مگاپرامپت | Idempotency، SL server-side، reconnect/reconcile، Kill Switch پاس | NOT IMPLEMENTED/NOT RUN |
| AT-017 | AI disabled / invalid output / injection | تست adapter و ورودی خصمانه | بدون AI نیز Core کار کند؛ هیچ کد اجرا نشود؛ schema/approval اجباری | NOT IMPLEMENTED/NOT RUN |
| AT-018 | Export/Import امن | Bundle fixture + checksum/schema | Secret حذف؛ Null حفظ؛ import فقط پس از Diff/تأیید | NOT IMPLEMENTED/NOT RUN |
| AT-019 | UI accessibility/responsive | Playwright، keyboard، contrast، reduced motion | جریان‌های حیاتی در Desktop/Tablet/Mobile؛ بدون dead control | NOT RUN |
| AT-020 | Frontend install/typecheck/lint/build | `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build` | همه با Lockfile committed موفق | BLOCKED تا دسترسی رجیستری/lockfile |
| AT-021 | Backup/Restore مقصد PostgreSQL | backup/restore scripts روی DB ایزوله | checksum درست و smoke test پس از Restore | NOT RUN روی PostgreSQL واقعی |
| AT-022 | Audit و Secret hygiene | تست API + grep/scanner + بررسی Bundle/Logs | Audit append-only؛ هیچ secret در log/artifact؛ خطاها request ID دارند | بخش‌هایی از تست موجود؛ Security acceptance باز |
| AT-023 | Data-conditional feature guard | provider capability matrix + API/UI | ماژول فاقد داده `DISABLED_DATA_UNAVAILABLE` بدون اعداد ساختگی | وضعیت فعلی در سندها مشخص؛ E2E NOT RUN |
| AT-024 | Release capability matrix | مقایسه matrix با route/UI/CI evidence | هر قابلیت وضعیت صحیح؛ تست انجام‌نشده PASS نیست | این Matrix در Phase 1 تعریف شده؛ بازبینی Release نهایی لازم است |

## Gateها و ترتیب اجرای آزمون

1. **Gate A — Foundation:** AT-001 تا AT-003، AT-020، AT-021 روی محیط پشتیبانی‌شده. در وضعیت فعلی Phase 0 هنوز باز است.
2. **Gate B — Data/Chart:** AT-004 تا AT-007 و AT-015 با تفکیک Snapshot تاریخی از Quote زنده.
3. **Gate C — Quant/Backtest:** AT-008 تا AT-011 و ثبت کامل provenance.
4. **Gate D — Validation/Signals/Paper:** AT-012 تا AT-014.
5. **Gate E — Demo/AI/Export:** AT-016 تا AT-018؛ هیچ سفارش واقعی در این Gate مجاز نیست.
6. **Gate F — Release Hardening:** AT-019، AT-022 تا AT-024 و بازبینی کامل مگاپرامپت.

ترتیب Gateها الزام‌آور است. رد یا اجرا نشدن یک Gate، عبور به مرحله‌ای که به آن وابسته است را متوقف می‌کند.

## قالب مدرک اجرایی

```text
Test ID:
Commit/Artifact Version:
Environment:
Dataset/Fixture + Classification:
Command / Manual Steps:
Result: PASS | FAIL | BLOCKED | NOT RUN
Exit Code / Evidence Link:
Notes / Limitation:
```

تاکنون هیچ‌کدام از مواردی که `NOT RUN` یا `BLOCKED` هستند با این سند PASS نمی‌شوند. این فایل یک Test Plan است، نه گزارش اجرای تست‌های جدید.
