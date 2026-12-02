# API conventions

Base path: `/api/v1`.

## خطاها

خطاهای validation با envelope شامل `code`, `message`, `details`, `request_id` بازگردانده می‌شوند. Middleware یک Request ID تولید/پذیرش می‌کند. کلاینت باید خطا را status code + code تفسیر کند، نه با متن فارسی تنها.

## Endpointهای فعلی

- `GET /api/v1/health` — liveness، سبک و عمومی.
- `GET /api/v1/ready` — آمادگی وابسته به DB و عمومی.
- `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` — ورود، نشست فعلی و خروج/revocation.
- `GET /status` — قابلیت‌های configشده و محدودیت‌های فعال.
- `GET /instruments` — تعریف اولیهٔ XAUUSD؛ در صورت وجود Snapshot عامل MT5، مشخصات گزارش‌شدهٔ Contract و نماد بروکر همراه با وضعیت صریح `SPEC_REPORTED_BY_MT5_TERMINAL` برمی‌گردد، نه تأیید مستقل بروکر.
- `GET /mt5/status` — زمان/عمر آخرین Snapshot، نماد، تایم‌فریم، تعداد کندل و منشأ اعلام‌شده. `connection_state=NOT_PROBED_BY_API` به این معنی است که endpoint اتصال جاری ترمینال را بررسی نمی‌کند.
- `POST /mt5/snapshots` — ورودی Snapshot مرتب، timezone-aware و فقط کندل بسته؛ نیازمند نقش `owner` یا `analyst` و CSRF/Origin معتبر. Snapshot تکراری با hash و metadata یکسان با HTTP 200 بازیابی می‌شود؛ Snapshot تازه با HTTP 201 ثبت می‌شود. منشأ `USER_ASSERTED_NOT_INDEPENDENTLY_VERIFIED` است.
- `GET /datasets`, `POST /datasets/import`, `POST /datasets/demo`, `GET /datasets/{id}`.
- `GET /market/bars?dataset_id=...&limit=...`.
- `POST /strategies/validate`.
- `POST /backtests`, `GET /backtests`, `GET /backtests/{id}`, `GET /backtests/{id}/trades`, `GET /backtests/{id}/equity`.

## قراردادها

- Pydantic سمت API اعتبارسنجی اصلی است؛ validation فرانت‌اند برای UX کافی نیست.
- Pagination محدود و صریح است؛ dataset/bars limits از settings می‌آیند.
- تاریخ‌ها باید UTC/canonical و timezone-aware باشند.
- payloadهای Strategy/Execution با `extra=forbid` تعریف می‌شوند تا فیلد ناشناخته بی‌صدا پذیرفته نشود.
- Routeهای داده، وضعیت، استراتژی و بک‌تست با Session Cookie محافظت می‌شوند؛ `health` و `ready` تنها endpointهای عمومی هستند. احراز هویت پایه جایگزین بررسی امنیتی انتشار عمومی نیست.
- OpenAPI به‌صورت Snapshot در `packages/contracts/openapi.v1.json` نگهداری و با `scripts/export_contracts.py --check` کنترل می‌شود. فرانت‌اند TypeScript را از Snapshot تولید می‌کند؛ typecheck کامل تا نصب وابستگی‌های npm هنوز اجرا نشده است.

## Authentication and authorization

- `GET /api/v1/health` and `GET /api/v1/ready` are unauthenticated liveness/readiness endpoints. They must not return user or market data.
- `POST /api/v1/auth/login` accepts a username/password and sets an opaque server-side session cookie; the response never returns the session secret. `GET /api/v1/auth/me` returns the current user/role and expiry. `POST /api/v1/auth/logout` revokes the session.
- Session authentication is documented in OpenAPI as the `SessionCookie` cookie API-key scheme.
- Browser write requests require an exact allow-listed `Origin` plus the `xq_csrf` cookie echoed as `X-CSRF-Token`. Do not disable this requirement to make a client work; add an explicit, reviewed client flow instead.
- Roles: `owner` and `analyst` may import datasets, submit MT5 snapshots, load demo data, validate a strategy and create backtests; `viewer` may only read. Authorization is enforced in FastAPI, independent of UI visibility.
- Account provisioning/password rotation uses the operator CLI and is not exposed as a public registration API.
## Cursor pagination for market bars

`GET /api/v1/market/bars` returns bars in ascending UTC timestamp order. The first page contains the most recent `limit` bars. When older data remains, `has_more` is `true` and `next_before_utc` is the timestamp of the oldest bar in that page. Request the preceding page using `before=<next_before_utc>`; the comparison is strict (`timestamp_utc < before`), so page boundaries are not duplicated. `total_bars` always reports the dataset-wide count, while `returned_bars` reports the current page size. Cursor timestamps must include a timezone.
