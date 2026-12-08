"use client";

import { useMemo, useState } from "react";

type ViewMode = "BID_ASK" | "DELTA" | "VOLUME";
type LayerKey = "bidAsk" | "delta" | "diagonal" | "stacked" | "poc" | "absorption" | "exhaustion" | "unfinished";

type ClusterCell = { bid: number; ask: number };
type ClusterRow = { price: string; cells: ClusterCell[]; volume: number };

const candleTimes = ["20:52", "20:54", "20:56", "20:58", "21:00", "21:02"];
const priceRows: ClusterRow[] = [
  { price: "4,013.50", cells: [{ bid: 22, ask: 41 }, { bid: 18, ask: 52 }, { bid: 34, ask: 46 }, { bid: 28, ask: 63 }, { bid: 19, ask: 44 }, { bid: 24, ask: 38 }], volume: 429 },
  { price: "4,013.25", cells: [{ bid: 38, ask: 56 }, { bid: 29, ask: 61 }, { bid: 42, ask: 58 }, { bid: 35, ask: 74 }, { bid: 26, ask: 58 }, { bid: 31, ask: 51 }], volume: 559 },
  { price: "4,013.00", cells: [{ bid: 44, ask: 82 }, { bid: 56, ask: 92 }, { bid: 68, ask: 112 }, { bid: 77, ask: 130 }, { bid: 52, ask: 96 }, { bid: 48, ask: 85 }], volume: 942 },
  { price: "4,012.75", cells: [{ bid: 67, ask: 124 }, { bid: 73, ask: 128 }, { bid: 95, ask: 148 }, { bid: 101, ask: 182 }, { bid: 84, ask: 146 }, { bid: 73, ask: 117 }], volume: 1338 },
  { price: "4,012.50", cells: [{ bid: 91, ask: 156 }, { bid: 94, ask: 176 }, { bid: 128, ask: 246 }, { bid: 120, ask: 169 }, { bid: 115, ask: 173 }, { bid: 92, ask: 152 }], volume: 1612 },
  { price: "4,012.25", cells: [{ bid: 128, ask: 214 }, { bid: 121, ask: 201 }, { bid: 211, ask: 106 }, { bid: 93, ask: 137 }, { bid: 107, ask: 159 }, { bid: 88, ask: 131 }], volume: 1596 },
  { price: "4,012.00", cells: [{ bid: 173, ask: 198 }, { bid: 87, ask: 139 }, { bid: 142, ask: 98 }, { bid: 66, ask: 102 }, { bid: 92, ask: 141 }, { bid: 76, ask: 119 }], volume: 1433 },
  { price: "4,011.75", cells: [{ bid: 104, ask: 126 }, { bid: 72, ask: 101 }, { bid: 88, ask: 93 }, { bid: 59, ask: 82 }, { bid: 71, ask: 92 }, { bid: 61, ask: 88 }], volume: 1057 },
  { price: "4,011.50", cells: [{ bid: 83, ask: 95 }, { bid: 64, ask: 82 }, { bid: 74, ask: 68 }, { bid: 48, ask: 72 }, { bid: 57, ask: 76 }, { bid: 49, ask: 63 }], volume: 831 },
];

const events = [
  { time: "21:11:32", price: "4,012.29", size: "5.2K", type: "جذب سفارش", tone: "cyan" },
  { time: "21:10:47", price: "4,012.10", size: "4.8K", type: "معامله بزرگ", tone: "green" },
  { time: "21:09:15", price: "4,011.85", size: "6.1K", type: "عدم‌تعادل", tone: "amber" },
  { time: "21:08:53", price: "4,011.70", size: "3.9K", type: "خستگی فروش", tone: "red" },
];

const initialLayers: Record<LayerKey, boolean> = {
  bidAsk: true, delta: true, diagonal: true, stacked: true,
  poc: true, absorption: true, exhaustion: false, unfinished: false,
};

function Icon({ name }: { name: "layers" | "settings" | "camera" | "chevron" | "filter" | "clock" | "activity" | "target" | "eye" | "download" }) {
  const paths: Record<typeof name, string> = {
    layers: "m12 3 9 5-9 5-9-5 9-5z M3 12l9 5 9-5M3 16l9 5 9-5",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
    camera: "M4 7h3l2-2h6l2 2h3v12H4z M12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
    chevron: "m9 18 6-6-6-6",
    filter: "M4 5h16l-6 7v6l-4 2v-8z",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
    activity: "M3 12h4l3-7 4 14 3-7h4",
    target: "M12 3v3m0 12v3M3 12h3m12 0h3 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    download: "M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2",
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export function FootprintPage() {
  const [timeframe, setTimeframe] = useState("1m");
  const [viewMode, setViewMode] = useState<ViewMode>("BID_ASK");
  const [layers, setLayers] = useState(initialLayers);
  const [session, setSession] = useState("NY");
  const [rowSize, setRowSize] = useState("0.25");
  const [selectedCell, setSelectedCell] = useState("2-5");
  const [eventFilter, setEventFilter] = useState("همه رویدادها");
  const [showSettings, setShowSettings] = useState(true);
  const [notice, setNotice] = useState("");

  const deltaBars = useMemo(() => [18, 25, 31, 44, 30, -18, -52, -34, 16, 41, 22, -12, -38, -24, 48, 66, 54, 38, -26, -42, 19, 32, -16, 27], []);
  const cvdPoints = useMemo(() => [24, 30, 27, 35, 42, 39, 48, 45, 55, 61, 57, 68, 64, 73, 80, 76, 87, 82, 91, 96, 90, 99, 94, 104, 100, 112], []);
  const cvdPath = useMemo(() => cvdPoints.map((value, index) => `${index === 0 ? "M" : "L"}${index * 18},${126 - value}`).join(" "), [cvdPoints]);

  function toggleLayer(key: LayerKey) {
    setLayers((current) => ({ ...current, [key]: !current[key] }));
  }

  function handleExport() {
    const content = ["time,price,bid,ask,delta", ...priceRows.flatMap((row) => row.cells.map((cell, index) => `${candleTimes[index]},${row.price},${cell.bid},${cell.ask},${cell.ask - cell.bid}`))].join("\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quantumtrade-footprint-demo.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("خروجی CSV داده نمایشی آماده شد.");
  }

  return (
    <div className="fp-page" dir="rtl">
      <div className="fp-module-toolbar">
        <div className="fp-module-title">
          <span className="fp-title-icon"><Icon name="activity" /></span>
          <div><span className="fp-eyebrow">MARKET MICROSTRUCTURE / MODULE 10</span><h1>تحلیل فوت‌پرینت</h1></div>
          <span className="fp-demo-tag"><i /> داده نمایشی (DEMO)</span>
        </div>
        <div className="fp-module-actions">
          <button type="button" className="fp-ghost-button" onClick={() => setNotice("این Workspace در مرحله UI از داده نمونه استفاده می‌کند؛ اتصال Feed هنوز فعال نشده است.")}><Icon name="clock" /> وضعیت داده</button>
          <button type="button" className="fp-ghost-button" onClick={handleExport}><Icon name="download" /> خروجی CSV</button>
          <button type="button" className="fp-primary-button" onClick={() => setNotice("چیدمان نمایشی Footprint ذخیره شد.")}>ذخیره چیدمان</button>
        </div>
      </div>

      <div className="fp-subnav" role="group" aria-label="دسترسی سریع به لایه‌های فوت‌پرینت">
        <button type="button" className={layers.bidAsk ? "is-active" : ""} aria-pressed={layers.bidAsk} onClick={() => toggleLayer("bidAsk")}>Bid × Ask</button>
        <button type="button" className={layers.diagonal ? "is-active" : ""} aria-pressed={layers.diagonal} onClick={() => toggleLayer("diagonal")}>عدم‌تعادل‌ها</button>
        <button type="button" className={layers.absorption ? "is-active" : ""} aria-pressed={layers.absorption} onClick={() => toggleLayer("absorption")}>جذب سفارش</button>
        <button type="button" className={layers.unfinished ? "is-active" : ""} aria-pressed={layers.unfinished} onClick={() => toggleLayer("unfinished")}>حراج ناتمام</button>
        <span className="fp-subnav-spacer" />
        <span className="fp-source-note"><i /> منبع: Synthetic Fixture · غیرزنده</span>
      </div>

      <section className="fp-kpi-grid" aria-label="شاخص‌های فوت‌پرینت">
        <article className="fp-kpi-card fp-kpi-buy"><div className="fp-kpi-icon">↗</div><div className="fp-kpi-copy"><span>حجم خرید تهاجمی</span><strong>18.42K</strong><small>+12.3% <b>▲</b> نسبت به بازه قبل</small></div><div className="fp-sparkline fp-spark-buy"><i style={{height:"24%"}}/><i style={{height:"32%"}}/><i style={{height:"28%"}}/><i style={{height:"45%"}}/><i style={{height:"52%"}}/><i style={{height:"43%"}}/><i style={{height:"68%"}}/><i style={{height:"83%"}}/><i style={{height:"76%"}}/></div></article>
        <article className="fp-kpi-card fp-kpi-sell"><div className="fp-kpi-icon">↘</div><div className="fp-kpi-copy"><span>حجم فروش تهاجمی</span><strong>16.90K</strong><small>-8.7% <b>▼</b> نسبت به بازه قبل</small></div><div className="fp-sparkline fp-spark-sell"><i style={{height:"76%"}}/><i style={{height:"68%"}}/><i style={{height:"81%"}}/><i style={{height:"52%"}}/><i style={{height:"61%"}}/><i style={{height:"44%"}}/><i style={{height:"50%"}}/><i style={{height:"37%"}}/><i style={{height:"28%"}}/></div></article>
        <article className="fp-kpi-card fp-kpi-delta"><div className="fp-kpi-icon">Σ</div><div className="fp-kpi-copy"><span>Delta خالص</span><strong>+1.52K</strong><small>+6.1% <b>▲</b> قدرت خریداران</small></div><div className="fp-kpi-wave">∿</div></article>
        <article className="fp-kpi-card fp-kpi-imbalance"><div className="fp-kpi-icon">△</div><div className="fp-kpi-copy"><span>بیشترین عدم‌تعادل</span><strong>3.4 : 1</strong><small>+15.2% <b>▲</b> نسبت Ask به Bid</small></div><div className="fp-sparkline fp-spark-purple"><i style={{height:"19%"}}/><i style={{height:"27%"}}/><i style={{height:"39%"}}/><i style={{height:"34%"}}/><i style={{height:"48%"}}/><i style={{height:"57%"}}/><i style={{height:"74%"}}/><i style={{height:"82%"}}/><i style={{height:"94%"}}/></div></article>
      </section>

      <section className="fp-workspace-grid">
        <article className="fp-panel fp-chart-panel">
          <div className="fp-chart-toolbar">
            <div className="fp-timeframes" role="group" aria-label="تایم‌فریم">
              {["1m", "5m", "15m", "30m", "1h", "4h", "1d"].map((item) => <button key={item} type="button" className={timeframe === item ? "is-active" : ""} onClick={() => setTimeframe(item)}>{item}</button>)}
            </div>
            <span className="fp-toolbar-divider" />
            <div className="fp-view-switch" role="group" aria-label="نوع نمایش">
              <button type="button" className={viewMode === "BID_ASK" ? "is-active" : ""} onClick={() => setViewMode("BID_ASK")}>Bid × Ask</button>
              <button type="button" className={viewMode === "DELTA" ? "is-active" : ""} onClick={() => setViewMode("DELTA")}>Delta</button>
              <button type="button" className={viewMode === "VOLUME" ? "is-active" : ""} onClick={() => setViewMode("VOLUME")}>Volume</button>
            </div>
            <button className="fp-icon-button" type="button" aria-label="نمایش لایه‌ها" onClick={() => setNotice("کنترل لایه‌ها از پنل تنظیمات سمت راست انجام می‌شود.")}><Icon name="layers" /></button>
            <button className="fp-icon-button" type="button" aria-label="گرفتن تصویر" onClick={() => setNotice("برای ثبت تصویر از قابلیت Screenshot مرورگر استفاده کنید.")}><Icon name="camera" /></button>
          </div>
          <div className="fp-chart-heading">
            <div><strong>XAUUSD · {timeframe.toUpperCase()} · Footprint</strong><span className="fp-chart-symbol-dot" /> <small>کندل‌های نمونه برای طراحی رابط</small></div>
            <div className="fp-ohlc"><span>O <b>4,011.80</b></span><span>H <b>4,012.50</b></span><span>L <b>4,011.70</b></span><span>C <b>4,012.29</b></span><strong className="fp-positive">+0.49 (+0.01%)</strong></div>
          </div>
          <div className="fp-chart-stage">
            <div className="fp-price-grid">
              <div className="fp-column-head"><span>قیمت</span>{candleTimes.map((time) => <span key={time}>{time}</span>)}<span>حجم</span></div>
              {priceRows.map((row, rowIndex) => {
                const total = row.cells.reduce((sum, cell) => sum + cell.bid + cell.ask, 0);
                return <div className={`fp-price-row${rowIndex === 4 ? " is-poc-row" : ""}`} key={row.price}>
                  <div className="fp-cluster-price"><span>{row.price}</span><div style={{width:`${Math.max(20, row.volume / 18)}px`}} /></div>
                  {row.cells.map((cell, cellIndex) => {
                    const key = `${cellIndex}-${rowIndex}`;
                    const delta = cell.ask - cell.bid;
                    const ratio = Math.max(cell.ask, cell.bid) / Math.max(1, Math.min(cell.ask, cell.bid));
                    const isSelected = selectedCell === key;
                    return <button type="button" key={key} className={`fp-cluster-cell${isSelected ? " is-selected" : ""}${ratio > 1.55 ? " has-imbalance" : ""}`} onClick={() => setSelectedCell(key)} title={`Bid ${cell.bid} / Ask ${cell.ask} / Delta ${delta}`}>
                      {viewMode === "BID_ASK" ? (layers.bidAsk ? <><span className="fp-bid-number">{cell.bid}</span><span className="fp-ask-number">{cell.ask}</span></> : <span className="fp-volume-number">—</span>) : viewMode === "DELTA" ? (layers.delta ? <span className={delta >= 0 ? "fp-ask-number" : "fp-bid-number"}>{delta > 0 ? "+" : ""}{delta}</span> : <span className="fp-volume-number">—</span>) : <span className="fp-volume-number">{cell.bid + cell.ask}</span>}
                      {layers.diagonal && ratio > 1.8 ? <i className="fp-imbalance-mark" /> : null}
                    </button>;
                  })}
                  <div className="fp-row-volume"><span style={{width:`${Math.min(100, total / 7)}%`}} /></div>
                </div>;
              })}
              <div className="fp-session-divider"><span>NY OPEN</span></div>
              {layers.poc ? <div className="fp-level-line fp-poc-line"><span>POC&nbsp; 4,012.50</span></div> : null}
              {layers.absorption ? <div className="fp-event-marker"><span>جذب سفارش</span><i /></div> : null}
              {layers.exhaustion ? <div className="fp-exhaustion-tag">Exhaustion · DEMO</div> : null}
              {layers.unfinished ? <div className="fp-unfinished-tag">Unfinished Auction</div> : null}
              {layers.stacked ? <div className="fp-stacked-tag">Stacked Imbalance <b>3×</b></div> : null}
            </div>
            <div className="fp-price-scale"><span>4,013.50</span><span>4,013.25</span><span>4,013.00</span><span>4,012.75</span><span className="is-current">4,012.50</span><span>4,012.25</span><span>4,012.00</span><span>4,011.75</span><span>4,011.50</span></div>
            <div className="fp-volume-profile"><small>VOL PROFILE</small>{[22,31,43,58,81,94,88,73,58,43,32,24,18].map((width, index) => <i key={index} style={{width:`${width}%`, background:index > 3 && index < 9 ? "linear-gradient(90deg,#D99B1E,#F5C451)" : "linear-gradient(90deg,#0284C7,#22D3EE)"}} />)}</div>
            <div className="fp-current-price-line"><span>4,012.29</span></div>
            <div className="fp-volume-bars">{[30,45,52,37,64,92,48,39,57,75,44,30,51,73,42,61,83,54,37,66,48,71,58,34].map((height, index) => <i key={index} className={index % 4 === 1 || index % 7 === 0 ? "is-sell" : "is-buy"} style={{height:`${height}%`}} />)}</div>
          </div>
          <div className="fp-time-axis">{candleTimes.map((time) => <span key={time}>{time}</span>)}<span>21:04</span><span>21:06</span></div>
          <div className="fp-chart-footer"><span><i className="fp-legend-bid" /> Bid / فروش تهاجمی</span><span><i className="fp-legend-ask" /> Ask / خرید تهاجمی</span><span><i className="fp-legend-poc" /> POC</span><span className="fp-footer-spacer" /><small>ردیف قیمت: {rowSize} · نمایش: {viewMode === "BID_ASK" ? "Bid × Ask" : viewMode === "DELTA" ? "Delta" : "Volume"}</small></div>
        </article>

        <article className="fp-panel fp-dom-panel">
          <header className="fp-panel-heading"><div><span className="fp-heading-icon">▤</span><h2>عمق بازار (DOM)</h2></div><span className="fp-live-label"><i /> DEMO</span></header>
          <div className="fp-dom-table-head"><span>حجم</span><span>قیمت</span><span>حجم</span></div>
          <div className="fp-dom-rows">
            {[{bid:"1.2K",price:"4,013.50",ask:78},{bid:"1.8K",price:"4,013.25",ask:65},{bid:"2.1K",price:"4,013.00",ask:83},{bid:"1.4K",price:"4,012.75",ask:57},{bid:"980",price:"4,012.50",ask:76},{bid:"1.5K",price:"4,012.25",ask:68},{bid:"1.9K",price:"4,012.00",ask:89},{bid:"2.2K",price:"4,011.75",ask:94},{bid:"1.1K",price:"4,011.50",ask:52}].map((row, index) => <div key={row.price} className={`fp-dom-row${index === 4 ? " is-current" : ""}`}><span className="fp-dom-bid"><i style={{width:`${row.ask}%`}} />{row.bid}</span><b>{row.price}</b><span className="fp-dom-ask"><i style={{width:`${100 - row.ask}%`}} /></span></div>)}
          </div>
          <div className="fp-dom-summary"><span>عمق Bid <b>48.7K</b></span><span>عمق Ask <b>52.1K</b></span></div>
          <div className="fp-dom-pressure"><span>فشار نسبی سفارش‌ها</span><div><i style={{width:"48%"}} /><b>48 / 52</b></div></div>
        </article>

        <article className="fp-panel fp-settings-panel">
          <header className="fp-panel-heading"><div><span className="fp-heading-icon purple">⚙</span><h2>تنظیمات نمایش</h2></div><button type="button" className="fp-collapse-button" onClick={() => setShowSettings((value) => !value)} aria-expanded={showSettings}><Icon name="chevron" /></button></header>
          {showSettings ? <>
            <div className="fp-setting-group"><strong>لایه‌های تحلیلی</strong>
              {([
                ["bidAsk", "Bid × Ask"], ["delta", "Delta"], ["diagonal", "Diagonal Imbalance"], ["stacked", "Stacked Imbalance"], ["poc", "Candle POC"], ["absorption", "Absorption"], ["exhaustion", "Exhaustion"], ["unfinished", "Unfinished Auction"],
              ] as Array<[LayerKey, string]>).map(([key, label]) => <label className="fp-toggle-row" key={key}><span>{label}</span><input type="checkbox" checked={layers[key]} onChange={() => toggleLayer(key)} /><i /></label>)}
            </div>
            <div className="fp-setting-fields"><label>سشن معاملاتی<select value={session} onChange={(event) => setSession(event.target.value)}><option value="NY">نیویورک (NY)</option><option value="LONDON">لندن</option><option value="ASIA">آسیا</option><option value="ALL">کل روز</option></select></label><label>گام قیمت<select value={rowSize} onChange={(event) => setRowSize(event.target.value)}><option value="0.10">0.10</option><option value="0.25">0.25</option><option value="0.50">0.50</option><option value="1.00">1.00</option></select></label></div>
            <button type="button" className="fp-settings-reset" onClick={() => { setLayers(initialLayers); setSession("NY"); setRowSize("0.25"); }}>بازنشانی تنظیمات</button>
          </> : <p className="fp-settings-collapsed">تنظیمات لایه‌ها مخفی شده‌اند.</p>}
        </article>
      </section>

      <section className="fp-analytics-grid">
        <article className="fp-panel fp-delta-panel">
          <header className="fp-panel-heading"><div><span className="fp-heading-icon">Σ</span><h2>Delta هر کندل</h2></div><span className="fp-panel-meta">24 کندل اخیر</span></header>
          <div className="fp-delta-chart"><div className="fp-zero-line" /><div className="fp-delta-bars">{deltaBars.map((value, index) => <i key={index} className={value >= 0 ? "is-buy" : "is-sell"} style={{height:`${Math.abs(value)}%`}} title={`Delta ${value * 10}`} />)}</div><div className="fp-delta-axis"><span>+2K</span><span>0</span><span>-2K</span></div></div>
          <footer className="fp-mini-footer"><span>Delta خالص</span><strong className="fp-positive">+1.52K</strong></footer>
        </article>

        <article className="fp-panel fp-cvd-panel">
          <header className="fp-panel-heading"><div><span className="fp-heading-icon cyan">∿</span><h2>Cumulative Delta (CVD)</h2></div><span className="fp-panel-meta">Session reset · NY</span></header>
          <div className="fp-cvd-chart"><div className="fp-cvd-gridline line-one"/><div className="fp-cvd-gridline line-two"/><svg viewBox="0 0 450 126" preserveAspectRatio="none" role="img" aria-label="نمودار نمایشی Cumulative Delta"><defs><linearGradient id="fp-cvd-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22D3EE" stopOpacity=".28"/><stop offset="1" stopColor="#22D3EE" stopOpacity="0"/></linearGradient></defs><path d={`${cvdPath} L450,126 L0,126 Z`} fill="url(#fp-cvd-fill)"/><path d={cvdPath} fill="none" stroke="#22D3EE" strokeWidth="2.2" vectorEffect="non-scaling-stroke"/></svg><div className="fp-cvd-scale"><span>50K</span><span>25K</span><span>0</span></div></div>
          <footer className="fp-mini-footer"><span>مقدار تجمعی</span><strong className="fp-positive">+42.8K · +2.1%</strong></footer>
        </article>

        <article className="fp-panel fp-events-panel">
          <header className="fp-panel-heading"><div><span className="fp-heading-icon purple">✣</span><h2>رویدادهای بزرگ و جذب نقدینگی</h2></div><label className="fp-filter-select"><Icon name="filter"/><select value={eventFilter} onChange={(event) => setEventFilter(event.target.value)}><option>همه رویدادها</option><option>جذب سفارش</option><option>معامله بزرگ</option><option>عدم‌تعادل</option><option>خستگی فروش</option></select></label></header>
          <div className="fp-events-table"><div className="fp-events-head"><span>زمان</span><span>قیمت</span><span>حجم</span><span>نوع رویداد</span></div>{events.filter((event) => eventFilter === "همه رویدادها" || event.type === eventFilter).map((event) => <div className="fp-event-row" key={event.time}><span>{event.time}</span><b>{event.price}</b><span>{event.size}</span><span className={`fp-event-type tone-${event.tone}`}><i />{event.type}</span></div>)}</div>
          <footer className="fp-mini-footer"><span>آخرین به‌روزرسانی نمایشی</span><strong>21:11:32</strong></footer>
        </article>
      </section>

      <div className="fp-data-integrity"><span><i /> این صفحه از داده نمونه استفاده می‌کند و به Feed زنده یا Order Book واقعی متصل نیست.</span><span>Bid × Ask · Estimated UI Preview · Algorithm v0.1</span></div>
      {notice ? <div className="fp-toast" role="status"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="بستن">×</button></div> : null}
    </div>
  );
}
