"use client";

import { useState } from "react";

const CALENDAR_URL = "https://www.forexfactory.com/calendar?embed=true";

export function ForexFactoryCalendar() {
  const [hasFrameError, setHasFrameError] = useState(false);

  return (
    <section className="panel news-panel" id="economic-calendar" aria-labelledby="economic-calendar-title">
      <div className="news-panel-header">
        <div>
          <span className="eyebrow">MACRO EVENTS · EXTERNAL SOURCE</span>
          <h2 id="economic-calendar-title">تقویم اقتصادی Forex Factory</h2>
          <p>نمایش صفحه رسمی درون‌برنامه‌ای به سیاست فریم و تنظیمات مرورگر منبع وابسته است؛ ساعت، فیلتر ارز و سطح اثرگذاری را در خود Forex Factory تنظیم کنید.</p>
        </div>
        <a className="button button-secondary" href="https://www.forexfactory.com/calendar" target="_blank" rel="noreferrer">
          بازکردن در Forex Factory ↗
        </a>
      </div>
      {hasFrameError ? (
        <div className="news-frame-fallback">
          <strong>نمایش درون‌برنامه‌ای توسط منبع مسدود شده است.</strong>
          <p>برای مشاهده تقویم و فیلتر رویدادها، از لینک رسمی بالا استفاده کنید.</p>
        </div>
      ) : (
        <iframe
          className="forex-factory-frame"
          src={CALENDAR_URL}
          title="Forex Factory Economic Calendar"
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          onError={() => setHasFrameError(true)}
        />
      )}
      <div className="news-panel-disclaimer">
        <span>منبع: Forex Factory / Fair Economy, Inc.</span>
        <span>برنامه تقویم را Scrape، ذخیره یا بازنشر نمی‌کند. ورود ماشینی رویدادها به Strategy/Risk Filter تا اخذ مجوز کتبی Forex Factory غیرفعال است. اگر فریم مسدود شد، لینک رسمی را باز کنید.</span>
      </div>
    </section>
  );
}
