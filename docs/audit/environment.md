# گزارش محیط ساخت

تاریخ بررسی: 2026-10-17

| مؤلفه | وضعیت بررسی |
|---|---|
| Node.js | `v22.16.0` دیده شد |
| npm | `10.9.2` دیده شد |
| Python | `3.13.5` دیده شد |
| pip | `25.1.1` دیده شد |
| Git | `2.47.3` دیده شد |
| uv | موجود بود |
| Docker CLI | نصب نبود؛ Compose قابل اجرا نیست |
| Alembic SQLite cycle | upgrade → downgrade base → upgrade با موفقیت اجرا شد |
| npm registry | درخواست به `registry.npmjs.org` با `EAI_AGAIN` شکست خورد |
| Source repository قبلی | در ورودی این گفتگو موجود نبود |

## نتیجه

Python API/tests در محیط فعلی قابل اجرا بود. نصب npm packages و بررسی خودکار فرانت‌اند به دلیل شبکه انجام نشد. برای تأیید release، روی سیستم توسعه با شبکه و Docker فعال تمام گیت‌های README را دوباره اجرا کنید. نسخه‌های dependency در package/requirements قفل شده‌اند، اما تا نصب موفق و ثبت lockfile، بازتولیدپذیری کامل npm تضمین نشده است.
