# Known Risks / Blocking Items

| سطح | ریسک | وضعیت/اقدام لازم |
|---|---|---|
| Critical | احراز هویت پایه اضافه شده، اما Hardening/استقرار کامل تأیید نشده | Session Cookie، CSRF و RBAC پایه پیاده شده؛ تا عبور از PostgreSQL/Compose، Build، Audit و تست امنیتی، انتشار اینترنتی ممنوع |
| High | Next.js build/typecheck/lint اجرا نشده | registry npm قابل‌دسترسی، تولید package-lock، اجرای سه دستور و اصلاح خطاها |
| High | Compose و PostgreSQL واقعی تست نشده | Docker Desktop را نصب و `docker compose up --build`، migration و smoke test اجرا کنید |
| High | MT5 واقعی متصل نیست | دسترسی ترمینال و بروکر، تست فقط read-only، صحت symbol/contract/timezone را ثبت کنید |
| High | بک‌تست ساده است | افزودن stop/target، swap، margin، gap/session models، cost validation، OOS و Walk-Forward پیش از ادعای کیفیت نهادی |
| High | تعریف contract و ارز حساب در اختیار کاربر است | تا تأیید contract size، tick value، currency و هزینه‌ها نتیجه واقعی تلقی نشود |
| Medium | نوع و دقت timezone در SQLite محدودتر از PostgreSQL است | تست round-trip timezone و migration روی PostgreSQL |
| Medium | typecheck کامل به‌دلیل مسدودبودن نصب وابستگی‌های Frontend در شبکه تأیید نشده؛ Lockfile معتبر موجود است | تولید types از Snapshot OpenAPI پیکربندی شده؛ پس از دسترسی به npm registry، npm ci، typecheck، lint و build اجرا شوند |
| Medium | Import به‌صورت synchronous | محدودیت حجم فعلی را حفظ؛ در آینده Job/Worker برای دیتاست‌های بزرگ |
| Medium | AI/data-conditional modules غیرفعال | provider/license/data gate و تست مستقل قبل از فعال‌سازی |
| Medium | fixture بازتاب بازار واقعی نیست | صرفاً برای integration/UX QA؛ هرگز برای نتیجه یا توصیه معاملاتی استفاده نشود |
