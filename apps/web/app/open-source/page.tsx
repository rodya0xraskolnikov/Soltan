import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "مجوزهای متن‌باز | XAUUSD Quant Intelligence",
  description: "اعلان مجوز و انتساب وابستگی‌های متن‌باز",
};

export default function OpenSourceNoticesPage() {
  return (
    <main className="legal-page" dir="rtl">
      <Link className="legal-back" href="/">بازگشت به محیط پژوهش</Link>
      <p className="eyebrow">THIRD-PARTY SOFTWARE</p>
      <h1>مجوزها و انتساب نرم‌افزارهای متن‌باز</h1>
      <p>این برنامه از کتابخانهٔ Lightweight Charts برای نمایش نمودارهای مالی استفاده می‌کند. دادهٔ بازار از این کتابخانه دریافت نمی‌شود؛ منبع داده، زمان آن و کیفیت آن از Backend برنامه می‌آیند.</p>
      <section className="legal-card">
        <h2>Vazirmatn Variable</h2>
        <p>فونت رابط کاربری: Vazirmatn Variable، بسته‌بندی‌شده و میزبانی‌شده توسط خود برنامه.</p>
        <p>Copyright © 2015 Vazirmatn Project Authors — SIL Open Font License 1.1 (OFL-1.1).</p>
        <p><a href="https://github.com/rastikerdar/vazirmatn" target="_blank" rel="noreferrer">مخزن رسمی Vazirmatn</a></p>
        <p><a href="https://openfontlicense.org/" target="_blank" rel="noreferrer">متن مجوز OFL-1.1</a></p>
      </section>
      <section className="legal-card">
        <h2>TradingView Lightweight Charts™</h2>
        <p>TradingView Lightweight Charts™</p>
        <p>Copyright © 2025 TradingView, Inc.</p>
        <p><a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">وب‌سایت TradingView</a></p>
        <p>این وابستگی تحت مجوز Apache License 2.0 منتشر شده است. اعلان مجوز و متن مجوز در پیوندهای زیر در دسترس‌اند.</p>
        <p><a href="https://github.com/tradingview/lightweight-charts/blob/v5.2.1/LICENSE" target="_blank" rel="noreferrer">متن مجوز رسمی Lightweight Charts</a></p>
        <p><a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noreferrer">Apache License, Version 2.0</a></p>
        <p className="legal-muted">XAUUSD Quant Intelligence یک محصول مستقل است و وابستگی یا تأیید تجاری از سوی TradingView را ادعا نمی‌کند.</p>
      </section>
    </main>
  );
}
