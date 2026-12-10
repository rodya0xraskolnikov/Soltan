# QuantumTrade — هماهنگ‌سازی تم شیشه‌ای تب‌ها

## هدف
یکپارچه‌سازی زبان بصری تمام صفحات پیاده‌سازی‌شده با تم مرجع QuantumTrade: Obsidian Navy، شیشه دودی، Emerald برای وضعیت مثبت، Red برای وضعیت منفی، Cyan برای داده/ابزار و Champagne Gold برای انتخاب‌ها و اقدام اصلی.

## صفحات پوشش‌داده‌شده
- Live Trading
- Market Analysis
- ICT Analysis
- Price Action
- Volume Profile
- Footprint
- Liquidity Heatmap
- News Intelligence

صفحات مذکور همچنان کامپوننت‌ها، محاسبات، نمودارها و state مستقل خود را حفظ می‌کنند. فایل `TerminalGlassTheme.css` فقط لایه نمایش مشترک است و بعد از stylesheetهای اختصاصی در `app/layout.tsx` وارد می‌شود.

## اصول بصری مشترک
- سطوح چندلایه با transparency واقعی، `backdrop-filter` و saturation کنترل‌شده
- لبه روشن داخلی در بالا، مرز blue-gray کم‌کنتراست و shadow چندلایه
- شعاع کارت ۱۲px و کنترل ۸px؛ پنل‌های بزرگ با سطح تیره‌تر از کارت‌های فرعی
- کنترل فعال با Champagne Gold؛ وضعیت مثبت با Emerald؛ منفی با muted red؛ Cyan برای ابزار/داده
- سطح نمودار عمداً تیره‌تر و opaqueتر از پنل‌های اطراف می‌ماند تا خوانایی grid، candle و ladder حفظ شود
- RTL برای کنترل‌ها و برچسب‌های فارسی؛ LTR و tabular numerals برای قیمت و داده مالی
- reduced-motion و focus-visible حفظ شده‌اند

## محدوده تغییر
هیچ الگوریتم، داده، قرارداد API، منطق تحلیل، رویداد یا رفتار state دستکاری نشده است. فقط tokenها و skinهای CSS، پس‌زمینه پنل‌ها، ظاهر کنترل‌های انتخاب‌شده، فیلدها، جدول‌ها و اسکرول‌بارها یکپارچه شده‌اند.

## اعتبارسنجی
- `check_terminal_glass_theme.py`: حضور ۸ صفحه و ترتیب import را کنترل می‌کند.
- تست‌های موجود Python در `scripts/quality`: اجرا شده‌اند.
- Smoke test های Footprint، Liquidity Heatmap، Price Action و Volume Profile: موفق.
- News Intelligence smoke به‌دلیل فایل preview غایب در سورس پایه (`docs/preview/news-intelligence-browser-preview.html`) fail می‌شود؛ این خطا مربوط به asset مفقود قبلی است، نه تغییر تم.
- ICT runtime smoke برای compile به `apps/web/lib/api-schema.d.ts` تولیدشده نیاز دارد؛ این فایل در بسته موجود نیست و تولید آن نیازمند اجرای `contracts:generate` پس از نصب وابستگی‌هاست.
- نصب npm و Build کامل Next.js در این محیط انجام نشده است؛ رندر کامل React در مرورگر و pixel-diff واقعی هنوز تأیید نشده است.
