# UX / Design System

## Visual direction

Institutional Trading Workbench؛ تمرکز بر نمودار/داده، تراکم کنترل‌شده، کنتراست خوانا و وضعیت صریح. رابط فارسی RTL است؛ نماد، timestamp و شناسه‌های فنی در نواحی LTR نمایش داده می‌شوند.

## وضعیت فعلی

- Dark visual system؛ shell، sidebar، source/data status، import panel، strategy/execution form و backtest report.
- chart using Lightweight Charts client-side.
- responsive breakpoints، focus rings و reduced-motion styles.
- وضعیت‌های واقعی موجود: empty/loading/error و label برای synthetic/disabled capabilities.

## معیارهای لازم قبل از پذیرش

- اجرای Next lint/typecheck/build (در محیط سازنده به علت npm DNS انجام نشد).
- بررسی بصری واقعی در Chrome/Firefox و موبایل؛ این تست انجام نشده.
- بررسی contrast با ابزار، keyboard-only flows، screen-reader semantics و reduced-motion.
- توجه به notice/attribution مورد نیاز Lightweight Charts و مجوز dependencyها.
- حذف هر کنترلی که رفتار واقعی ندارد یا تبدیل صریح آن به status غیرفعال/roadmap.

## Typography contract

- The global UI typeface is **Vazirmatn Variable** supplied by the pinned `@fontsource-variable/vazirmatn` `5.3.0` package. It is bundled with the app rather than requested from Google Fonts at runtime.
- Root layout loads the font once; CSS exposes `--font-ui` and Tailwind's `--font-sans` token so native elements and Tailwind utility classes use the same family.
- Lightweight Charts receives the same explicit family because chart labels are rendered on canvas.
- `code` and technical code blocks retain a monospace face by design; technical identifiers remain legible, while all ordinary UI copy, labels, inputs, tables, badges and chart labels use Vazirmatn.
- The font is distributed under SIL Open Font License 1.1; acknowledgements are shown at `/open-source` and recorded in `apps/web/THIRD_PARTY_NOTICES.md`.
