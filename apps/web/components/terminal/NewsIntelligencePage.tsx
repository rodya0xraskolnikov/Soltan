"use client";

import { useMemo, useState, type ChangeEvent } from "react";

type NewsCategory = "ALL" | "CENTRAL_BANK" | "MACRO" | "GEOPOLITICS" | "COMMODITIES" | "RISK";
type ImpactLevel = "HIGH" | "MEDIUM" | "LOW";
type Bias = "BULLISH" | "BEARISH" | "NEUTRAL";
type Horizon = "30M" | "1H" | "4H" | "1D";

type NewsItem = {
  id: string;
  time: string;
  source: string;
  category: Exclude<NewsCategory, "ALL">;
  impact: ImpactLevel;
  bias: Bias;
  score: number;
  title: string;
  summary: string;
  assets: string[];
  evidence: string[];
  conflicts: string[];
};

type EconomicEvent = {
  time: string;
  region: string;
  event: string;
  importance: ImpactLevel;
  actual: string;
  forecast: string;
  previous: string;
};

const NEWS: NewsItem[] = [
  {
    id: "n-001", time: "21:32", source: "Reuters", category: "CENTRAL_BANK", impact: "HIGH", bias: "BULLISH", score: 86,
    title: "افزایش احتمال کاهش نرخ بهره توسط فدرال رزرو",
    summary: "بازارها احتمال کاهش نرخ بهره در نشست دسامبر را افزایش داده‌اند. در سناریوی نمونه، افت بازده واقعی می‌تواند از تقاضای طلا حمایت کند؛ تأیید آن به داده‌های رسمی وابسته است.",
    assets: ["XAUUSD", "DXY", "US10Y", "US02Y"],
    evidence: ["کاهش بازده واقعی در داده فرضی", "ضعف نسبی شاخص دلار در پنجره انتخابی", "افزایش تقاضای پوشش ریسک در سناریوی نمونه"],
    conflicts: ["عدم قطعیت در مسیر سیاست پولی", "ریسک بازگشت بازده اوراق", "نبود تأیید از جریان سفارش واقعی"],
  },
  {
    id: "n-002", time: "20:45", source: "Bloomberg", category: "MACRO", impact: "HIGH", bias: "BEARISH", score: 74,
    title: "داده‌های تورمی آمریکا کمتر از انتظار منتشر شد",
    summary: "شاخص قیمت مصرف‌کننده با رشد ۰٫۳ درصدی کمتر از پیش‌بینی بازار منتشر شد؛ اکنون واکنش بازده اوراق و شاخص دلار اهمیت دارد.",
    assets: ["XAUUSD", "DXY", "US10Y"],
    evidence: ["غافلگیری مثبت در شاخص قیمت فرضی", "افزایش بازده اسمی در نمونه", "تقویت کوتاه‌مدت دلار در سناریوی انتخابی"],
    conflicts: ["احتمال بازنگری داده قبلی", "ریسک واکنش معکوس پس از نوسان اولیه"],
  },
  {
    id: "n-003", time: "19:20", source: "AP", category: "GEOPOLITICS", impact: "MEDIUM", bias: "BULLISH", score: 63,
    title: "تنش‌های ژئوپلیتیک در خاورمیانه تشدید شد",
    summary: "گزارش‌ها از افزایش تنش‌ها و تقاضای پوشش ریسک حکایت دارند؛ پایداری اثر باید با واکنش بازار تأیید شود.",
    assets: ["XAUUSD", "WTI", "USDJPY"],
    evidence: ["افزایش شاخص ریسک در داده ساختگی", "رشد نوسان ضمنی در سناریوی نمونه"],
    conflicts: ["ابهام در تداوم رویداد", "امکان کاهش سریع صرف ریسک"],
  },
  {
    id: "n-004", time: "18:17", source: "CNBC", category: "COMMODITIES", impact: "MEDIUM", bias: "NEUTRAL", score: 48,
    title: "افزایش تقاضا برای طلا در بازار جهانی",
    summary: "سرمایه‌گذاران در واکنش به عدم قطعیت اقتصادی، تقاضای پوشش ریسک خود را افزایش داده‌اند.",
    assets: ["XAUUSD", "XAGUSD", "GLD"],
    evidence: ["تغییر محدود جریان صندوق در داده نمایشی"],
    conflicts: ["نبود گزارش رسمی تأییدشده", "ناسازگاری احتمالی افق زمانی"],
  },
  {
    id: "n-005", time: "17:50", source: "FXStreet", category: "RISK", impact: "LOW", bias: "BEARISH", score: 39,
    title: "شاخص دلار آمریکا در محدوده ۱۰۴ تثبیت شد",
    summary: "شاخص دلار پس از رشد اخیر در محدوده فعلی نوسان می‌کند؛ تغییر مسیر آن می‌تواند بر قیمت طلا اثر بگذارد.",
    assets: ["DXY", "XAUUSD", "EURUSD"],
    evidence: ["مقاومت تکنیکال در سری ساختگی"],
    conflicts: ["همبستگی متغیر در رژیم‌های مختلف", "تأثیر هم‌زمان بازده اوراق"],
  },
];

const EVENTS: EconomicEvent[] = [
  { time: "22:00", region: "US", event: "شاخص CPI ماهانه آمریکا", importance: "HIGH", actual: "0.3%", forecast: "0.2%", previous: "0.3%" },
  { time: "23:30", region: "US", event: "صورت‌جلسه FOMC", importance: "MEDIUM", actual: "—", forecast: "—", previous: "—" },
  { time: "01:00", region: "US", event: "مدعیان بیکاری آمریکا", importance: "MEDIUM", actual: "220K", forecast: "218K", previous: "214K" },
  { time: "13:30", region: "US", event: "گزارش بودجه آمریکا", importance: "LOW", actual: "—", forecast: "—", previous: "—" },
];

const CATEGORY_LABELS: Record<NewsCategory, string> = {
  ALL: "همه اخبار", CENTRAL_BANK: "بانک مرکزی", MACRO: "اقتصادی", GEOPOLITICS: "ژئوپلیتیک", COMMODITIES: "کالاها", RISK: "ریسک بازار",
};
const IMPACT_LABELS: Record<ImpactLevel, string> = { HIGH: "بسیار مهم", MEDIUM: "متوسط", LOW: "کم" };
const HORIZON_LABELS: Record<Horizon, string> = { "30M": "۳۰ دقیقه", "1H": "۱ ساعت", "4H": "۴ ساعت", "1D": "۱ روز" };

const REACTION: Record<Horizon, number[]> = {
  "30M": [4007, 4010, 4008, 4012, 4015, 4011, 4017, 4014, 4019, 4016, 4013, 4017, 4014, 4012, 4015, 4011, 4014, 4012.3],
  "1H": [4002, 4005, 4004, 4008, 4010, 4007, 4013, 4011, 4016, 4013, 4019, 4016, 4013, 4017, 4014, 4011, 4014, 4012.3],
  "4H": [3998, 4002, 4000, 4006, 4010, 4007, 4013, 4009, 4016, 4012, 4020, 4016, 4023, 4018, 4014, 4009, 4016, 4012.3],
  "1D": [3986, 3993, 3990, 4001, 3997, 4008, 4005, 4014, 4009, 4020, 4015, 4027, 4021, 4030, 4022, 4015, 4020, 4012.3],
};

function NewsIcon({ name, size = 18 }: { name: "news" | "filter" | "search" | "calendar" | "chart" | "spark" | "link" | "clock" | "arrow" | "external" | "download" | "globe" | "settings"; size?: number }) {
  const paths: Record<typeof name, string> = {
    news: "M4 4h16v16H4z M8 8h8M8 12h8M8 16h5",
    filter: "M4 5h16l-6 7v6l-4 2v-8z",
    search: "M10.8 18a7.2 7.2 0 1 0 0-14.4 7.2 7.2 0 0 0 0 14.4z M16 16l5 5",
    calendar: "M4 5h16v15H4z M8 3v4m8-4v4M4 9h16",
    chart: "M4 19V5m0 14h17M7 15l4-4 3 2 6-7",
    spark: "m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7z M19 16v5m-2.5-2.5h5",
    link: "M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1 M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    external: "M14 4h6v6m-1-5-9 9 M18 13v6H5V6h6",
    download: "M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2",
    globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2 12h20 M12 2a15 15 0 0 1 0 20 M12 2a15 15 0 0 0 0 20",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function impactClass(impact: ImpactLevel): string {
  return impact === "HIGH" ? "is-high" : impact === "MEDIUM" ? "is-medium" : "is-low";
}

function biasLabel(bias: Bias): string {
  return bias === "BULLISH" ? "مثبت برای طلا" : bias === "BEARISH" ? "منفی برای طلا" : "خنثی";
}

function sourceMonogram(source: string): string {
  const marks: Record<string, string> = { Reuters: "◉", Bloomberg: "B", AP: "AP", CNBC: "●", FXStreet: "FX" };
  return marks[source] ?? source.slice(0, 2).toUpperCase();
}

function MiniSparkline({ values, variant = "cyan" }: { values: number[]; variant?: "cyan" | "purple" | "green" }) {
  const min = Math.min(...values);
  const range = Math.max(1, Math.max(...values) - min);
  const bars = values.map((value, index) => ({
    x: 2 + index * (96 / values.length),
    y: 34 - ((value - min) / range) * 27,
    height: 34 - (34 - ((value - min) / range) * 27),
  }));
  return (
    <svg className={`news-mini-spark news-mini-spark--${variant}`} viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={`news-spark-${variant}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".95"/><stop offset="1" stopColor="currentColor" stopOpacity=".32"/></linearGradient></defs>
      {bars.map((bar, index) => <rect key={`${variant}-${index}`} x={bar.x} y={bar.y} width="6.2" height={Math.max(3, bar.height)} rx=".8" fill={`url(#news-spark-${variant})`} />)}
    </svg>
  );
}

function ReactionChart({ horizon }: { horizon: Horizon }) {
  const values = REACTION[horizon];
  const min = Math.floor((Math.min(...values) - 3) / 5) * 5;
  const max = Math.ceil((Math.max(...values) + 3) / 5) * 5;
  const y = (value: number) => 278 - ((value - min) / (max - min)) * 218;
  const x = (index: number) => 25 + (index / Math.max(1, values.length - 1)) * 220;
  const eventIndex = Math.floor(values.length * 0.48);
  const currentPrice = values[values.length - 1];
  const ticks = Array.from({ length: 5 }, (_, index) => min + ((max - min) * index) / 4);
  const candles = values.map((close, index) => {
    const open = index === 0 ? close - 1.1 : values[index - 1];
    const high = Math.max(open, close) + 0.75 + (index % 3) * 0.18;
    const low = Math.min(open, close) - 0.65 - (index % 4) * 0.15;
    const isUp = close >= open;
    return {
      x: x(index), highY: y(high), lowY: y(low),
      bodyY: Math.min(y(open), y(close)),
      bodyHeight: Math.max(3, Math.abs(y(open) - y(close))), isUp,
    };
  });
  const priceLabel = currentPrice.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <svg className="news-reaction-chart" viewBox="0 0 300 330" role="img" aria-label={`نمودار کندلی واکنش نمایشی قیمت طلا در بازه ${HORIZON_LABELS[horizon]}`}>
      {ticks.map((tick) => <g key={tick}>
        <line x1="20" x2="252" y1={y(tick)} y2={y(tick)} className="news-chart-grid" />
        <text x="297" y={y(tick) + 3} textAnchor="end" className="news-chart-label">{tick.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</text>
      </g>)}
      <line x1={x(eventIndex)} x2={x(eventIndex)} y1="30" y2="286" className="news-event-marker" />
      <rect x={x(eventIndex) - 43} y="12" width="86" height="22" rx="7" className="news-event-pill" />
      <text x={x(eventIndex)} y="27" textAnchor="middle" className="news-event-pill-text">خبر منتشرشد</text>
      {candles.map((candle, index) => <g key={`reaction-candle-${index}`}>
        <line x1={candle.x} x2={candle.x} y1={candle.highY} y2={candle.lowY} className={`news-candle-wick ${candle.isUp ? "is-up" : "is-down"}`} />
        <rect x={candle.x - 4.2} y={candle.bodyY} width="8.4" height={candle.bodyHeight} rx="1.5" className={`news-candle-body ${candle.isUp ? "is-up" : "is-down"}`} />
      </g>)}
      <line x1="20" x2="252" y1={y(currentPrice)} y2={y(currentPrice)} className="news-price-line" strokeDasharray="5 4" />
      <rect x="247" y={y(currentPrice) - 10} width="51" height="20" rx="5" className="news-current-price-pill" />
      <text x="272" y={y(currentPrice) + 4} textAnchor="middle" className="news-current-price-text">{priceLabel}</text>
      <text x="24" y="316" className="news-chart-label">۲۱:۰۰</text>
      <text x={x(eventIndex)} y="316" textAnchor="middle" className="news-chart-label">۲۱:۳۰</text>
      <text x="252" y="316" textAnchor="end" className="news-chart-label">۲۱:۴۵</text>
    </svg>
  );
}

function SentimentTrend() {
  const positive = "M42 99 L76 88 L110 94 L144 68 L178 60 L212 79 L246 44 L280 54 L314 34 L348 56 L382 26 L416 39 L448 18";
  const negative = "M42 112 L76 108 L110 116 L144 98 L178 103 L212 91 L246 112 L280 105 L314 119 L348 100 L382 114 L416 106 L448 124";
  return <svg className="news-sentiment-chart" viewBox="0 0 480 150" role="img" aria-label="روند نمایشی احساسات مثبت و منفی خبر"><defs><linearGradient id="newsSentimentFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22d3ee" stopOpacity=".28"/><stop offset="1" stopColor="#22d3ee" stopOpacity="0"/></linearGradient></defs>{[25, 65, 105].map((line) => <line key={line} x1="42" x2="458" y1={line} y2={line} className="news-chart-grid"/>)}<text x="5" y="28" className="news-chart-label">۱۰۰٪</text><text x="12" y="68" className="news-chart-label">۵۰٪</text><text x="26" y="108" className="news-chart-label">۰٪</text><path d={`${positive} L448 132 L42 132Z`} fill="url(#newsSentimentFill)"/><polyline points={positive.replaceAll("M", "").replaceAll("L", "")} className="news-sentiment-line" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/><polyline points={negative.replaceAll("M", "").replaceAll("L", "")} className="news-sentiment-line is-negative" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><rect x="405" y="11" width="48" height="25" rx="7" className="news-sentiment-callout"/><text x="429" y="28" textAnchor="middle" className="news-sentiment-callout-text">۶۴٪</text><text x="42" y="146" className="news-chart-label">۱۲:۰۰</text><text x="245" y="146" textAnchor="middle" className="news-chart-label">۱۶:۰۰</text><text x="458" y="146" textAnchor="end" className="news-chart-label">۲۱:۰۰</text></svg>;
}

function HistoricalImpact() {
  const bars = [34, 48, 28, 71, 56, 85, 44, 64, 31, 76, 52, 91, 43, 68, 57, 79];
  return <div className="news-impact-chart-wrap" aria-label="توزیع نمایشی اثر اخبار در تاریخچه"><div className="news-impact-axis"><span>۲٫۰</span><span>۱٫۰</span><span>۰</span></div><div className="news-impact-chart"><div className="news-impact-bars">{bars.map((height, index) => <div className={`news-impact-bar ${index % 3 === 1 ? "is-negative" : "is-positive"}`} key={index} style={{ height: `${height}%` }} title={`نمونه ${index + 1}: ${height}`}/>)}</div><div className="news-impact-x-axis"><span>۱D</span><span>۱W</span><span>۱M</span></div></div></div>;
}

export function NewsIntelligencePage() {
  const [category, setCategory] = useState<NewsCategory>("ALL");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(NEWS[0].id);
  const [horizon, setHorizon] = useState<Horizon>("1H");
  const [highImpactOnly, setHighImpactOnly] = useState(false);
  const [showEconomicEvents, setShowEconomicEvents] = useState(true);
  const [showMacroOnly, setShowMacroOnly] = useState(false);
  const [toast, setToast] = useState("");

  const filteredNews = useMemo(() => NEWS.filter((item) => {
    const categoryMatch = category === "ALL" || item.category === category;
    const searchMatch = `${item.title} ${item.summary} ${item.source} ${item.assets.join(" ")}`.toLocaleLowerCase("fa").includes(search.trim().toLocaleLowerCase("fa"));
    const impactMatch = !highImpactOnly || item.impact === "HIGH";
    const macroMatch = !showMacroOnly || item.category === "MACRO" || item.category === "CENTRAL_BANK";
    return categoryMatch && searchMatch && impactMatch && macroMatch;
  }), [category, search, highImpactOnly, showMacroOnly]);

  const selectedNews = NEWS.find((item) => item.id === selectedId) ?? NEWS[0];

  function exportNews(): void {
    const rows = [
      ["time", "source", "category", "impact", "bias", "score", "title"],
      ...filteredNews.map((item) => [item.time, item.source, item.category, item.impact, item.bias, String(item.score), item.title]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quantumtrade-news-demo.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setToast("خروجی CSV اخبار نمایشی آماده شد.");
  }

  function handleSearch(event: ChangeEvent<HTMLInputElement>): void {
    setSearch(event.target.value);
  }

  return (
    <section className="news-intelligence-page" aria-label="هوش خبری و تحلیل تأثیر اخبار" dir="rtl">
      <nav className="news-module-nav" aria-label="ابزارهای هوش خبری">
        <button type="button" className="is-primary" aria-expanded={searchOpen} onClick={() => setSearchOpen((value) => !value)}><span>＋</span> فیلتر جدید</button>
        <button type="button" onClick={() => setToast("تنظیمات نمایش خبر در نسخه نمایشی آماده است.")}><NewsIcon name="settings" size={15}/> تنظیمات</button>
        <button type="button" className="is-active"><NewsIcon name="news" size={15}/> اخبار اقتصادی</button>
        <button type="button" onClick={() => setToast("تحلیل جذابیت و احساسات در پنل‌های تحلیلی پایین صفحه قرار دارد.")}>تحلیل جذابیت</button>
        <button type="button" onClick={() => setHighImpactOnly((value) => !value)}>مدیریت ریسک</button>
        <button type="button" onClick={() => setToast("Delta و CVD در ماژول Order Flow بررسی می‌شوند.")}>Delta و CVD <NewsIcon name="chart" size={14}/></button>
        <button type="button" onClick={exportNews}><NewsIcon name="download" size={14}/> تنظیمات پیشرفته</button>
        {searchOpen ? <label className="news-search"><NewsIcon name="search" size={15}/><input aria-label="جست‌وجوی اخبار" placeholder="جست‌وجوی خبر..." value={search} onChange={handleSearch}/></label> : null}
      </nav>
      <div className="news-kpi-grid">
        <article className="news-kpi-card"><div className="news-kpi-icon is-cyan"><NewsIcon name="news" size={21}/></div><div className="news-kpi-copy"><span>تعداد اخبار مهم امروز</span><strong>۴۷</strong><small className="is-positive">▲ ۱۲٫۶٪ <em>نسبت به بازه قبل</em></small></div><MiniSparkline values={[4, 5, 4, 8, 7, 10, 9, 13, 11, 15]} /></article>
        <article className="news-kpi-card"><div className="news-kpi-icon is-purple"><NewsIcon name="spark" size={21}/></div><div className="news-kpi-copy"><span>رویدادهای با تأثیر بالا</span><strong>۸</strong><small className="is-positive">▲ ۳۳٪ <em>در نمونه امروز</em></small></div><MiniSparkline values={[3, 4, 4, 6, 5, 7, 8, 7, 10, 12]} variant="purple"/></article>
        <article className="news-kpi-card"><div className="news-kpi-icon is-green"><svg className="news-sentiment-glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.2 2 3.5 2 3.5-2 3.5-2M9 9.5h.01M15 9.5h.01"/></svg></div><div className="news-kpi-copy"><span>احساسات تجمیعی بازار</span><strong>۶۴٪</strong><small className="is-positive">مثبت <em>در داده نمایشی</em></small></div><div className="news-donut"><span>۶۴</span></div></article>
        <article className="news-kpi-card"><div className="news-kpi-icon is-blue"><NewsIcon name="chart" size={21}/></div><div className="news-kpi-copy"><span>میانگین تأثیر بازار</span><strong>بالا</strong><small className="is-cyan-text">۶٫۸ از ۱۰</small></div><MiniSparkline values={[2, 3, 5, 4, 7, 8, 6, 9, 10, 12]} variant="green"/></article>
      </div>

      <div className="news-workspace-grid">
        <div className="news-left-workspace">
      <div className="news-category-row" role="tablist" aria-label="دسته‌بندی اخبار">
        <button type="button" role="tab" aria-selected={category === "ALL"} className={category === "ALL" ? "is-active" : ""} onClick={() => setCategory("ALL")}>همه اخبار <span>۲۴۷</span></button>
        <button type="button" className={`news-category-filter ${highImpactOnly ? "is-active" : ""}`} onClick={() => setHighImpactOnly((value) => !value)} aria-pressed={highImpactOnly}>با اهمیت بالا <span>۶۸</span></button>
        {(["MACRO", "CENTRAL_BANK", "GEOPOLITICS", "COMMODITIES", "RISK"] as NewsCategory[]).map((key) => <button type="button" key={key} role="tab" aria-selected={category === key} className={category === key ? "is-active" : ""} onClick={() => setCategory(key)}>{CATEGORY_LABELS[key]}<span>{key === "CENTRAL_BANK" ? "۲۳" : key === "MACRO" ? "۴۲" : key === "GEOPOLITICS" ? "۱۸" : key === "COMMODITIES" ? "۲۷" : "۱۴"}</span></button>)}
        <button type="button" className={`news-category-filter ${showMacroOnly ? "is-active" : ""}`} onClick={() => setShowMacroOnly((value) => !value)} aria-pressed={showMacroOnly}><NewsIcon name="filter" size={15}/></button>
      </div>

          <div className="news-left-panels">
        <section className="news-feed-panel news-glass-panel">
          <div className="news-feed-list">
            {filteredNews.length ? filteredNews.map((item) => <button type="button" className={`news-feed-item ${selectedId === item.id ? "is-selected" : ""}`} key={item.id} onClick={() => setSelectedId(item.id)} aria-pressed={selectedId === item.id}>
              <div className="news-feed-meta"><span className={`news-impact-badge ${impactClass(item.impact)}`}>{IMPACT_LABELS[item.impact]}</span><time>{item.time}</time><span className="news-source-label">{item.source}</span><span className={`news-source-logo is-${item.source.toLowerCase()}`} aria-hidden="true">{sourceMonogram(item.source)}</span></div>
              <strong>{item.title}</strong><p>{item.summary}</p>
              <div className="news-feed-footer"><span className={`news-bias-label is-${item.bias.toLowerCase()}`}>{biasLabel(item.bias)}</span><span>امتیاز اثر <b>{item.score}</b>/۱۰۰</span><span>{item.assets.slice(0, 3).join(" · ")}</span></div>
            </button>) : <div className="news-empty-state"><NewsIcon name="search" size={25}/><strong>خبری مطابق فیلترها پیدا نشد</strong><span>عبارت جست‌وجو یا دسته‌بندی را تغییر دهید.</span></div>}
          </div>
        </section>

        <section className="news-detail-panel news-glass-panel" aria-live="polite">
          <div className="news-detail-scroll">
            <div className="news-detail-source"><span className={`news-impact-badge ${impactClass(selectedNews.impact)}`}>{IMPACT_LABELS[selectedNews.impact]}</span><span>{selectedNews.time} · {selectedNews.source}</span><span className={`news-source-logo is-${selectedNews.source.toLowerCase()}`} aria-hidden="true">{sourceMonogram(selectedNews.source)}</span><span className="news-source-dot"/></div>
            <h3>{selectedNews.title}</h3>
            <p className="news-detail-summary">{selectedNews.summary}</p>
            <div className="news-assets-row"><span>دارایی‌های مرتبط</span>{selectedNews.assets.map((asset) => <span className="news-asset-chip" key={asset}>{asset}</span>)}</div>
            <div className="news-ai-analysis">
              <div className="news-ai-heading"><span className="news-ai-symbol"><NewsIcon name="spark" size={15}/></span><strong>تحلیل هوشمند سناریو</strong><span>DEMO</span></div>
              <div className="news-ai-columns">
                <div className="news-ai-column is-bullish"><b>شواهد حمایتی</b>{selectedNews.evidence.map((item) => <span key={item}>✓ {item}</span>)}</div>
                <div className="news-ai-column is-bearish"><b>ریسک‌ها و تعارض‌ها</b>{selectedNews.conflicts.map((item) => <span key={item}>! {item}</span>)}</div>
              </div>
              <div className="news-ai-score"><div><span>جهت غالب سناریوی نمایشی</span><strong className={`is-${selectedNews.bias.toLowerCase()}`}>{biasLabel(selectedNews.bias)}</strong></div><div className="news-score-track"><i style={{ width: `${selectedNews.score}%` }}/></div><b>{selectedNews.score}%</b></div>
              <div className="news-ai-verdict"><span>جمع‌بندی سناریو</span><strong>{selectedNews.bias === "BULLISH" ? "احتمال تداوم رشد کوتاه‌مدت طلا بالا ارزیابی می‌شود." : selectedNews.bias === "BEARISH" ? "ریسک فشار نزولی بر طلا در سناریوی نمونه افزایش یافته است." : "سیگنال جهت‌دار معناداری در سناریوی نمونه دیده نمی‌شود."}</strong><button type="button" onClick={() => setToast("خبر منتخب برای بررسی روی نمودار علامت‌گذاری شد.")} aria-label="علامت‌گذاری خبر روی نمودار"><NewsIcon name="arrow" size={14}/></button></div>
              <p className="news-disclaimer">این تحلیل نمایشی است؛ توصیه معاملاتی، پیش‌بینی قطعی یا تحلیل خبر واقعی محسوب نمی‌شود.</p>
            </div>
          </div>
        </section>

          </div>
        </div>
        <div className="news-right-workspace">
        <section className="news-reaction-panel news-glass-panel">
          <div className="news-panel-heading"><div><span className="news-panel-accent is-cyan"/><h2>واکنش قیمت به خبر</h2><small>XAUUSD · رفتار پس از انتشار</small></div><span className="news-live-label"><i/> نمونه تاریخی</span></div>
          <div className="news-horizon-tabs" role="tablist" aria-label="بازه واکنش قیمت">{(Object.keys(HORIZON_LABELS) as Horizon[]).map((key) => <button type="button" key={key} role="tab" aria-selected={horizon === key} className={horizon === key ? "is-active" : ""} onClick={() => setHorizon(key)}>{HORIZON_LABELS[key]}</button>)}</div>
          <ReactionChart horizon={horizon}/>
          <div className="news-reaction-footer"><span>۳۰ دقیقه پس از خبر</span><strong className={selectedNews.bias === "BEARISH" ? "is-negative" : "is-positive"}>{selectedNews.bias === "BEARISH" ? "−۰٫۱۸٪" : selectedNews.bias === "BULLISH" ? "+۰٫۲۱٪" : "+۰٫۰۲٪"}</strong><span>تغییر فرضی</span></div>
          <div className="news-reaction-note">نمودار واکنش از سری ساختگی استفاده می‌کند و به داده تاریخی واقعی متصل نیست.</div>
        </section>

        <section className="news-calendar-panel news-glass-panel">
          <div className="news-panel-heading"><div><span className="news-panel-accent is-amber"/><h2>تقویم اقتصادی</h2><small>رویدادهای پیرامونی بازار</small></div><button type="button" className={`news-icon-toggle ${showEconomicEvents ? "is-active" : ""}`} aria-label="نمایش یا مخفی‌سازی رویدادها" aria-pressed={showEconomicEvents} onClick={() => setShowEconomicEvents((value) => !value)}><NewsIcon name="calendar" size={16}/></button></div>
          {showEconomicEvents ? <div className="news-calendar-list"><div className="news-calendar-table-head"><span>زمان / رویداد</span><span>قبلی</span><span>پیش‌بینی</span><span>Actual</span></div>{EVENTS.map((event) => <div className="news-calendar-item" key={`${event.time}-${event.event}`}><div className="news-calendar-event"><time>{event.time}</time><span className="news-region-pill">{event.region}</span><div><strong>{event.event}</strong><small className={`news-event-impact ${impactClass(event.importance)}`}>{IMPACT_LABELS[event.importance]}</small></div></div><span className="news-event-value">{event.previous}</span><span className="news-event-value">{event.forecast}</span><span className="news-event-value">{event.actual}</span></div>)}</div> : <div className="news-empty-calendar">نمایش رویدادهای تقویم غیرفعال است.</div>}
          <button type="button" className="news-calendar-more" onClick={() => setToast("تقویم کامل در مرحله ماژول Economic Calendar ساخته می‌شود.")}>مشاهده تقویم کامل <NewsIcon name="arrow" size={14}/></button>
        </section>
        </div>
      </div>

      <div className="news-analytics-grid">
        <section className="news-analytics-panel news-glass-panel"><div className="news-panel-heading"><div><span className="news-panel-accent is-cyan"/><h2>روند احساسات خبری</h2><small>ترکیب سیگنال‌های مثبت و منفی</small></div><span className="news-chart-stat is-positive">۶۴٪ مثبت</span></div><SentimentTrend/><div className="news-legend"><span><i className="is-cyan"/> مثبت</span><span><i className="is-purple"/> منفی</span><span><i className="is-muted"/> خنثی</span></div></section>
        <section className="news-analytics-panel news-glass-panel"><div className="news-panel-heading"><div><span className="news-panel-accent is-purple"/><h2>تأثیر تاریخی اخبار</h2><small>شدت واکنش نرمال‌شده · داده نمونه</small></div><span className="news-chart-stat">۱۴ رویداد</span></div><HistoricalImpact/><div className="news-legend"><span><i className="is-green"/> واکنش مثبت</span><span><i className="is-red"/> واکنش منفی</span></div></section>
        <section className="news-analytics-panel news-glass-panel news-correlation-panel"><div className="news-panel-heading"><div><span className="news-panel-accent is-blue"/><h2>همبستگی دارایی‌ها</h2><small>پنجره آماری نمایشی</small></div><span className="news-chart-stat">۲۰ روز</span></div><table className="news-correlation-table"><thead><tr><th></th><th>XAUUSD</th><th>DXY</th><th>US10Y</th><th>XAGUSD</th></tr></thead><tbody><tr><th>XAUUSD</th><td className="is-diagonal">1.00</td><td className="is-negative">−0.72</td><td className="is-negative">−0.65</td><td className="is-positive">0.82</td></tr><tr><th>DXY</th><td className="is-negative">−0.72</td><td className="is-diagonal">1.00</td><td className="is-positive">0.79</td><td className="is-negative">−0.58</td></tr><tr><th>US10Y</th><td className="is-negative">−0.65</td><td className="is-positive">0.79</td><td className="is-diagonal">1.00</td><td className="is-negative">−0.51</td></tr><tr><th>XAGUSD</th><td className="is-positive">0.82</td><td className="is-negative">−0.58</td><td className="is-negative">−0.51</td><td className="is-diagonal">1.00</td></tr></tbody></table><p className="news-correlation-note">همبستگی تاریخی به‌تنهایی رابطه علّی را اثبات نمی‌کند.</p></section>
        <section className="news-analytics-panel news-glass-panel news-sources-panel"><div className="news-panel-heading"><div><span className="news-panel-accent is-amber"/><h2>ترکیب منابع خبری</h2><small>سهم منابع در Fixture فعلی</small></div><span className="news-chart-stat">۴ منبع</span></div>{[{name:"Reuters",value:34,color:"green"},{name:"Bloomberg",value:28,color:"amber"},{name:"CNBC",value:22,color:"purple"},{name:"Others",value:16,color:"magenta"}].map((source) => <div className="news-source-share" key={source.name}><span>{source.name}</span><div><i className={`is-${source.color}`} style={{ width: `${source.value}%` }}/></div><b>{source.value}%</b></div>)}<div className="news-source-foot"><NewsIcon name="globe" size={14}/> منبع زنده متصل نیست</div></section>
      </div>

      {toast ? <div className="news-toast" role="status"><span>{toast}</span><button type="button" aria-label="بستن پیام" onClick={() => setToast("")}>×</button></div> : null}
      <footer className="news-data-footer"><span className="news-demo-tag">DEMO / SYNTHETIC DATA</span><span>منبع خبری: Fixture محلی · آخرین بروزرسانی: نمونه</span><span>QuantumTrade · News Intelligence</span></footer>
    </section>
  );
}
