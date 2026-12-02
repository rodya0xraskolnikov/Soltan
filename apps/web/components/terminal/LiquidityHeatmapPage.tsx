"use client";

import { useMemo, useState, type ChangeEvent } from "react";

type HeatLayer = "bid" | "ask" | "walls" | "clusters" | "updates" | "executions" | "largeTrades" | "iceberg" | "spoofing";
type HeatMode = "combined" | "bid" | "ask";
type EventKind = "ADD" | "MODIFY" | "CANCEL" | "EXECUTE";

type BookEvent = { time: string; price: string; size: string; kind: EventKind; side: "BID" | "ASK"; note: string };

type HeatRow = { price: string; bid: number[]; ask: number[]; bidTotal: number; askTotal: number };

const TIMES = ["19:00", "19:15", "19:30", "19:45", "20:00", "20:15", "20:30", "20:45", "21:00", "21:15", "21:30", "21:45", "22:00", "22:15", "22:30", "22:45"];
const DEPTH_ROWS = [
  { price: "4,013.50", bid: "4.1K", ask: "6.1K", imbalance: 0.68 },
  { price: "4,013.25", bid: "5.3K", ask: "5.7K", imbalance: 0.93 },
  { price: "4,013.00", bid: "6.2K", ask: "5.2K", imbalance: 1.19 },
  { price: "4,012.75", bid: "7.5K", ask: "4.8K", imbalance: 1.56 },
  { price: "4,012.50", bid: "8.1K", ask: "4.3K", imbalance: 1.88 },
  { price: "4,012.25", bid: "9.4K", ask: "3.9K", imbalance: 2.41 },
  { price: "4,012.00", bid: "10.2K", ask: "3.5K", imbalance: 2.91 },
  { price: "4,011.75", bid: "8.7K", ask: "3.1K", imbalance: 2.81 },
  { price: "4,011.50", bid: "7.8K", ask: "2.7K", imbalance: 2.89 },
  { price: "4,011.25", bid: "6.9K", ask: "2.4K", imbalance: 2.87 },
  { price: "4,011.00", bid: "5.8K", ask: "2.1K", imbalance: 2.76 },
  { price: "4,010.75", bid: "4.9K", ask: "1.8K", imbalance: 2.72 },
  { price: "4,010.50", bid: "4.2K", ask: "1.5K", imbalance: 2.8 },
];

const EVENTS: BookEvent[] = [
  { time: "21:20:45", price: "4,012.25", size: "1.2K", kind: "ADD", side: "BID", note: "افزایش عمق خرید" },
  { time: "21:20:37", price: "4,012.00", size: "2.4K", kind: "MODIFY", side: "BID", note: "تغییر اندازه سفارش" },
  { time: "21:20:32", price: "4,011.75", size: "1.1K", kind: "CANCEL", side: "ASK", note: "لغو نقدینگی فروش" },
  { time: "21:20:28", price: "4,011.50", size: "850", kind: "EXECUTE", side: "ASK", note: "اجرای معامله" },
  { time: "21:20:14", price: "4,012.50", size: "3.8K", kind: "ADD", side: "ASK", note: "تشکیل دیوار سفارش" },
  { time: "21:19:58", price: "4,011.25", size: "2.1K", kind: "EXECUTE", side: "BID", note: "معامله بزرگ" },
  { time: "21:19:43", price: "4,013.00", size: "1.7K", kind: "CANCEL", side: "ASK", note: "کاهش عمق فروش" },
];

const INITIAL_LAYERS: Record<HeatLayer, boolean> = {
  bid: true, ask: true, walls: true, clusters: true, updates: false,
  executions: true, largeTrades: true, iceberg: false, spoofing: false,
};

const candles = [
  { x: 4, o: 64, c: 70, h: 58, l: 78 }, { x: 9, o: 70, c: 62, h: 55, l: 76 },
  { x: 14, o: 62, c: 59, h: 52, l: 67 }, { x: 19, o: 59, c: 66, h: 54, l: 72 },
  { x: 24, o: 66, c: 55, h: 49, l: 71 }, { x: 29, o: 55, c: 50, h: 44, l: 61 },
  { x: 34, o: 50, c: 57, h: 46, l: 64 }, { x: 39, o: 57, c: 72, h: 53, l: 78 },
  { x: 44, o: 72, c: 68, h: 62, l: 81 }, { x: 49, o: 68, c: 52, h: 45, l: 74 },
  { x: 54, o: 52, c: 43, h: 36, l: 59 }, { x: 59, o: 43, c: 36, h: 29, l: 49 },
  { x: 64, o: 36, c: 45, h: 31, l: 53 }, { x: 69, o: 45, c: 55, h: 39, l: 62 },
  { x: 74, o: 55, c: 47, h: 40, l: 61 }, { x: 79, o: 47, c: 39, h: 32, l: 53 },
  { x: 84, o: 39, c: 42, h: 34, l: 49 }, { x: 89, o: 42, c: 35, h: 28, l: 48 },
  { x: 94, o: 35, c: 38, h: 29, l: 45 },
];

function Icon({ name }: { name: "layers" | "settings" | "camera" | "filter" | "clock" | "activity" | "target" | "download" | "database" | "crosshair" | "eye" | "chevron" }) {
  const paths: Record<typeof name, string> = {
    layers: "m12 3 9 5-9 5-9-5 9-5z M3 12l9 5 9-5M3 16l9 5 9-5",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
    camera: "M4 7h3l2-2h6l2 2h3v12H4z M12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
    filter: "M4 5h16l-6 7v6l-4 2v-8z",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
    activity: "M3 12h4l3-7 4 14 3-7h4",
    target: "M12 3v3m0 12v3M3 12h3m12 0h3 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    download: "M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2",
    database: "M4 5c0-2 16-2 16 0v14c0 2-16 2-16 0z M4 5c0 2 16 2 16 0M4 12c0 2 16 2 16 0",
    crosshair: "M12 2v4m0 12v4M2 12h4m12 0h4 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
    eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    chevron: "m9 18 6-6-6-6",
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function buildHeatRows(step: number): HeatRow[] {
  const count = Math.floor(28 / step) + 1;
  const priceValues = Array.from({ length: count }, (_, index) => 4020 - index * step);
  return priceValues.map((price, rowIndex) => {
    const bid = TIMES.map((_, columnIndex) => {
      const ridge = Math.max(0, 1 - Math.abs(rowIndex - (Math.round((4020 - 3998) / step) + Math.sin(columnIndex / 2.5) * Math.max(1, 2 / step))) / Math.max(2, 5 / step));
      const pulse = ((rowIndex * 17 + columnIndex * 23 + 31) % 67) / 100;
      return Math.round(8 + ridge * 78 + pulse * 20);
    });
    const ask = TIMES.map((_, columnIndex) => {
      const ridge = Math.max(0, 1 - Math.abs(rowIndex - (Math.round((4020 - 4017.5) / step) + Math.cos(columnIndex / 2.9) * Math.max(1, 1.5 / step))) / Math.max(2, 4.5 / step));
      const pulse = ((rowIndex * 29 + columnIndex * 13 + 19) % 61) / 100;
      return Math.round(7 + ridge * 82 + pulse * 18);
    });
    return {
      price: price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      bid, ask,
      bidTotal: bid.reduce((sum, value) => sum + value, 0) * 10,
      askTotal: ask.reduce((sum, value) => sum + value, 0) * 10,
    };
  });
}

function formatK(value: number): string {
  return `${(value / 1000).toFixed(1)}K`;
}

export function LiquidityHeatmapPage() {
  const [timeframe, setTimeframe] = useState("1m");
  const [mode, setMode] = useState<HeatMode>("combined");
  const [layers, setLayers] = useState(INITIAL_LAYERS);
  const [session, setSession] = useState("NY");
  const [depth, setDepth] = useState("20");
  const [aggregation, setAggregation] = useState("0.50");
  const [intensity, setIntensity] = useState(42);
  const [selectedPrice, setSelectedPrice] = useState("4,012.25");
  const [eventFilter, setEventFilter] = useState("ALL");
  const [notice, setNotice] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(true);
  const priceStep = Number(aggregation);
  const rows = useMemo(() => buildHeatRows(priceStep), [priceStep]);
  const selectedNumericPrice = Number(selectedPrice.replaceAll(",", ""));
  const selectedHeatmapPrice = (4020 - Math.round((4020 - selectedNumericPrice) / priceStep) * priceStep).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const filteredEvents = useMemo(() => EVENTS.filter((event) => eventFilter === "ALL" || event.kind === eventFilter), [eventFilter]);
  const visibleBid = layers.bid && mode !== "ask";
  const visibleAsk = layers.ask && mode !== "bid";

  function toggleLayer(key: HeatLayer) {
    setLayers((current) => ({ ...current, [key]: !current[key] }));
  }

  function exportCsv() {
    const csv = ["price,time,bid_liquidity,ask_liquidity", ...rows.flatMap((row) => TIMES.map((time, index) => `${row.price},${time},${row.bid[index] * 10},${row.ask[index] * 10}`))].join("\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quantumtrade-liquidity-heatmap-demo.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("خروجی CSV از Fixture نمایشی ساخته شد؛ این داده‌ها از دفتر سفارش واقعی دریافت نشده‌اند.");
  }

  const candleSvg = candles.map((candle) => {
    const y = (value: number) => 28 + value * 3.8;
    const up = candle.c < candle.o;
    const top = Math.min(y(candle.o), y(candle.c));
    const bodyHeight = Math.max(5, Math.abs(y(candle.c) - y(candle.o)));
    const x = candle.x * 9.2;
    return <g key={candle.x} className={up ? "lh-candle-up" : "lh-candle-down"}><line x1={x + 4} x2={x + 4} y1={y(candle.h)} y2={y(candle.l)} /><rect x={x} y={top} width="8" height={bodyHeight} rx="1" /></g>;
  });

  return (
    <div className="lh-page" dir="rtl">
      <div className="lh-topbar">
        <div className="lh-title-block">
          <span className="lh-title-icon"><Icon name="layers" /></span>
          <div><span className="lh-eyebrow">MARKET MICROSTRUCTURE / MODULE 11</span><h1>نقشه حرارتی نقدینگی</h1></div>
          <span className="lh-demo-pill"><i /> DEMO · داده مصنوعی L2</span>
        </div>
        <div className="lh-actions">
          <button type="button" className="lh-button" onClick={() => setNotice("منبع داده: Synthetic L2 Fixture. اتصال Provider و دریافت L2 هنوز فعال نشده است.")}><Icon name="database" /> منبع داده</button>
          <button type="button" className="lh-button" onClick={exportCsv}><Icon name="download" /> خروجی CSV</button>
          <button type="button" className="lh-button primary" onClick={() => setNotice("تنظیمات نمای فعلی در حافظه همین نشست اعمال شد.")}>ذخیره نما</button>
        </div>
      </div>

      <div className="lh-module-nav" role="group" aria-label="بخش‌های نقشه حرارتی نقدینگی">
        <span className="lh-nav-selected"><Icon name="activity" /> نقشه حرارتی</span>
        <span>دفتر سفارش (DOM)</span><span>تغییرات نقدینگی</span><span>رویدادهای سفارش</span><span>مقایسه تجمعی</span>
        <i /> <small><b /> DEMO / Synthetic L2 Fixture</small>
      </div>

      <section className="lh-kpis" aria-label="شاخص‌های نقدینگی">
        <article className="lh-kpi-card kpi-imbalance"><span className="lh-kpi-icon">⇄</span><div><small>عدم‌تعادل دفتر سفارش</small><strong>+0.34</strong><em>تمایل نسبی سمت خرید</em></div><div className="lh-spark"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div></article>
        <article className="lh-kpi-card kpi-bid"><span className="lh-kpi-icon">◉</span><div><small>نقدینگی سمت خرید</small><strong>48.7K</strong><em>▲ 8.1% · Fixture</em></div><div className="lh-wave">∿</div></article>
        <article className="lh-kpi-card kpi-ask"><span className="lh-kpi-icon">◉</span><div><small>نقدینگی سمت فروش</small><strong>52.1K</strong><em>▲ 6.3% · Fixture</em></div><div className="lh-wave">∿</div></article>
        <article className="lh-kpi-card kpi-events"><span className="lh-kpi-icon">ϟ</span><div><small>رویدادهای نقدینگی</small><strong>128</strong><em>در محدوده انتخاب‌شده</em></div><div className="lh-spark purple"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div></article>
      </section>

      <section className="lh-main-grid">
        <article className="lh-panel lh-map-panel">
          <header className="lh-chart-toolbar">
            <div className="lh-timeframes" role="group" aria-label="تایم‌فریم نقشه">
              {["1m", "5m", "15m", "30m", "1h", "4h", "1d"].map((item) => <button type="button" key={item} onClick={() => setTimeframe(item)} className={timeframe === item ? "active" : ""}>{item}</button>)}
            </div>
            <span className="lh-toolbar-divider" />
            <div className="lh-mode-switch" role="group" aria-label="نمایش نقدینگی">
              {[{ id: "combined", label: "تجمیعی" }, { id: "bid", label: "Bid" }, { id: "ask", label: "Ask" }].map((item) => <button key={item.id} type="button" className={mode === item.id ? "active" : ""} onClick={() => setMode(item.id as HeatMode)}>{item.label}</button>)}
            </div>
            <button type="button" className="lh-icon-button" title="Crosshair" onClick={() => setNotice(`سطح انتخاب‌شده: ${selectedPrice} · حالت Crosshair نمایشی`)}><Icon name="crosshair" /></button>
            <button type="button" className="lh-icon-button" title="Screenshot" onClick={() => setNotice("برای ثبت تصویر، از قابلیت Screenshot مرورگر استفاده کنید.")}><Icon name="camera" /></button>
            <span className="lh-spacer" />
            <span className="lh-chart-meta">XAUUSD · {timeframe} · {aggregation} · {session} · L2 HEATMAP</span>
          </header>
          <div className="lh-chart-heading"><div><b>XAUUSD · {timeframe} · Liquidity Heatmap</b><span> O: 4,011.80 H: 4,012.50 L: 4,011.70 C: <strong>4,012.29</strong> +0.49 (+0.01%)</span></div><span className="lh-price-pill">4,012.29</span></div>
          <div className="lh-chart-frame">
            <div className="lh-y-axis">{["4,020.00", "4,018.00", "4,016.00", "4,014.00", "4,012.00", "4,010.00", "4,008.00", "4,006.00", "4,004.00", "4,002.00", "4,000.00", "3,998.00", "3,996.00", "3,994.00", "3,992.00"].map((price) => <span key={price}>{price}</span>)}</div>
            <div className="lh-plot-column">
              <div className="lh-heatmap-plot">
                <div className="lh-heatmap-rows" style={{ gridTemplateRows: `repeat(${rows.length}, minmax(0, 1fr))` }}>
                  {rows.map((row, rowIndex) => <div className="lh-heat-row" key={row.price}>
                    {TIMES.map((time, columnIndex) => {
                      const bid = visibleBid ? row.bid[columnIndex] : 0;
                      const ask = visibleAsk ? row.ask[columnIndex] : 0;
                      const bidOpacity = bid >= intensity ? Math.min(0.92, bid / 110) : 0;
                      const askOpacity = ask >= intensity ? Math.min(0.92, ask / 110) : 0;
                      const mixed = mode === "combined";
                      const background = mixed
                        ? `linear-gradient(90deg, rgba(13,211,232,${bidOpacity}) 0 49%, rgba(155,72,255,${askOpacity}) 51% 100%)`
                        : mode === "bid" ? `rgba(13,211,232,${bidOpacity})` : `rgba(155,72,255,${askOpacity})`;
                      return <button type="button" key={`${row.price}-${time}`} className={`lh-heat-cell${row.price === selectedHeatmapPrice ? " selected" : ""}`} style={{ background }} onClick={() => setSelectedPrice(row.price)} title={`${row.price} · ${time} · Bid ${bid * 10} / Ask ${ask * 10}`} aria-label={`قیمت ${row.price} در ${time}`} />;
                    })}
                  </div>)}
                </div>
                <div className="lh-plot-gridlines"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
                {layers.walls ? <div className="lh-wall wall-ask"><span>Ask Liquidity Wall · 4,017.50</span></div> : null}
                {layers.clusters ? <div className="lh-wall wall-bid"><span>Bid Liquidity Cluster · 3,998.00</span></div> : null}
                {layers.updates ? <div className="lh-update-markers"><i>+</i><i>↻</i><i>−</i><i>+</i></div> : null}
                {layers.executions ? <div className="lh-trade-dots"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div> : null}
                {layers.largeTrades ? <div className="lh-large-trade lt-one">●</div> : null}
                {layers.iceberg ? <div className="lh-iceberg-mark">ICEBERG ?</div> : null}
                {layers.spoofing ? <div className="lh-spoofing-mark">SPOOFING CANDIDATE ?</div> : null}
                <svg className="lh-candle-overlay" viewBox="0 0 920 480" preserveAspectRatio="none" aria-label="کندل‌های نمایشی روی نقشه نقدینگی" role="img">{candleSvg}</svg>
                <div className="lh-current-price-line"><span>4,012.29</span></div>
              </div>
              <div className="lh-time-axis">{TIMES.filter((_, index) => index % 2 === 0).map((time) => <span key={time}>{time}</span>)}</div>
              <div className="lh-legend"><span><i className="bid"/> نقدینگی خرید</span><span><i className="ask"/> نقدینگی فروش</span><span><i className="price"/> قیمت</span><span><i className="trade"/> معاملات</span><span className="lh-selected-level">سطح انتخاب‌شده: <b>{selectedPrice}</b></span></div>
            </div>
          </div>
          <footer className="lh-integrity-strip"><span><i/> داده مصنوعی L2 · صرفاً برای بازبینی رابط</span><span>Instrument: XAUUSD · Venue: Synthetic · Feed: Unavailable</span></footer>
        </article>

        <article className="lh-panel lh-dom-panel">
          <header className="lh-panel-head"><div><span className="lh-panel-icon cyan"><Icon name="layers"/></span><h2>عمق بازار (DOM)</h2></div><span className="lh-panel-meta">13 سطح قیمت</span></header>
          <div className="lh-dom-head"><span>حجم خرید</span><span>قیمت</span><span>حجم فروش</span></div>
          <div className="lh-dom-rows">{DEPTH_ROWS.slice(0, depth === "10" ? 8 : depth === "20" ? 11 : 13).map((row) => <button type="button" className={`lh-dom-row${row.price === selectedPrice ? " selected" : ""}`} key={row.price} onClick={() => setSelectedPrice(row.price)}><span className="lh-depth-bar bid"><i style={{ width: `${Math.min(100, row.imbalance / 3 * 100)}%` }} /><b>{row.bid}</b></span><strong>{row.price}</strong><span className="lh-depth-bar ask"><i style={{ width: `${Math.min(100, 100 / row.imbalance / 3 * 100)}%` }} /><b>{row.ask}</b></span></button>)}</div>
          <div className="lh-dom-footer"><span>Bid Depth <b>48.7K</b></span><span>Ask Depth <b>52.1K</b></span></div>
          <div className="lh-dom-ratio"><span>نسبت عمق خرید / فروش</span><strong>48.3% / 51.7%</strong><i><b/></i></div>
        </article>

        <article className="lh-panel lh-settings-panel">
          <header className="lh-panel-head"><div><span className="lh-panel-icon purple"><Icon name="settings"/></span><h2>تنظیمات نمایش</h2></div><button type="button" className="lh-collapse" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((open) => !open)}>{settingsOpen ? "−" : "+"}</button></header>
          {settingsOpen ? <>
            <div className="lh-layer-list">
              <b>لایه‌های نقدینگی</b>
              {([
                ["bid", "Bid Liquidity"], ["ask", "Ask Liquidity"], ["walls", "Liquidity Walls"], ["clusters", "Liquidity Clusters"], ["updates", "Add / Modify / Cancel"], ["executions", "Executions"], ["largeTrades", "Large Trades"], ["iceberg", "Iceberg Candidate"], ["spoofing", "Spoofing Candidate"],
              ] as Array<[HeatLayer, string]>).map(([key, label]) => <label className="lh-toggle" key={key}><span>{label}</span><input type="checkbox" checked={layers[key]} onChange={() => toggleLayer(key)}/><i/></label>)}
            </div>
            <div className="lh-config-grid"><label>Session<select value={session} onChange={(event: ChangeEvent<HTMLSelectElement>) => setSession(event.target.value)}><option value="NY">نیویورک</option><option value="LONDON">لندن</option><option value="ASIA">آسیا</option><option value="ALL">کل روز</option></select></label><label>Depth<select value={depth} onChange={(event: ChangeEvent<HTMLSelectElement>) => setDepth(event.target.value)}><option value="10">10 Levels</option><option value="20">20 Levels</option><option value="50">50 Levels</option></select></label><label>Aggregation<select value={aggregation} onChange={(event: ChangeEvent<HTMLSelectElement>) => setAggregation(event.target.value)}><option value="0.25">0.25</option><option value="0.50">0.50</option><option value="1.00">1.00</option><option value="2.00">2.00</option></select></label><label>نمایش<select value={mode} onChange={(event: ChangeEvent<HTMLSelectElement>) => setMode(event.target.value as HeatMode)}><option value="combined">تجمیعی</option><option value="bid">Bid</option><option value="ask">Ask</option></select></label></div>
            <label className="lh-intensity"><span>حداقل شدت نمایش <b>{intensity}%</b></span><input type="range" min="10" max="90" step="1" value={intensity} onChange={(event: ChangeEvent<HTMLInputElement>) => setIntensity(Number(event.target.value))}/></label>
            <button type="button" className="lh-reset" onClick={() => { setLayers(INITIAL_LAYERS); setSession("NY"); setDepth("20"); setAggregation("0.50"); setIntensity(42); setMode("combined"); }}>بازنشانی تنظیمات</button>
          </> : <p className="lh-collapsed">تنظیمات نمایش مخفی شده است.</p>}
        </article>
      </section>

      <section className="lh-analytics-grid">
        <article className="lh-panel lh-provenance-panel"><header className="lh-panel-head"><div><span className="lh-panel-icon purple"><Icon name="database"/></span><h2>کیفیت و منبع داده</h2></div><span className="lh-panel-meta">Data Integrity</span></header><div className="lh-demo-box"><strong>DEMO</strong><span>منبع: Synthetic L2 Fixture</span></div><div className="lh-provenance-row"><span>Provider</span><b>Unavailable</b></div><div className="lh-provenance-row"><span>Venue</span><b>Synthetic</b></div><div className="lh-provenance-row"><span>Depth Model</span><b>Simulated L2</b></div><div className="lh-provenance-row"><span>Timestamp</span><b>21:21:32 · Fixture</b></div></article>

        <article className="lh-panel lh-change-panel"><header className="lh-panel-head"><div><span className="lh-panel-icon cyan"><Icon name="activity"/></span><h2>تغییرات نقدینگی</h2></div><span className="lh-panel-meta">Stacking / Pulling</span></header><div className="lh-bar-chart"><div className="lh-bar-labels"><span>20K</span><span>10K</span><span>0</span></div><div className="lh-bars">{[22, 30, 26, 36, 28, 48, 82, 37, 30, 25, 18, -24, -37, -28, -18, -32, -45].map((value, index) => <i key={index} className={value < 0 ? "pull" : "stack"} style={{ height: `${Math.abs(value)}%` }} title={`${value < 0 ? "Pulling" : "Stacking"} event ${index + 1}`}/>)}</div></div><footer className="lh-chart-foot"><span><i className="stack"/> Stacking</span><span><i className="pull"/> Pulling</span></footer></article>

        <article className="lh-panel lh-depth-history-panel"><header className="lh-panel-head"><div><span className="lh-panel-icon cyan">∿</span><h2>تجزیه و تحلیل نقدینگی</h2></div><span className="lh-panel-meta">Bid / Ask Depth</span></header><div className="lh-line-chart"><svg viewBox="0 0 500 180" preserveAspectRatio="none" role="img" aria-label="نمودار نمایشی عمق خرید و فروش"><defs><linearGradient id="lh-bid-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#11D5E7" stopOpacity=".24"/><stop offset="1" stopColor="#11D5E7" stopOpacity="0"/></linearGradient><linearGradient id="lh-ask-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#B05CFF" stopOpacity=".20"/><stop offset="1" stopColor="#B05CFF" stopOpacity="0"/></linearGradient></defs><path d="M0 120 L25 109 48 113 72 95 95 100 120 72 145 80 170 61 195 75 220 48 245 56 270 38 295 51 320 30 345 45 370 25 395 41 420 19 445 31 475 13 500 22 L500 180 L0 180Z" fill="url(#lh-bid-fill)"/><path d="M0 142 L25 134 48 139 72 124 95 128 120 115 145 126 170 105 195 112 220 99 245 112 270 91 295 106 320 87 345 101 370 84 395 98 420 80 445 93 475 73 500 82" fill="none" stroke="#11D5E7" strokeWidth="2.4"/><path d="M0 151 L25 145 48 149 72 137 95 141 120 130 145 139 170 122 195 132 220 119 245 128 270 113 295 125 320 109 345 119 370 104 395 113 420 101 445 108 475 94 500 103" fill="none" stroke="#B05CFF" strokeWidth="2.2"/></svg></div><footer className="lh-chart-foot"><span><i className="stack"/> Bid Depth</span><span><i className="pull"/> Ask Depth</span></footer></article>

        <article className="lh-panel lh-events-panel"><header className="lh-panel-head"><div><span className="lh-panel-icon purple"><Icon name="filter"/></span><h2>رویدادهای دفتر سفارش</h2></div><select className="lh-event-filter" value={eventFilter} onChange={(event: ChangeEvent<HTMLSelectElement>) => setEventFilter(event.target.value)} aria-label="فیلتر رویدادها"><option value="ALL">همه رویدادها</option><option value="ADD">Add</option><option value="MODIFY">Modify</option><option value="CANCEL">Cancel</option><option value="EXECUTE">Execute</option></select></header><div className="lh-event-table"><div className="lh-event-head"><span>زمان</span><span>قیمت</span><span>نوع</span><span>حجم</span></div>{filteredEvents.map((event) => <div className="lh-event-row" key={`${event.time}-${event.kind}`}><span>{event.time}</span><b>{event.price}</b><span className={`lh-event-kind ${event.kind.toLowerCase()}`}>{event.kind}</span><span>{event.size}</span></div>)}</div><footer className="lh-chart-foot">{filteredEvents.length} رویداد از {EVENTS.length} رویداد نمونه</footer></article>
      </section>

      <div className="lh-data-footer"><span><i/> این صفحه از داده مصنوعی استفاده می‌کند؛ دفتر سفارش واقعی یا تجمیع‌شده بازار طلا در دسترس نیست.</span><span>Provider: Unavailable · Instrument: XAUUSD · Data State: DEMO</span></div>
      {notice ? <div className="lh-toast" role="status"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="بستن اعلان">×</button></div> : null}
    </div>
  );
}
