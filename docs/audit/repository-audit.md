> This report is the initial Phase 0 audit snapshot. For current authentication/security status, see `docs/phase-status.md` and `docs/security.md`.

# گزارش ممیزی Repository — 2026-10-17

## وضعیت ورودی

در گفت‌وگو دو سند مشخصات دریافت شد: پرامپت جامع و نقشه راه اجرایی. فایل سورس/مخزن برنامهٔ پیشین در ورودی حاضر نبود؛ بنابراین ممیزی یک Repository موجود و حفظ تغییرات محلی قبلی ممکن نبود. این خروجی یک اسکفولد جدید است، نه اصلاح تأییدشدهٔ یک Repo پیشین.

## تصمیم اجرای اولیه

یک vertical slice محدود و قابل آزمون برای Local Research ساخته شد: CSV OHLC → گزارش کیفیت/Manifest → Chart → StrategySpec validation → EMA crossover backtest → metrics/trades/equity. این انتخاب به معنی تکمیل فازهای وابستهٔ Roadmap یا تکمیل نسخه ۱ نیست.

## اجزای موجود

- `apps/web`: Next.js App Router، React، TypeScript، Tailwind v4، Lightweight Charts client component.
- `services/api`: FastAPI، Pydantic، SQLAlchemy، Alembic، دامنه data quality / strategy / backtest.
- `data/fixtures`: داده مصنوعی 600 کندلی با برچسب SYNTHETIC.
- `.github/workflows/quality.yml`: CI پایهٔ API و web.
- `docker-compose.yml`: PostgreSQL، API و web؛ تا وقتی Docker اجرا نشود، صرفاً پیکربندی نوشته‌شده است.

## ریسک‌های باز

1. احراز هویت و authorization پیاده نیست؛ استفاده local-only.
2. اتصال واقعی MT5 یا Provider داده وجود ندارد.
3. موتور فقط `EMA_CROSSOVER` را اجرا می‌کند و به‌جای کل Strategy DSL نسخه نهایی، محدود است.
4. موتور trade commission را در entry/exit مدل می‌کند، اما swap، margin، partial fill، delay واقعی، session و SL/TP ندارد.
5. Frontend به‌دلیل عدم دسترسی DNS به npm registry نصب/build/typecheck نشده است؛ lockfile تولید نشده.
6. Docker نصب نبود؛ Compose و PostgreSQL container تست نشد.
7. قرارداد TypeScript هنوز از OpenAPI تولید خودکار نمی‌شود؛ types دستی‌اند و باید گام بعدی باشد.
8. اجرای بک‌تست در این نسخه synchronous است و Worker/queue/progress/cancel ندارد.
9. تست‌های امنیتی، accessibility audit مرورگری، load test و backup/restore واقعی هنوز اجرا نشده‌اند.

## نتیجه ممیزی

`PARTIAL / INITIAL BASELINE ONLY`. قبل از ادامهٔ توسعهٔ ویژگی‌ها، باید Frontend در محیطی با registry قابل دسترسی build شود، migration در SQLite و PostgreSQL اجرا شود، و گیت Foundation (از جمله تصمیم صریح درباره auth و local-only boundary) بسته شود.
