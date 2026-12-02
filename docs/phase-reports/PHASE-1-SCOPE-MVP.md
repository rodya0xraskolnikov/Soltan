> **Historical scope report (2026-10-27).** The current implementation evidence and open Foundation gates are maintained in [`docs/phase-status.md`](../phase-status.md) and [`PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md`](PHASE-0-1-FOUNDATION-RECOVERY-2026-11-05.md). Do not treat this older scope assessment as the latest phase acceptance.

# Phase 1 — Scope, MVP و Definition of Done

## Status: PASS (محدوده و مستندات) / BLOCKED (عبور ترتیبی به Phase 2)

**تاریخ:** 2026-10-27  
**مرجع:** `docs/MEGAPROMPT.md`، بخش‌های 16–19 و 18؛ `docs/ROADMAP-IMPLEMENTATION-FA.md`.

## Implemented

- Scope محصول با تفکیک MVP فنی، Release 1، Demo execution، Live و قابلیت‌های مشروط بازنویسی شد.
- Personaها، نقش‌های دسترسی، جریان‌های اصلی و حالت‌های خطا/خالی/قدیمی/غیرفعال مستند شدند.
- Feature Matrix ماشینی با Owner role، اولویت، Phase، ورودی داده، قرارداد خروجی، stateها، تست، معیار قبولی، وضعیت توانمندی و شواهد تعریف شد.
- KPIهای مهندسی تعریف شدند؛ هیچ KPI بازار/سودآوری تضمین نشده است.
- Acceptance Test Plan با 24 سناریوی قابل‌اثبات، ترتیب Gate و قالب ثبت مدرک اضافه شد.
- اعتبارسنج خودکار Feature Matrix و تست‌های unit آن به CI افزوده شدند.
- وضعیت Phase 1 در `docs/phase-status.md` و مرجع نقشه‌راه به‌روزرسانی شد؛ موانع Phase 0 دست‌نخورده و آشکار ماندند.

## Files Changed

- `docs/product-scope.md`
- `docs/phase-01/feature-matrix.json`
- `docs/phase-01/feature-matrix.md`
- `docs/phase-01/user-flows.md`
- `docs/phase-01/acceptance-test-plan.md`
- `docs/phase-reports/PHASE-1-SCOPE-MVP.md`
- `docs/phase-status.md`
- `docs/ROADMAP-IMPLEMENTATION-FA.md`
- `README.md`
- `scripts/quality/check_phase1_scope.py`
- `scripts/quality/test_phase1_scope.py`
- `.github/workflows/quality.yml`

## Tests Executed

- `python scripts/quality/check_phase1_scope.py` — **PASS**؛ 26 Feature، Owner/Data/Contract/State/Test/DoD و خلاصه انسانی اعتبارسنجی شدند.
- `python -m unittest discover -s scripts/quality -p 'test_*.py' -v` — **PASS؛ 13 تست** (8 تست Matrix جدید و 5 تست `.env.example`).
- `python scripts/quality/check_compose_env_example.py` — **PASS**.
- `python scripts/quality/check_typography.py` — **PASS**.
- `PYTHONPATH=services/api:services/mt5-agent pytest -q services/api/tests services/mt5-agent/tests` — **107 passed, 2 skipped**؛ هر دو Skip نیازمند `TEST_POSTGRES_URL` هستند.
- `PYTHONPATH=services/api python scripts/export_contracts.py --check` — **PASS**؛ contract snapshots up to date.
- `python -m compileall -q ...` — **PASS** برای API، Agent و اسکریپت‌های جدید.
- `ruff check ...` — **NOT RUN**؛ Ruff در محیط موجود نصب نیست.
- `git diff --check` — **NOT RUN**؛ ZIP فاقد پوشه `.git` است.
- `npm ci/typecheck/lint/build`, PostgreSQL/Compose و browser E2E — **BLOCKED / NOT RUN**؛ Gateهای فنی Phase 0 باز هستند.

## Acceptance Criteria

- [x] تفکیک MVP، Release 1، Demo و Live روشن است.
- [x] هیچ قابلیت در Matrix بدون Owner، داده، قرارداد، state، تست و DoD نیست.
- [x] معیارهای مهندسی قابل اندازه‌گیری و مدرک لازم تعریف شده‌اند.
- [x] سناریوهای پذیرش با حالت‌های `PASS/FAIL/BLOCKED/NOT RUN` تعریف شده‌اند.
- [x] اجرای سفارش واقعی خارج از محدوده MVP/Release 1 است.
- [x] اعتبارسنجی خودکار Matrix به CI متصل شده است.
- [ ] Gate فنی Phase 0 پاس نشده؛ شروع پیاده‌سازی Phase 2 هنوز مجاز نیست.

## Capability Matrix

| قابلیت | وضعیت | توضیح |
|---|---|---|
| تعریف MVP و Release boundary | `WORKING` | مستند و تحت کنترل اعتبارسنجی ماشینی |
| Feature Matrix | `WORKING` | قراردادهای اجباری توسط checker بررسی می‌شوند |
| پیاده‌سازی UI/UX جدید | `DESIGNED_ONLY` | Phase 2 اجرا نشده است |
| Validation Suite کامل | `DESIGNED_ONLY` | تعریف و پذیرش‌شده در Scope، پیاده‌سازی/اعتبارسنجی نشده |
| MT5 واقعی | `BLOCKED` | آزمون ترمینال/بروکر واقعی انجام نشده |
| T3 / order-flow / options | `DISABLED_DATA_UNAVAILABLE` | تا تأیید منبع/مجوز غیرفعال |
| Live execution | `BLOCKED` | خارج از Scope فعلی؛ مسیر سفارش واقعی نباید اضافه شود |

## Known Limitations & Risks

- Phase 0 همچنان `PARTIAL` است: Frontend lockfile/quality gates و PostgreSQL/Compose هدف تأیید نشده‌اند.
- Feature Matrix status موجود در کد را از وضعیت پذیرش Release تفکیک می‌کند؛ `WORKING` یک زیرقابلیت به معنی آماده‌بودن Release نیست.
- نیازمندی‌های اجرای Demo از نظر Scope در Release 1 دیده شده‌اند، اما implementation فقط در فاز اجرایی مستقل و بعد از Gateهای Validation/Paper مجاز است.
- کارایی عددی و KPIهای بازار تعریف نشده‌اند؛ هیچ ادعای سودآوری از این Phase صادر نمی‌شود.

## Next Phase

Phase 2 (UX/Design System) فقط پس از بسته‌شدن Gate فنی Phase 0 آغاز شود. در آن فاز ابتدا audit بصری کامپوننت‌های موجود و Prototype Dark/Light/RTL/Responsive تهیه می‌شود؛ عنوان‌های دامنه‌ای موجود بدون تصمیم مستند تغییر نخواهند کرد.
