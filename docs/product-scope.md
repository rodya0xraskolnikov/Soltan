# Product Scope — Version 1

## Persona و استفاده اصلی

فرض محافظه‌کارانه: یک کاربر پژوهشی، فارسی/RTL، Local-first. جریان حیاتی: `Import/Connect → Validate → Chart → StrategySpec → Backtest → Review → Export`.

## Scope فعلی پیاده‌شده

- CSV-based dataset import و data quality پایه.
- نمودار کندل برای دیتاست انتخاب‌شده.
- StrategySpec محدود EMA crossover.
- بک‌تست قطعی با execution model قابل مشاهده.
- خروجی metrics، trade ledger و equity curve.
- Agent اولیهٔ Read-only برای Windows/MetaTrader 5، کشف نماد، خواندن مشخصات قرارداد، quote diagnostics و واردکردن Snapshot کندل بسته به API.

## Core مورد نیاز ولی هنوز تکمیل‌نشده

اتصال عملیاتی تأییدشده به MT5 و همگام‌سازی incremental، full Strategy DSL، structured signals، Risk Gate، paper simulation، background jobs, OOS/walk-forward validation, chat export/import, complete release security/operations. Agent/Snapshot اولیه وجود دارد ولی هنوز روی ترمینال/بروکر واقعی اعتبارسنجی نشده است.

## Conditional features

Bid/Ask Delta, Footprint, Absorption, real Market Depth / Order Book heatmap, Options/Greeks/GEX: خاموش تا زمان اثبات مجوز و پوشش داده. صرفاً OHLC برای این‌ها کافی نیست.

## خارج از محدوده نسخه ۱

Live order execution، multi-user/multi-tenant به‌صورت production، training اختصاصی ML و distributed infrastructure مگر با تصمیم رسمی مستقل.

## Definition of Done

هر قابلیت باید schema/owner/dependency/test/error-state/documentation داشته باشد. UI mock یا وجود فایل به معنی تکمیل نیست. داده نمونه باید `SYNTHETIC/DEMO` باشد.
