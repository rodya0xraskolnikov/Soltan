"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import type { Dataset, MarketBar } from "@/lib/types";
import { analyzeICTBars, buildICTVolumeProfile, formatICTPrice, formatICTTime, type ICTAnalysis, type ICTCandle, type ICTSetup } from "@/lib/ict-analysis";
import { TerminalIcon, type TerminalIconName } from "./TerminalIcon";
import { faLabel } from "@/lib/i18n-fa";

type Props = {
  datasets: Dataset[];
  dataset: Dataset | null;
  bars: MarketBar[];
  isLoadingBars: boolean;
  isReadOnly: boolean;
  onSelectDataset: (id: string) => void;
  onSelectTimeframe: (timeframe: string) => void;
  onGoDashboard: () => void;
};

type LayerKey = "structure" | "liquidity" | "fvg" | "orderBlocks" | "sessions" | "killZones" | "volumeProfile" | "vwap" | "premiumDiscount";
type ToolKey = "crosshair" | "trendline" | "channel" | "fibonacci" | "rectangle" | "polyline" | "brush" | "annotation" | "measure" | "zoom" | "magnet";
type PanelTab = "ICT Tools" | "Sessions" | "Settings";
type NoteTab = "Trade Ideas" | "Active Setups" | "Historical" | "Watchlist";
type ChartDrawing = { id: number; kind: "line" | "channel" | "rectangle" | "fibonacci" | "note" | "polyline" | "measure"; x1: number; y1: number; x2: number; y2: number; points?: string; strokeWidth?: number };

const TOP_TABS = ["Overview", "Market Structure", "Liquidity", "FVG & OB", "Sessions", "Kill Zones", "Tools"] as const;
const TIMEFRAMES = [
  { key: "H1", label: "1H" },
  { key: "M15", label: "15M" },
  { key: "M1", label: "1M" },
] as const;
const DRAW_TOOLS: Array<{ key: ToolKey; label: string; icon: TerminalIconName }> = [
  { key: "crosshair", label: "Crosshair", icon: "crosshair" },
  { key: "trendline", label: "Trend line", icon: "trendline" },
  { key: "channel", label: "Parallel channel", icon: "channels" },
  { key: "fibonacci", label: "Fibonacci retracement", icon: "pitchfork" },
  { key: "rectangle", label: "Rectangle", icon: "rectangle" },
  { key: "polyline", label: "Polyline", icon: "polyline" },
  { key: "brush", label: "Brush", icon: "brush" },
  { key: "annotation", label: "Text annotation", icon: "text" },
  { key: "measure", label: "Measure", icon: "ruler" },
  { key: "zoom", label: "Zoom", icon: "zoom-in" },
  { key: "magnet", label: "Magnet snap", icon: "magnet" },
];
const DEFAULT_LAYERS: Record<LayerKey, boolean> = {
  structure: true,
  liquidity: true,
  fvg: true,
  orderBlocks: true,
  sessions: true,
  killZones: true,
  volumeProfile: true,
  vwap: true,
  premiumDiscount: true,
};
const LAYER_ITEMS: Array<{ key: LayerKey; label: string; color: string }> = [
  { key: "structure", label: "Market Structure", color: "#10B981" },
  { key: "fvg", label: "FVG", color: "#818CF8" },
  { key: "orderBlocks", label: "Order Blocks", color: "#F43F5E" },
  { key: "liquidity", label: "Liquidity Sweep", color: "#F5C451" },
  { key: "sessions", label: "Sessions", color: "#10B981" },
  { key: "killZones", label: "Kill Zones", color: "#22D3EE" },
  { key: "volumeProfile", label: "Volume Profile", color: "#38BDF8" },
  { key: "vwap", label: "VWAP / EMA", color: "#F5C451" },
  { key: "premiumDiscount", label: "Premium / Discount", color: "#A78BFA" },
];
const SESSION_WINDOWS: Array<{ id: string; name: string; start: number; end: number; color: string; icon: TerminalIconName }> = [
  { id: "asia", name: "Asia", start: 0, end: 9, color: "#E9B54E", icon: "sun" },
  { id: "london", name: "London", start: 8, end: 17, color: "#18C5FF", icon: "activity" },
  { id: "new-york", name: "New York", start: 13, end: 22, color: "#E34ED7", icon: "moon" },
];
const KILL_ZONES = [
  { name: "London Open", start: "08:00", end: "10:00", color: "#FF465D" },
  { name: "New York Open", start: "13:30", end: "16:00", color: "#E34ED7" },
];

function timeframeKey(value: string | null | undefined): string {
  return (value ?? "").toUpperCase().replaceAll(" ", "");
}

function priceDigits(symbol: string | undefined): number {
  if (!symbol) return 2;
  if (symbol.toUpperCase().includes("JPY")) return 3;
  if (symbol.toUpperCase().includes("XAU")) return 2;
  return 4;
}

function safeStorageRead(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function safeStorageWrite(key: string, value: string): boolean {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}

function serializeICTChartSvg(source: SVGSVGElement): string {
  const clone = source.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", "1680");
  clone.setAttribute("height", "840");
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = `
    .ict-chart-gridline{stroke:rgba(100,140,205,.13);stroke-width:.8}
    .ict-chart-gridline.is-vertical{stroke:rgba(100,140,205,.09)}
    .ict-candle-wick{stroke-width:1.1}
    .ict-candle-body,.ict-candle-wick{fill:#00D5A0;stroke:#00D5A0}
    .is-down .ict-candle-body,.is-down .ict-candle-wick{fill:#FF465D;stroke:#FF465D}
    .ict-price-axis-label{fill:#D5DEF5;font-family:Inter,Arial,sans-serif;font-size:11px;font-variant-numeric:tabular-nums}
    .ict-time-axis-label{fill:#C8D3F0;font-family:Inter,Arial,sans-serif;font-size:10px;font-variant-numeric:tabular-nums}
    .ict-overlay-label{fill:#EBE9FF;font-family:Inter,Arial,sans-serif;font-size:10px;font-weight:650;paint-order:stroke;stroke:#07152C;stroke-width:2px;stroke-linejoin:round}
    .ict-structure-label{fill:#F5F8FF;font-family:Inter,Arial,sans-serif;font-size:9px;font-weight:700}
    .ict-price-tag-text{fill:#F1FFF9;font-family:Inter,Arial,sans-serif;font-size:8px;font-weight:700}
    .ict-current-price-text{fill:#042319;font-family:Inter,Arial,sans-serif;font-size:10px;font-weight:800}
    .ict-volume-unavailable{fill:#7E8DAF;font-family:Inter,Arial,sans-serif;font-size:9px}
    .ict-drawing-label{fill:#DDEAFF;font-family:Inter,Arial,sans-serif;font-size:8px}
    .ict-crosshair line{stroke:rgba(189,213,255,.58);stroke-width:.8;stroke-dasharray:4 3}
  `;
  clone.insertBefore(style, clone.firstChild);
  return new XMLSerializer().serializeToString(clone);
}

function CardHeader({ title, action, onAction, icon }: { title: string; action?: string; onAction?: () => void; icon?: TerminalIconName }) {
  return <div className="ict-card-header"><h2>{icon ? <TerminalIcon name={icon} size={14}/> : null}{title}</h2>{action ? <button type="button" onClick={onAction}>{action}<span>→</span></button> : null}</div>;
}

function DonutGauge({ value, size = 84, tone = "green", label }: { value: number | null; size?: number; tone?: "green" | "multi"; label?: string }) {
  const safeValue = value === null ? 0 : Math.max(0, Math.min(100, value));
  const circumference = 2 * Math.PI * 36;
  return <div className={`ict-donut-wrap is-${tone}`} style={{ width: size, height: size }} role="img" aria-label={value === null ? "Metric unavailable" : `${Math.round(safeValue)} percent ${label ?? "score"}`}>
    <svg viewBox="0 0 84 84" aria-hidden="true">
      <circle cx="42" cy="42" r="36" className="ict-donut-track"/>
      {tone === "multi" ? <circle cx="42" cy="42" r="36" className="ict-donut-segment ict-donut-green" strokeDasharray={`${circumference * .72} ${circumference}`} transform="rotate(-90 42 42)"/> : null}
      {tone === "multi" ? <circle cx="42" cy="42" r="36" className="ict-donut-segment ict-donut-gold" strokeDasharray={`${circumference * .18} ${circumference}`} strokeDashoffset={-circumference * .72} transform="rotate(-90 42 42)"/> : null}
      {tone === "multi" ? <circle cx="42" cy="42" r="36" className="ict-donut-segment ict-donut-red" strokeDasharray={`${circumference * .10} ${circumference}`} strokeDashoffset={-circumference * .90} transform="rotate(-90 42 42)"/> : <circle cx="42" cy="42" r="36" className="ict-donut-value" strokeDasharray={`${circumference * safeValue / 100} ${circumference}`} transform="rotate(-90 42 42)"/>}
    </svg>
    <strong>{value === null ? "—" : `${Math.round(safeValue)}%`}</strong>
    {label ? <small>{label}</small> : null}
  </div>;
}

function MiniCandleChart({ candles, label, swings = false }: { candles: ICTCandle[]; label: string; swings?: boolean }) {
  const visible = useMemo(() => candles.slice(-34), [candles]);
  const low = Math.min(...visible.map((bar) => bar.low));
  const high = Math.max(...visible.map((bar) => bar.high));
  const padding = (high - low || 1) * .08;
  const min = low - padding;
  const max = high + padding;
  const y = (price: number) => 98 - ((price - min) / (max - min || 1)) * 88;
  const step = 248 / visible.length;
  const swingMarks = useMemo(() => {
    if (!swings) return [] as Array<{ bar: ICTCandle; index: number; kind: "high" | "low"; label: string }>;
    const pivots: Array<{ bar: ICTCandle; index: number; kind: "high" | "low" }> = [];
    for (let index = 2; index < visible.length - 2; index += 1) {
      const bar = visible[index];
      if (bar.high > Math.max(...visible.slice(index - 2, index).map((item) => item.high)) && bar.high > Math.max(...visible.slice(index + 1, index + 3).map((item) => item.high))) pivots.push({ bar, index, kind: "high" });
      if (bar.low < Math.min(...visible.slice(index - 2, index).map((item) => item.low)) && bar.low < Math.min(...visible.slice(index + 1, index + 3).map((item) => item.low))) pivots.push({ bar, index, kind: "low" });
    }
    let previousHigh: number | null = null;
    let previousLow: number | null = null;
    return pivots.sort((left, right) => left.index - right.index).map((pivot) => {
      const label = pivot.kind === "high" ? previousHigh === null || pivot.bar.high > previousHigh ? "HH" : "LH" : previousLow === null || pivot.bar.low > previousLow ? "HL" : "LL";
      if (pivot.kind === "high") previousHigh = pivot.bar.high;
      else previousLow = pivot.bar.low;
      return { ...pivot, label };
    });
  }, [swings, visible]);
  if (visible.length < 3) return <div className="ict-mini-empty">{label} · Insufficient OHLC history</div>;
  return <svg className="ict-mini-candle-chart" viewBox="0 0 256 112" preserveAspectRatio="none" role="img" aria-label={`${label} candlestick chart from selected dataset`}>
    {[.2, .4, .6, .8].map((value) => <line key={value} x1="0" x2="256" y1={10 + value * 90} y2={10 + value * 90} className="ict-grid-line"/>)}
    {visible.map((bar, index) => {
      const x = 3 + index * step + step / 2;
      const bullish = bar.close >= bar.open;
      const top = Math.min(y(bar.open), y(bar.close));
      const body = Math.max(1.7, Math.abs(y(bar.open) - y(bar.close)));
      return <g key={`${bar.time}-${index}`} className={bullish ? "is-up" : "is-down"}>
        <line x1={x} x2={x} y1={y(bar.high)} y2={y(bar.low)} className="ict-candle-wick"/>
        <rect x={x - Math.max(1.3, step * .31)} y={top} width={Math.max(2.4, step * .62)} height={body} className="ict-candle-body" rx=".45"/>
      </g>;
    })}
    {swingMarks.slice(-5).map((mark) => {
      const x = 3 + mark.index * step + step / 2;
      const yPos = mark.kind === "high" ? Math.max(9, y(mark.bar.high) - 8) : Math.min(108, y(mark.bar.low) + 12);
      return <g key={`swing-${mark.bar.time}-${mark.kind}`}><rect x={x - 9} y={yPos - 9} width="18" height="12" rx="3" className="ict-mini-swing-tag"/><text x={x} y={yPos} textAnchor="middle" className="ict-mini-swing-label">{mark.label}</text></g>;
    })}
  </svg>;
}

function ICTCandlestickChart({ analysis, timeframe, layers, symbol, timezone, activeTool, magnetEnabled, onToolChange }: {
  analysis: ICTAnalysis;
  timeframe: string;
  layers: Record<LayerKey, boolean>;
  symbol: string;
  timezone: string;
  activeTool: ToolKey;
  magnetEnabled: boolean;
  onToolChange: (tool: ToolKey) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [crosshair, setCrosshair] = useState<{ x: number; y: number } | null>(null);
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [pending, setPending] = useState<{ x: number; y: number } | null>(null);
  const [drawingSequence, setDrawingSequence] = useState(0);
  const [visibleCount, setVisibleCount] = useState(96);
  const [freehandPoints, setFreehandPoints] = useState<Array<{ x: number; y: number }>>([]);
  const visible = useMemo(() => analysis.candles.slice(-visibleCount), [analysis.candles, visibleCount]);
  const hasCandles = visible.length > 1;
  const pricePrecision = priceDigits(symbol);
  const plot = { left: 10, right: 640, top: 12, bottom: 326, profileLeft: 650, profileRight: 750, axisLeft: 758, axisRight: 838 };
  const lows = visible.map((bar) => bar.low);
  const highs = visible.map((bar) => bar.high);
  const rawMin = lows.length ? Math.min(...lows) : 0;
  const rawMax = highs.length ? Math.max(...highs) : 1;
  const padding = Math.max((rawMax - rawMin) * .07, Math.abs(rawMax) * .0001, .00001);
  const minPrice = rawMin - padding;
  const maxPrice = rawMax + padding;
  const priceY = (value: number) => plot.top + ((maxPrice - value) / (maxPrice - minPrice || 1)) * (plot.bottom - plot.top);
  const step = visible.length ? (plot.right - plot.left) / visible.length : 0;
  const candleX = (index: number) => plot.left + index * step + step / 2;
  const visibleStartIndex = visible[0]?.index ?? 0;
  const visibleEndIndex = visible.at(-1)?.index ?? 0;
  const chartProfile = useMemo(() => buildICTVolumeProfile(visible, 24), [visible]);
  const chartValueArea = chartProfile.valueArea;
  const profileMax = Math.max(...chartProfile.bins.map((item) => item.volume), 1);
  const visibleZones = analysis.zones.filter((zone) => zone.index >= visibleStartIndex - 8).slice(-6);
  const visibleEvents = analysis.structureEvents.filter((event) => event.index >= visibleStartIndex).slice(-5);
  const volumes = visible.map((bar) => bar.volume ?? 0);
  const maxVolume = Math.max(...volumes, 1);

  const overlays = useMemo(() => {
    const ema20: number[] = [];
    const ema50: number[] = [];
    let current20 = visible[0]?.close ?? 0;
    let current50 = visible[0]?.close ?? 0;
    let cumulativeVolume = 0;
    let cumulativeTypicalVolume = 0;
    const vwap: Array<number | null> = [];
    visible.forEach((bar, index) => {
      if (index > 0) {
        current20 = bar.close * (2 / 21) + current20 * (1 - 2 / 21);
        current50 = bar.close * (2 / 51) + current50 * (1 - 2 / 51);
      }
      ema20.push(current20);
      ema50.push(current50);
      if (bar.volume !== null) {
        const typical = (bar.high + bar.low + bar.close) / 3;
        cumulativeVolume += bar.volume;
        cumulativeTypicalVolume += typical * bar.volume;
        vwap.push(cumulativeVolume > 0 ? cumulativeTypicalVolume / cumulativeVolume : null);
      } else vwap.push(null);
    });
    return { ema20, ema50, vwap };
  }, [visible]);

  const pointFromPointer = (event: PointerEvent<SVGSVGElement>, snapToCandle = magnetEnabled) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    let x = Math.max(plot.left, Math.min(plot.right, ((event.clientX - bounds.left) / bounds.width) * 840));
    let y = Math.max(plot.top, Math.min(plot.bottom, ((event.clientY - bounds.top) / bounds.height) * 420));
    if (snapToCandle && visible.length && step > 0) {
      const localIndex = Math.max(0, Math.min(visible.length - 1, Math.round((x - plot.left) / step - .5)));
      const candle = visible[localIndex];
      const requestedPrice = maxPrice - ((y - plot.top) / (plot.bottom - plot.top)) * (maxPrice - minPrice);
      const nearestPrice = [candle.open, candle.high, candle.low, candle.close]
        .reduce((best, value) => Math.abs(value - requestedPrice) < Math.abs(best - requestedPrice) ? value : best, candle.close);
      x = candleX(localIndex);
      y = priceY(nearestPrice);
    }
    return { x, y };
  };

  const priceFromY = (y: number) => maxPrice - ((y - plot.top) / (plot.bottom - plot.top)) * (maxPrice - minPrice);

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = pointFromPointer(event);
    if (!point) return;
    setCrosshair(point);
    if (pending && (activeTool === "polyline" || activeTool === "brush")) {
      setFreehandPoints((current) => {
        const last = current[current.length - 1];
        if (last && Math.hypot(last.x - point.x, last.y - point.y) < 2.2) return current;
        return [...current, point].slice(-180);
      });
    }
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (activeTool === "crosshair" || activeTool === "magnet" || activeTool === "zoom" || !pending) return;
    const point = pointFromPointer(event);
    if (!point) return;
    setDrawingSequence((current) => current + 1);
    const nextId = drawingSequence + 1;
    if (activeTool === "annotation") {
      setDrawings((current) => [...current, { id: nextId, kind: "note", x1: pending.x, y1: pending.y, x2: pending.x, y2: pending.y }]);
    } else if (activeTool === "polyline" || activeTool === "brush") {
      const points = [...freehandPoints, point];
      if (points.length > 1) {
        setDrawings((current) => [...current, { id: nextId, kind: "polyline", x1: pending.x, y1: pending.y, x2: point.x, y2: point.y, points: points.map((item) => `${item.x},${item.y}`).join(" "), strokeWidth: activeTool === "brush" ? 2.6 : 1.35 }]);
      }
    } else {
      const kind: ChartDrawing["kind"] = activeTool === "rectangle" ? "rectangle" : activeTool === "fibonacci" ? "fibonacci" : activeTool === "channel" ? "channel" : activeTool === "measure" ? "measure" : "line";
      setDrawings((current) => [...current, { id: nextId, kind, x1: pending.x, y1: pending.y, x2: point.x, y2: point.y }]);
    }
    setPending(null);
    setFreehandPoints([]);
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (activeTool === "crosshair" || activeTool === "magnet") return;
    if (activeTool === "zoom") {
      setVisibleCount((current) => Math.max(24, Math.min(500, Math.round(current * .78))));
      return;
    }
    const point = pointFromPointer(event);
    if (!point) return;
    setPending(point);
    setFreehandPoints([point]);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleWheel = (event: WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    setVisibleCount((current) => {
      const factor = event.deltaY < 0 ? .84 : 1.19;
      return Math.max(24, Math.min(500, Math.round(current * factor)));
    });
  };

  const exportChartSvg = () => {
    const source = svgRef.current;
    if (!source) return;
    const blob = new Blob([serializeICTChartSvg(source)], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `quantumtrade-${symbol}-${timeframe}-ict-chart.svg`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return <section className="ict-chart-panel ict-glass-card" dir="ltr" id="ict-main-chart" aria-label={`${symbol} ICT candlestick chart`}>
    <div className="ict-chart-titlebar">
      <div className="ict-chart-title"><strong>{symbol} · {timeframe} · FX</strong><span className="ict-chart-title-chevron">⌄</span>{analysis.latest ? <small>O {formatICTPrice(analysis.latest.open, pricePrecision)}&nbsp; H {formatICTPrice(analysis.latest.high, pricePrecision)}&nbsp; L {formatICTPrice(analysis.latest.low, pricePrecision)}&nbsp; C <b>{formatICTPrice(analysis.latest.close, pricePrecision)}</b>{analysis.candles.length > 1 ? <em className={(analysis.latest.close - analysis.candles.at(-2)!.close) >= 0 ? "is-positive" : "is-negative"}>{(analysis.latest.close - analysis.candles.at(-2)!.close) >= 0 ? "+" : ""}{formatICTPrice(analysis.latest.close - analysis.candles.at(-2)!.close, pricePrecision)}</em> : null}</small> : <small>داده OHLC در دسترس نیست</small>}</div>
      <div className="ict-chart-actions"><button type="button" className="ict-icon-action" onClick={() => setDrawings([])} title="پاک‌کردن ترسیم‌های نمودار" aria-label="پاک‌کردن ترسیم‌های نمودار"><TerminalIcon name="refresh" size={14}/></button><button type="button" className="ict-icon-action" onClick={exportChartSvg} disabled={!hasCandles} title="خروجی SVG نمودار" aria-label="خروجی SVG نمودار"><TerminalIcon name="download" size={14}/></button></div>
    </div>
    <div className="ict-chart-content">
      <div className="ict-drawing-toolbar" aria-label="ابزارهای ترسیم نمودار">
        {DRAW_TOOLS.map((tool) => <button key={tool.key} type="button" className={(tool.key === "magnet" ? magnetEnabled : activeTool === tool.key) ? "is-active" : ""} onClick={() => onToolChange(tool.key)} title={tool.label} aria-label={tool.label} aria-pressed={tool.key === "magnet" ? magnetEnabled : activeTool === tool.key}><TerminalIcon name={tool.icon} size={18}/></button>)}
      </div>
      <div className="ict-chart-plot-wrap">
        {!hasCandles ? <div className="ict-chart-empty"><TerminalIcon name="chart" size={23}/><strong>مجموعه‌داده معتبر OHLC وجود ندارد</strong><span>برای محاسبه مفاهیم ICT، مجموعه‌داده‌ای انتخاب یا تاریخچه بازار را وارد کنید.</span></div> : null}
        <svg ref={svgRef} className="ict-main-svg" viewBox="0 0 840 420" preserveAspectRatio="none" role="img" aria-label={`${symbol} ${timeframe} price chart with ICT structure, FVG and order block overlays`} onPointerMove={handlePointerMove} onPointerLeave={() => setCrosshair(null)} onPointerDown={handlePointerDown} onPointerUp={handlePointerUp} onWheel={handleWheel}>
          <defs>
            <linearGradient id="ict-bullish-zone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#168BFF" stopOpacity=".18"/><stop offset="1" stopColor="#168BFF" stopOpacity=".08"/></linearGradient>
            <linearGradient id="ict-bearish-zone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#8C37FF" stopOpacity=".23"/><stop offset="1" stopColor="#D946EF" stopOpacity=".11"/></linearGradient>
            <linearGradient id="ict-volume-profile" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#276ACB"/><stop offset=".72" stopColor="#258FFF"/><stop offset="1" stopColor="#36C7FF"/></linearGradient>
          </defs>
          <rect x="0" y="0" width="840" height="420" fill="#06182D"/>
          {[0, 1, 2, 3, 4, 5, 6].map((index) => {
            const y = plot.top + (index / 6) * (plot.bottom - plot.top);
            const price = maxPrice - (index / 6) * (maxPrice - minPrice);
            return <g key={`y-${index}`}><line x1={plot.left} x2={plot.axisLeft - 5} y1={y} y2={y} className="ict-chart-gridline"/><text x={plot.axisRight - 4} y={y + 3.5} textAnchor="end" className="ict-price-axis-label">{formatICTPrice(price, pricePrecision)}</text></g>;
          })}
          {Array.from({ length: 9 }, (_, index) => {
            const x = plot.left + (index / 8) * (plot.right - plot.left);
            return <line key={`x-${index}`} x1={x} x2={x} y1={plot.top} y2={plot.bottom + 72} className="ict-chart-gridline is-vertical"/>;
          })}
          {layers.sessions ? visible.map((bar, index) => {
            const hour = sessionHour(bar.time, timezone);
            if (hour === null) return null;
            const session = SESSION_WINDOWS.find((item) => hour >= item.start && hour < item.end);
            if (!session) return null;
            return <rect key={`session-${bar.time}`} x={candleX(index) - step / 2} y={plot.top} width={Math.max(step, 1)} height={plot.bottom - plot.top} fill={session.color} opacity=".028"/>;
          }) : null}
          {layers.killZones ? visible.map((bar, index) => {
            const hour = sessionHour(bar.time, timezone);
            if (hour === null) return null;
            const minutes = hour * 60;
            const active = minutes >= 8 * 60 && minutes < 10 * 60 || minutes >= 13 * 60 + 30 && minutes < 16 * 60;
            return active ? <rect key={`kill-${bar.time}`} x={candleX(index) - step / 2} y={plot.top} width={Math.max(step, 1)} height={plot.bottom - plot.top} fill="#E34ED7" opacity=".035"/> : null;
          }) : null}
          {layers.premiumDiscount && analysis.premium ? <rect x={plot.left} y={priceY(analysis.premium.upper)} width={plot.right - plot.left} height={Math.max(1, priceY(analysis.premium.lower) - priceY(analysis.premium.upper))} fill="#FF465D" fillOpacity=".045"/> : null}
          {layers.premiumDiscount && analysis.discount ? <rect x={plot.left} y={priceY(analysis.discount.upper)} width={plot.right - plot.left} height={Math.max(1, priceY(analysis.discount.lower) - priceY(analysis.discount.upper))} fill="#00D5A0" fillOpacity=".04"/> : null}
          {layers.fvg ? visibleZones.filter((zone) => zone.kind === "FVG").slice(-3).map((zone) => {
            const localIndex = Math.max(0, zone.index - visibleStartIndex);
            const x = candleX(localIndex);
            const top = priceY(zone.upper);
            const bottom = priceY(zone.lower);
            return <g key={zone.id}><rect x={x} y={top} width={Math.max(8, plot.right - x)} height={Math.max(2, bottom - top)} fill={zone.direction === "bullish" ? "url(#ict-bullish-zone)" : "url(#ict-bearish-zone)"} stroke={zone.direction === "bullish" ? "#168BFF" : "#C14FFF"} strokeWidth=".8"/><text x={Math.min(plot.right - 35, x + 7)} y={Math.max(plot.top + 10, top + 12)} className="ict-overlay-label">FVG</text></g>;
          }) : null}
          {layers.orderBlocks ? visibleZones.filter((zone) => zone.kind === "OB").slice(-3).map((zone) => {
            const localIndex = Math.max(0, zone.index - visibleStartIndex);
            const x = candleX(localIndex);
            const top = priceY(zone.upper);
            const bottom = priceY(zone.lower);
            return <g key={zone.id}><rect x={x} y={top} width={Math.max(8, plot.right - x)} height={Math.max(2, bottom - top)} fill="#8B35FF" fillOpacity=".20" stroke="#985AFF" strokeWidth=".8"/><text x={Math.min(plot.right - 28, x + 8)} y={Math.max(plot.top + 10, top + 13)} className="ict-overlay-label">OB</text></g>;
          }) : null}
          {layers.liquidity ? <g>
            {analysis.buySideLiquidity !== null ? <g><line x1={plot.left} x2={plot.profileRight} y1={priceY(analysis.buySideLiquidity)} y2={priceY(analysis.buySideLiquidity)} stroke="#22D3EE" strokeDasharray="4 3" strokeWidth="1"/><text x={plot.left + 8} y={Math.max(16, priceY(analysis.buySideLiquidity) - 5)} className="ict-overlay-label">BSL</text></g> : null}
            {analysis.sellSideLiquidity !== null ? <g><line x1={plot.left} x2={plot.profileRight} y1={priceY(analysis.sellSideLiquidity)} y2={priceY(analysis.sellSideLiquidity)} stroke="#818CF8" strokeDasharray="4 3" strokeWidth="1"/><text x={plot.left + 8} y={Math.min(plot.bottom - 4, priceY(analysis.sellSideLiquidity) + 13)} className="ict-overlay-label">SSL</text></g> : null}
            {analysis.liquiditySweeps.filter((sweep) => sweep.index >= visibleStartIndex && sweep.index <= visibleEndIndex).slice(-4).map((sweep) => {
              const localIndex = sweep.index - visibleStartIndex;
              const x = candleX(localIndex);
              const y = priceY(sweep.price);
              const bullish = sweep.direction === "bullish";
              return <g key={`sweep-${sweep.index}-${sweep.side}`}><path d={`M ${x - 4} ${y + (bullish ? 12 : -12)} L ${x} ${y} L ${x + 4} ${y + (bullish ? 12 : -12)}`} fill="none" stroke={bullish ? "#10B981" : "#F5C451"} strokeWidth="1.4"/><rect x={Math.max(plot.left + 2, Math.min(plot.right - 85, x - 35))} y={Math.max(plot.top + 3, Math.min(plot.bottom - 18, y + (bullish ? -23 : 8)))} width="70" height="16" rx="3" fill="#0B101C" stroke={bullish ? "#10B981" : "#F5C451"}/><text x={Math.max(plot.left + 37, Math.min(plot.right - 50, x))} y={Math.max(plot.top + 14, Math.min(plot.bottom - 7, y + (bullish ? -12 : 19)))} textAnchor="middle" className="ict-drawing-label">{sweep.side === "buy-side" ? "BSL Sweep" : "SSL Sweep"}</text></g>;
            })}
          </g> : null}
          {layers.vwap && overlays.ema20.length > 1 ? <polyline points={overlays.ema20.map((value, index) => `${candleX(index)},${priceY(value)}`).join(" ")} fill="none" stroke="#22D3EE" strokeWidth="1.5" opacity=".92"/> : null}
          {layers.vwap && overlays.vwap.some((value) => value !== null) ? <polyline points={overlays.vwap.map((value, index) => value === null ? null : `${candleX(index)},${priceY(value)}`).filter(Boolean).join(" ")} fill="none" stroke="#F5C451" strokeWidth="1.25" strokeDasharray="5 3" opacity=".86"/> : layers.vwap && overlays.ema50.length > 1 ? <polyline points={overlays.ema50.map((value, index) => `${candleX(index)},${priceY(value)}`).join(" ")} fill="none" stroke="#F5C451" strokeWidth="1.1" strokeDasharray="5 4" opacity=".72"/> : null}
          {layers.structure ? visibleEvents.map((event) => {
            const localIndex = event.index - visibleStartIndex;
            const x = candleX(Math.max(0, localIndex));
            const y = priceY(event.price);
            return <g key={`${event.label}-${event.index}`}><line x1={x - 14} x2={x + 22} y1={y} y2={y} stroke={event.direction === "bullish" ? "#10B981" : "#F43F5E"} strokeWidth="1.1"/><rect x={x - 13} y={Math.max(plot.top + 4, y - 22)} width={event.label === "CHoCH" ? 43 : 29} height="17" rx="3" fill="#0B101C" stroke={event.direction === "bullish" ? "#10B981" : "#F43F5E"}/><text x={x + (event.label === "CHoCH" ? 8.5 : 1.5)} y={Math.max(plot.top + 16, y - 10)} textAnchor="middle" className="ict-structure-label">{event.label}</text></g>;
          }) : null}
          {visible.map((bar, index) => {
            const x = candleX(index);
            const bullish = bar.close >= bar.open;
            const top = priceY(Math.max(bar.open, bar.close));
            const height = Math.max(1.4, Math.abs(priceY(bar.open) - priceY(bar.close)));
            const candleWidth = Math.max(2, Math.min(8, step * .64));
            return <g key={`${bar.time}-${index}`} className={bullish ? "is-up" : "is-down"}>
              <line x1={x} x2={x} y1={priceY(bar.high)} y2={priceY(bar.low)} className="ict-candle-wick"/>
              <rect x={x - candleWidth / 2} y={top} width={candleWidth} height={height} className="ict-candle-body" rx=".5"/>
            </g>;
          })}
          {layers.volumeProfile && chartProfile.bins.length ? chartProfile.bins.map((bin) => {
            const y = priceY(bin.price);
            const height = Math.max(2.1, (plot.bottom - plot.top) / chartProfile.bins.length - 1);
            const width = (bin.volume / profileMax) * (plot.profileRight - plot.profileLeft);
            const isPoc = chartValueArea && Math.abs(bin.price - chartValueArea.poc) < (maxPrice - minPrice) / chartProfile.bins.length * .55;
            return <rect key={`profile-${bin.index}`} x={plot.profileRight - width} y={y - height / 2} width={width} height={height} fill={isPoc ? "#F5C451" : "url(#ict-volume-profile)"} opacity={isPoc ? .94 : .72}/>;
          }) : null}
          {layers.volumeProfile && chartValueArea ? <g>
            <line x1={plot.left} x2={plot.profileRight} y1={priceY(chartValueArea.vah)} y2={priceY(chartValueArea.vah)} stroke="#10B981" strokeWidth="1.1"/>
            <line x1={plot.left} x2={plot.profileRight} y1={priceY(chartValueArea.poc)} y2={priceY(chartValueArea.poc)} stroke="#F5C451" strokeWidth="1.5"/>
            <line x1={plot.left} x2={plot.profileRight} y1={priceY(chartValueArea.val)} y2={priceY(chartValueArea.val)} stroke="#F43F5E" strokeWidth="1.1"/>
            <g><rect x={plot.profileRight - 75} y={priceY(chartValueArea.vah) - 9} width="73" height="18" rx="4" fill="#064E3B"/><text x={plot.profileRight - 39} y={priceY(chartValueArea.vah) + 3} textAnchor="middle" className="ict-price-tag-text">VAH {formatICTPrice(chartValueArea.vah, pricePrecision)}</text></g>
            <g><rect x={plot.profileRight - 75} y={priceY(chartValueArea.poc) - 9} width="73" height="18" rx="4" fill="#92400E" stroke="#F5C451" strokeWidth=".8"/><text x={plot.profileRight - 39} y={priceY(chartValueArea.poc) + 3} textAnchor="middle" className="ict-price-tag-text">POC {formatICTPrice(chartValueArea.poc, pricePrecision)}</text></g>
            <g><rect x={plot.profileRight - 75} y={priceY(chartValueArea.val) - 9} width="73" height="18" rx="4" fill="#881337"/><text x={plot.profileRight - 39} y={priceY(chartValueArea.val) + 3} textAnchor="middle" className="ict-price-tag-text">VAL {formatICTPrice(chartValueArea.val, pricePrecision)}</text></g>
          </g> : null}
          {analysis.latest ? <g><line x1={plot.left} x2={plot.axisLeft - 3} y1={priceY(analysis.latest.close)} y2={priceY(analysis.latest.close)} stroke="#00D5A0" strokeDasharray="3 3"/><rect x={plot.axisLeft + 2} y={priceY(analysis.latest.close) - 10} width="76" height="20" rx="4" fill="#00C995"/><text x={plot.axisLeft + 40} y={priceY(analysis.latest.close) + 4} textAnchor="middle" className="ict-current-price-text">{formatICTPrice(analysis.latest.close, pricePrecision)}</text></g> : null}
          {layers.volumeProfile && !analysis.volumeAvailable ? <text x={plot.profileLeft} y="22" className="ict-volume-unavailable">داده حجم در دسترس نیست</text> : null}
          {visible.map((bar, index) => {
            const volume = bar.volume ?? 0;
            const height = (volume / maxVolume) * 39;
            const bullish = bar.close >= bar.open;
            return <rect key={`volume-${bar.time}`} x={candleX(index) - Math.max(1, step * .34)} y={397 - height} width={Math.max(1.5, step * .68)} height={height} fill={bullish ? "#00BFA0" : "#D93658"} opacity=".76"/>;
          })}
          <line x1={plot.left} x2={plot.profileRight} y1="398" y2="398" stroke="#178FB4" strokeWidth=".8" opacity=".6"/>
          {visible.filter((_, index) => index % Math.max(1, Math.floor(visible.length / 7)) === 0).map((bar) => {
            const index = visible.indexOf(bar);
            const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(bar.time));
            const day = parts.find((part) => part.type === "day")?.value ?? "—";
            const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
            const label = `${day} ${hour}:00`;
            return <text key={`time-${bar.time}`} x={candleX(index)} y="414" textAnchor="middle" className="ict-time-axis-label">{label}</text>;
          })}
          {drawings.map((drawing) => {
            if (drawing.kind === "note") return <g key={drawing.id}><rect x={drawing.x1} y={drawing.y1 - 20} width="39" height="17" rx="3" fill="#0C1B35" stroke="#18AFFF"/><text x={drawing.x1 + 6} y={drawing.y1 - 8} className="ict-drawing-label">یادداشت ICT</text></g>;
            if (drawing.kind === "rectangle") return <rect key={drawing.id} x={Math.min(drawing.x1, drawing.x2)} y={Math.min(drawing.y1, drawing.y2)} width={Math.abs(drawing.x2 - drawing.x1)} height={Math.abs(drawing.y2 - drawing.y1)} fill="#168BFF" fillOpacity=".10" stroke="#42AEFF" strokeWidth="1.2"/>;
            if (drawing.kind === "fibonacci") return <g key={drawing.id}>{[0, .236, .382, .5, .618, .786, 1].map((ratio) => { const y = drawing.y1 + (drawing.y2 - drawing.y1) * ratio; return <g key={ratio}><line x1={Math.min(drawing.x1, drawing.x2)} x2={Math.max(drawing.x1, drawing.x2)} y1={y} y2={y} stroke="#E9C477" strokeWidth=".8"/><text x={Math.max(drawing.x1, drawing.x2) + 3} y={y + 3} className="ict-drawing-label">{Math.round(ratio * 1000) / 10}%</text></g>; })}</g>;
            if (drawing.kind === "polyline") return <polyline key={drawing.id} points={drawing.points ?? `${drawing.x1},${drawing.y1} ${drawing.x2},${drawing.y2}`} fill="none" stroke="#F4F7FF" strokeWidth={drawing.strokeWidth ?? 1.35} strokeLinecap="round" strokeLinejoin="round"/>;
            if (drawing.kind === "channel") {
              const offset = 18;
              const upperY1 = Math.max(plot.top, drawing.y1 - offset);
              const upperY2 = Math.max(plot.top, drawing.y2 - offset);
              const lowerY1 = Math.min(plot.bottom, drawing.y1 + offset);
              const lowerY2 = Math.min(plot.bottom, drawing.y2 + offset);
              return <g key={drawing.id}><polygon points={`${drawing.x1},${upperY1} ${drawing.x2},${upperY2} ${drawing.x2},${lowerY2} ${drawing.x1},${lowerY1}`} fill="#168BFF" fillOpacity=".07" stroke="none"/><line x1={drawing.x1} y1={upperY1} x2={drawing.x2} y2={upperY2} stroke="#56B8FF" strokeWidth="1"/><line x1={drawing.x1} y1={drawing.y1} x2={drawing.x2} y2={drawing.y2} stroke="#F4F7FF" strokeWidth="1.2"/><line x1={drawing.x1} y1={lowerY1} x2={drawing.x2} y2={lowerY2} stroke="#56B8FF" strokeWidth="1"/></g>;
            }
            if (drawing.kind === "measure") {
              const delta = Math.abs(priceFromY(drawing.y1) - priceFromY(drawing.y2));
              const midX = (drawing.x1 + drawing.x2) / 2;
              const midY = (drawing.y1 + drawing.y2) / 2;
              return <g key={drawing.id}><line x1={drawing.x1} y1={drawing.y1} x2={drawing.x2} y2={drawing.y2} stroke="#E9C477" strokeWidth="1.3" strokeDasharray="3 2"/><rect x={midX - 26} y={midY - 17} width="52" height="14" rx="3" fill="#342813" stroke="#B58A3D"/><text x={midX} y={midY - 7} textAnchor="middle" className="ict-drawing-label">{formatICTPrice(delta, pricePrecision)}</text></g>;
            }
            return <line key={drawing.id} x1={drawing.x1} y1={drawing.y1} x2={drawing.x2} y2={drawing.y2} stroke="#F4F7FF" strokeWidth="1.3"/>;
          })}
          {pending && (activeTool === "polyline" || activeTool === "brush") && freehandPoints.length > 1 ? <polyline points={freehandPoints.map((item) => `${item.x},${item.y}`).join(" ")} fill="none" stroke="#F4F7FF" strokeWidth={activeTool === "brush" ? 2.6 : 1.35} strokeLinecap="round" strokeLinejoin="round" opacity=".8"/> : null}

          {pending ? <line x1={pending.x} y1={pending.y} x2={crosshair?.x ?? pending.x} y2={crosshair?.y ?? pending.y} stroke="#FFF" strokeDasharray="3 3" opacity=".75"/> : null}
          {crosshair ? <g className="ict-crosshair"><line x1={crosshair.x} x2={crosshair.x} y1={plot.top} y2="398"/><line x1={plot.left} x2={plot.axisLeft} y1={crosshair.y} y2={crosshair.y}/></g> : null}
        </svg>
        <div className="ict-chart-legend">
          {LAYER_ITEMS.filter((item) => ["structure", "liquidity", "fvg", "orderBlocks", "sessions", "killZones"].includes(item.key)).map((item) => <span key={item.key}><i style={{ background: item.color }}/>{faLabel(item.label)}</span>)}
        </div>
        <div className="ict-chart-footer"><span>{analysis.volumeAvailable ? `${analysis.volumeSource === "real_volume" ? "Real volume" : "Tick volume"} · range-distributed VP estimate` : "Volume histogram unavailable · source has no volume"}</span><span>{magnetEnabled ? "Magnet snap enabled · drawing points snap to candle OHLC" : activeTool === "crosshair" ? "Crosshair" : activeTool === "zoom" ? "Zoom · click or use the mouse wheel" : `${DRAW_TOOLS.find((tool) => tool.key === activeTool)?.label ?? "Drawing"} · click and drag on chart`}</span></div>
      </div>
    </div>
  </section>;
}

function StatLine({ label, value, tone }: { label: string; value: string; tone?: "green" | "red" | "blue" | "muted" }) {
  return <div className="ict-stat-line"><span>{faLabel(label)}</span><strong className={tone ? `is-${tone}` : ""}>{value}</strong></div>;
}

function SessionHeatmap({ analysis, timezone }: { analysis: ICTAnalysis; timezone: string }) {
  const rows = 8;
  const segmentsPerSession = 4;
  const columns = SESSION_WINDOWS.length * segmentsPerSession;
  const samples = analysis.candles.slice(-Math.max(48, columns * 3));
  const matrix = Array.from({ length: rows * columns }, () => 0);
  const min = samples.length ? Math.min(...samples.map((bar) => bar.low)) : 0;
  const max = samples.length ? Math.max(...samples.map((bar) => bar.high)) : 1;
  const step = (max - min) / rows || 1;
  const hourFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const sessionActivity = SESSION_WINDOWS.reduce((totals, session) => ({ ...totals, [session.id]: 0 }), {} as Record<string, number>);
  samples.forEach((bar) => {
    const parts = hourFormatter.formatToParts(new Date(bar.time));
    const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
    const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
    const localMinutes = hour * 60 + minute;
    const weight = bar.volume ?? Math.max(bar.high - bar.low, 0);
    SESSION_WINDOWS.forEach((session, sessionIndex) => {
      const start = session.start * 60;
      const end = session.end * 60;
      if (localMinutes < start || localMinutes >= end) return;
      const relative = (localMinutes - start) / (end - start);
      const withinSession = Math.min(segmentsPerSession - 1, Math.floor(relative * segmentsPerSession));
      const column = sessionIndex * segmentsPerSession + withinSession;
      const lowRow = Math.max(0, Math.min(rows - 1, Math.floor((bar.low - min) / step)));
      const highRow = Math.max(0, Math.min(rows - 1, Math.floor((bar.high - min) / step)));
      const rowShare = weight / Math.max(1, highRow - lowRow + 1);
      for (let row = lowRow; row <= highRow; row += 1) matrix[row * columns + column] += rowShare;
      sessionActivity[session.id] += weight;
    });
  });
  const maxValue = Math.max(...matrix, 1);
  const columnActivity = Array.from({ length: columns }, (_, column) => matrix.reduce((sum, value, index) => index % columns === column ? sum + value : sum, 0));
  const columnMax = Math.max(...columnActivity, 1);
  const sessionMax = Math.max(...Object.values(sessionActivity), 1);
  const activitySource = analysis.volumeAvailable ? analysis.volumeSource === "real_volume" ? "Real volume" : "Tick volume" : "Range proxy";
  return <div className="ict-kill-heatmap-wrap">
    <div className="ict-kill-intensity"><span>100%</span><div>{columnActivity.map((value, index) => <i key={index} style={{ height: `${Math.max(4, value / columnMax * 100)}%`, background: `hsl(${205 - value / columnMax * 165} 90% 56%)` }}/>)}</div><span>0%</span></div>
    <div className="ict-kill-heatmap">
      {matrix.map((value, index) => {
        const intensity = value / maxValue;
        const hue = 205 - intensity * 165;
        const column = index % columns;
        const sessionIndex = Math.floor(column / segmentsPerSession);
        const segmentIndex = column % segmentsPerSession;
        const isKillZoneWindow = sessionIndex === 1 && segmentIndex === 0 || sessionIndex === 2 && segmentIndex === 0;
        const session = SESSION_WINDOWS[sessionIndex];
        return <i key={index} className={isKillZoneWindow ? "is-kill-window" : ""} style={{ background: `hsla(${hue}, 92%, ${Math.max(30, 37 + intensity * 26)}%, ${.16 + intensity * .84})` }} title={`${session.name} · ${activitySource} · relative activity ${Math.round(intensity * 100)}%`}/>;
      })}
    </div>
    <div className="ict-session-labels">{SESSION_WINDOWS.map((session) => <span key={session.id}><i style={{ background: session.color, width: `${Math.max(12, sessionActivity[session.id] / sessionMax * 46)}px` }}/>{session.name}</span>)}</div>
    <small>{activitySource} by session / price · highlighted first buckets indicate open kill zones · {timezone}</small>
  </div>;
}

function LiquidityHeatmap({ analysis }: { analysis: ICTAnalysis }) {
  const samples = analysis.candles.slice(-60);
  const columns = 12;
  const rows = 9;
  if (samples.length < 3) return <div className="ict-heatmap-empty">تاریخچه OHLC برای برآورد نقدینگی کافی نیست.</div>;
  const min = Math.min(...samples.map((bar) => bar.low));
  const max = Math.max(...samples.map((bar) => bar.high));
  const bin = (max - min) / rows || 1;
  const values = Array.from({ length: rows * columns }, () => 0);
  samples.forEach((bar, index) => {
    const column = Math.min(columns - 1, Math.floor(index / samples.length * columns));
    const first = Math.max(0, Math.min(rows - 1, Math.floor((bar.low - min) / bin)));
    const last = Math.max(0, Math.min(rows - 1, Math.floor((bar.high - min) / bin)));
    const weight = bar.volume ?? Math.max(bar.high - bar.low, 0);
    for (let row = first; row <= last; row += 1) values[row * columns + column] += weight / Math.max(1, last - first + 1);
  });
  const maxValue = Math.max(...values, 1);
  return <div className="ict-liquidity-heatmap" role="img" aria-label={`OHLC ${analysis.volumeAvailable ? "volume" : "range"} proxy heatmap`}>
    {values.map((value, index) => {
      const ratio = value / maxValue;
      const hue = 198 - ratio * 174;
      return <i key={index} style={{ background: `hsla(${hue}, 96%, ${35 + ratio * 25}%, ${.18 + ratio * .82})` }} title={`Relative activity ${Math.round(ratio * 100)}%`}/>;
    })}
  </div>;
}

function sessionHour(value: string | null, timezone: string): number | null {
  if (!value) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
    return Number(parts.find((part) => part.type === "hour")?.value ?? 0) + Number(parts.find((part) => part.type === "minute")?.value ?? 0) / 60;
  } catch { return null; }
}

function buildConfluenceItems(analysis: ICTAnalysis, timeframe: string) {
  const latest = analysis.latest?.close ?? null;
  const nearestFvg = analysis.zones.filter((zone) => zone.kind === "FVG").at(-1);
  const nearestOb = analysis.zones.filter((zone) => zone.kind === "OB").at(-1);
  const hasPoc = analysis.valueArea !== null;
  return [
    { label: `Trend alignment (${timeframe})`, result: analysis.trend === "Unavailable" ? null : analysis.trend === "Uptrend" },
    { label: "POC / value-area context", result: hasPoc && latest !== null ? latest >= analysis.valueArea!.val && latest <= analysis.valueArea!.vah : null },
    { label: "FVG zone present", result: nearestFvg !== undefined },
    { label: "Order Block candidate", result: nearestOb !== undefined },
    { label: "Liquidity sweep / swing identified", result: analysis.liquiditySweeps.length > 0 || analysis.buySideLiquidity !== null || analysis.sellSideLiquidity !== null },
  ];
}

function formatTimeframe(value: string): string {
  const normalized = timeframeKey(value);
  const map: Record<string, string> = { H1: "1H", M15: "15M", M1: "1M", H4: "4H", M5: "5M", M30: "30M", D1: "1D" };
  return map[normalized] ?? value;
}

export function ICTAnalysisPage({ datasets, dataset, bars, isLoadingBars, isReadOnly, onSelectDataset, onSelectTimeframe, onGoDashboard }: Props) {
  const [activeTopTab, setActiveTopTab] = useState<(typeof TOP_TABS)[number]>("Overview");
  const [panelTab, setPanelTab] = useState<PanelTab>("ICT Tools");
  const [activeTool, setActiveTool] = useState<ToolKey>("crosshair");
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [noteTab, setNoteTab] = useState<NoteTab>("Trade Ideas");
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(DEFAULT_LAYERS);
  const [noteText, setNoteText] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const [attachedChart, setAttachedChart] = useState<string | null>(null);
  const [timezone, setTimezone] = useState("UTC");
  const [savedLayout, setSavedLayout] = useState(false);
  const [setupFilter, setSetupFilter] = useState("All");
  const [notesMessage, setNotesMessage] = useState("");
  const [voiceRecording, setVoiceRecording] = useState(false);
  const voiceRecognitionRef = useRef<{ stop: () => void } | null>(null);
  const noteKey = `quantumtrade.ict.notes.v1.${dataset?.id ?? "unselected"}`;
  const analysis = useMemo(() => analyzeICTBars(bars, dataset?.timeframe ?? "—"), [bars, dataset?.timeframe]);
  const symbol = dataset?.symbol ?? "XAUUSD";
  const precision = priceDigits(symbol);
  const timeframe = dataset?.timeframe ? formatTimeframe(dataset.timeframe) : "—";
  const symbolOptions = useMemo(() => [...new Set(datasets.map((item) => item.symbol))].sort(), [datasets]);
  const timeframeDatasets = useMemo(() => Object.fromEntries(TIMEFRAMES.map((item) => [item.key, datasets.find((candidate) => candidate.symbol === symbol && timeframeKey(candidate.timeframe) === item.key)])) as Partial<Record<(typeof TIMEFRAMES)[number]["key"], Dataset>>, [datasets, symbol]);
  const latestSetups = analysis.setups;
  const filteredSetups = useMemo(() => {
    if (noteTab === "Active Setups") return latestSetups.filter((setup) => setup.status !== "Invalidated");
    if (noteTab === "Historical") return latestSetups.filter((setup) => setup.status === "Invalidated").slice().reverse();
    if (noteTab === "Watchlist") return [];
    return latestSetups;
  }, [latestSetups, noteTab]);
  const confluenceItems = useMemo(() => buildConfluenceItems(analysis, timeframe), [analysis, timeframe]);
  const confluenceKnown = confluenceItems.filter((item) => item.result !== null);
  const confluenceScore = confluenceKnown.length ? Math.round(confluenceKnown.filter((item) => item.result).length / confluenceKnown.length * 100) : null;
  const chartLatest = analysis.latest;
  const marketStructure = analysis.trend;
  const currentSessionHour = chartLatest ? sessionHour(chartLatest.time, timezone) : null;

  useEffect(() => {
    const saved = safeStorageRead(noteKey);
    if (!saved) { setNoteText(""); setAttachedChart(null); return; }
    try {
      const parsed = JSON.parse(saved) as { text?: string; chartSvg?: string | null };
      setNoteText(parsed.text ?? "");
      setAttachedChart(parsed.chartSvg ?? null);
    } catch { setNoteText(saved); setAttachedChart(null); }
  }, [noteKey]);

  useEffect(() => () => {
    voiceRecognitionRef.current?.stop();
    voiceRecognitionRef.current = null;
  }, []);

  useEffect(() => {
    const saved = safeStorageRead("quantumtrade.ict.layout.v1");
    if (!saved) return;
    try {
      const parsed = JSON.parse(saved) as { layers?: Partial<Record<LayerKey, boolean>>; timezone?: string; activeTopTab?: (typeof TOP_TABS)[number]; panelTab?: PanelTab };
      if (parsed.layers) setLayers((current) => ({ ...current, ...parsed.layers }));
      if (parsed.timezone) setTimezone(parsed.timezone);
      if (parsed.activeTopTab && TOP_TABS.includes(parsed.activeTopTab)) setActiveTopTab(parsed.activeTopTab);
      if (parsed.panelTab && ["ICT Tools", "Sessions", "Settings"].includes(parsed.panelTab)) setPanelTab(parsed.panelTab);
    } catch { /* Ignore invalid local settings and keep safe defaults. */ }
  }, []);

  const changeSymbol = (nextSymbol: string) => {
    const match = datasets.find((item) => item.symbol === nextSymbol && timeframeKey(item.timeframe) === timeframeKey(dataset?.timeframe))
      ?? datasets.find((item) => item.symbol === nextSymbol);
    if (match) onSelectDataset(match.id);
  };

  const saveLayout = () => {
    const success = safeStorageWrite("quantumtrade.ict.layout.v1", JSON.stringify({ activeTopTab, panelTab, layers, timezone, savedAt: new Date().toISOString() }));
    setSavedLayout(success);
    window.setTimeout(() => setSavedLayout(false), 2000);
  };

  const saveNote = () => {
    const success = safeStorageWrite(noteKey, JSON.stringify({ text: noteText, chartSvg: attachedChart, savedAt: new Date().toISOString(), datasetId: dataset?.id ?? null }));
    setNotesMessage(success ? "Note saved in this browser." : "Browser storage is unavailable; note was not saved.");
    setNoteSaved(success);
    window.setTimeout(() => setNoteSaved(false), 1800);
  };

  const attachChart = () => {
    const svg = document.querySelector<SVGSVGElement>(".ict-main-svg");
    if (!svg) { setNotesMessage("A chart snapshot is unavailable until OHLC data is loaded."); return; }
    setAttachedChart(serializeICTChartSvg(svg));
    setNotesMessage("Current chart snapshot attached to this note. Save the note to persist it.");
  };

  const addTimestamp = () => {
    const stamp = new Date().toISOString().replace("T", " ").replace("Z", " UTC");
    setNoteText((current) => `${current}${current ? "\n" : ""}[${stamp}] `);
  };

  const startVoiceNote = () => {
    if (voiceRecording) {
      voiceRecognitionRef.current?.stop();
      setVoiceRecording(false);
      return;
    }
    type RecognitionResult = { 0?: { transcript?: string }; isFinal?: boolean };
    type RecognitionLike = { lang: string; interimResults: boolean; onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null; start: () => void; stop: () => void };
    const voiceWindow = window as Window & { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
    const Recognition = voiceWindow.SpeechRecognition ?? voiceWindow.webkitSpeechRecognition;
    if (!Recognition) { setNotesMessage("Speech recognition is not supported by this browser. You can type your note instead."); return; }
    try {
      const recognition = new Recognition();
      recognition.lang = "en-US";
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const transcript = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join(" ").trim();
        if (transcript) setNoteText((current) => `${current}${current ? "\n" : ""}${transcript}`);
      };
      recognition.onend = () => { voiceRecognitionRef.current = null; setVoiceRecording(false); };
      recognition.onerror = () => { voiceRecognitionRef.current = null; setVoiceRecording(false); setNotesMessage("Voice capture failed or microphone permission was denied."); };
      voiceRecognitionRef.current = recognition;
      recognition.start();
      setVoiceRecording(true);
    } catch { setNotesMessage("Could not start voice capture. Check microphone permission."); }
  };

  const selectTopTab = (tab: (typeof TOP_TABS)[number]) => {
    setActiveTopTab(tab);
    const map: Partial<Record<(typeof TOP_TABS)[number], string>> = {
      "Market Structure": "ict-market-structure",
      Liquidity: "ict-liquidity-analysis",
      "FVG & OB": "ict-fvg-ob",
      Sessions: "ict-session-panel",
      "Kill Zones": "ict-kill-zone-focus",
      Tools: "ict-tools-panel",
    };
    const targetId = map[tab];
    if (targetId) requestAnimationFrame(() => document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    else document.querySelector<HTMLElement>(".ict-page-scroll")?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleLayer = (key: LayerKey) => setLayers((current) => ({ ...current, [key]: !current[key] }));
  const zoneLevelRows = [
    { label: "Premium Zone", value: analysis.premium ? `${formatICTPrice(analysis.premium.lower, precision)} – ${formatICTPrice(analysis.premium.upper, precision)}` : "—", color: "#FF465D" },
    { label: "Discount Zone", value: analysis.discount ? `${formatICTPrice(analysis.discount.lower, precision)} – ${formatICTPrice(analysis.discount.upper, precision)}` : "—", color: "#00D5A0" },
    { label: "FVG", value: analysis.zones.filter((zone) => zone.kind === "FVG").at(-1) ? `${formatICTPrice(analysis.zones.filter((zone) => zone.kind === "FVG").at(-1)!.lower, precision)} – ${formatICTPrice(analysis.zones.filter((zone) => zone.kind === "FVG").at(-1)!.upper, precision)}` : "—", color: "#168BFF" },
    { label: "Order Block", value: analysis.zones.filter((zone) => zone.kind === "OB").at(-1) ? `${formatICTPrice(analysis.zones.filter((zone) => zone.kind === "OB").at(-1)!.lower, precision)} – ${formatICTPrice(analysis.zones.filter((zone) => zone.kind === "OB").at(-1)!.upper, precision)}` : "—", color: "#945BFF" },
  ];

  return <section className="ict-analysis-page" dir="rtl" aria-label="ICT Analysis terminal">
    <div className="ict-page-scroll">
      <header className="ict-page-header">
        <div className="ict-page-tabline">
          <button type="button" className="ict-home-button" onClick={onGoDashboard} aria-label="بازگشت به داشبورد"><TerminalIcon name="dashboard" size={17}/></button>
          <div className="ict-page-tab"><strong>تحلیل ICT</strong><button type="button" onClick={onGoDashboard} aria-label="بستن تحلیل ICT"><TerminalIcon name="close" size={12}/></button></div>
          <div className="ict-page-spacer"/>
          <span className="ict-data-chip">{dataset?.classification === "SYNTHETIC" ? "SYNTHETIC / QA" : dataset ? "DATASET" : "NO DATA"}</span>
        </div>
        <nav className="ict-top-toolbar" aria-label="بخش‌های تحلیل ICT">
          <div className="ict-top-tabs">{TOP_TABS.map((tab) => <button key={tab} type="button" className={activeTopTab === tab ? "is-active" : ""} aria-current={activeTopTab === tab ? "page" : undefined} onClick={() => selectTopTab(tab)}>{faLabel(tab)}</button>)}<button type="button" className="ict-toolbar-chevron" onClick={() => setPanelTab("Settings")} aria-label="ابزارهای بیشتر ICT"><TerminalIcon name="chevron-down" size={14}/></button></div>
          <div className="ict-toolbar-controls">
            <label className="ict-asset-select"><span className="sr-only">دارایی</span><select value={symbol} onChange={(event) => changeSymbol(event.target.value)} disabled={!symbolOptions.length}>{symbolOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select><TerminalIcon name="chevron-down" size={13}/></label>
            {TIMEFRAMES.map((item) => <button key={item.key} type="button" className={`ict-timeframe-button${timeframeKey(dataset?.timeframe) === item.key ? " is-active" : ""}`} disabled={!timeframeDatasets[item.key]} onClick={() => onSelectTimeframe(item.key)} title={timeframeDatasets[item.key] ? `Switch to ${item.label}` : `No ${item.label} dataset available`}>{item.label}</button>)}
            <button type="button" className="ict-toolbar-icon" onClick={() => setPanelTab("Settings")} aria-label="تنظیمات نمودار"><TerminalIcon name="settings" size={17}/></button>
            <button type="button" className="ict-save-button" onClick={saveLayout}><TerminalIcon name="save" size={14}/>{savedLayout ? "ذخیره شد" : "ذخیره"}</button>
          </div>
        </nav>
      </header>

      <div className="ict-main-workspace">
        <ICTCandlestickChart analysis={analysis} timeframe={timeframe} layers={layers} symbol={symbol} timezone={timezone} activeTool={activeTool} magnetEnabled={magnetEnabled} onToolChange={(tool) => { if (tool === "magnet") { setMagnetEnabled((enabled) => !enabled); if (!magnetEnabled && activeTool === "crosshair") setActiveTool("trendline"); } else setActiveTool(tool); }}/>

        <aside className="ict-tools-panel ict-glass-card" id="ict-tools-panel" aria-label="ابزارهای ICT و سطوح بازار">
          <div className="ict-panel-tabs" role="tablist" aria-label="پنل کناری ICT">
            {(["ICT Tools", "Sessions", "Settings"] as const).map((tab) => <button key={tab} type="button" role="tab" aria-selected={panelTab === tab} className={panelTab === tab ? "is-active" : ""} onClick={() => setPanelTab(tab)}>{faLabel(tab)}</button>)}
          </div>
          {panelTab === "ICT Tools" ? <div className="ict-panel-scroll">
            <section className="ict-side-section"><h3>ساختار بازار</h3><StatLine label="Trend" value={faLabel(marketStructure)} tone={marketStructure === "Uptrend" ? "green" : marketStructure === "Downtrend" ? "red" : "muted"}/><StatLine label="Structure" value={analysis.swings.length >= 4 ? analysis.trend === "Uptrend" ? "HH / HL" : analysis.trend === "Downtrend" ? "LH / LL" : "Mixed" : "Insufficient pivots"} tone="green"/><StatLine label="Last BOS" value={formatICTTime(analysis.structureEvents.filter((event) => event.label === "BOS").at(-1)?.time ?? null)}/><StatLine label="Last CHoCH" value={formatICTTime(analysis.structureEvents.filter((event) => event.label === "CHoCH").at(-1)?.time ?? null)}/><StatLine label="Swing High" value={formatICTPrice(analysis.swingHigh, precision)}/><StatLine label="Swing Low" value={formatICTPrice(analysis.swingLow, precision)}/></section>
            <section className="ict-side-section"><h3>سطوح کلیدی ICT</h3>{zoneLevelRows.map((item) => <div key={item.label} className="ict-level-row"><i style={{ background: item.color }}/><span>{faLabel(item.label)}</span><strong>{item.value}</strong></div>)}</section>
            <section className="ict-side-section"><h3>مناطق نقدینگی</h3><StatLine label="Buy-Side Liquidity" value={formatICTPrice(analysis.buySideLiquidity, precision)} tone="blue"/><StatLine label="Sell-Side Liquidity" value={formatICTPrice(analysis.sellSideLiquidity, precision)} tone="blue"/></section>
          </div> : panelTab === "Sessions" ? <div className="ict-panel-scroll"><section className="ict-side-section"><h3>Trading Sessions · {timezone}</h3>{SESSION_WINDOWS.map((session) => <div key={session.id} className="ict-session-row"><span className="ict-session-symbol" style={{ color: session.color }}><TerminalIcon name={session.icon} size={15}/></span><strong>{faLabel(session.name)}</strong><small>{String(session.start).padStart(2, "0")}:00 – {String(session.end).padStart(2, "0")}:00</small></div>)}</section><section className="ict-side-section"><h3>مناطق کلیدی</h3>{KILL_ZONES.map((zone) => <div key={zone.name} className="ict-session-row"><i className="ict-kill-dot" style={{ background: zone.color }}/><strong>{faLabel(zone.name)}</strong><small>{zone.start} – {zone.end}</small></div>)}</section><p className="ict-side-note">Reference windows are displayed in the selected timezone. Session overlap is intentional.</p></div> : <div className="ict-panel-scroll"><section className="ict-side-section"><h3>تنظیمات سشن</h3><label className="ict-setting-row"><span>منطقه زمانی</span><select value={timezone} onChange={(event) => setTimezone(event.target.value)}><option value="UTC">UTC</option><option value="Europe/London">لندن</option><option value="America/New_York">نیویورک</option><option value="Asia/Dubai">دبی</option></select></label><label className="ict-setting-row"><span>نمایش لایه‌های سشن</span><input type="checkbox" checked={layers.sessions} onChange={() => toggleLayer("sessions")}/></label><p className="ict-side-note">Session bands are calculated from candle timestamps. DST is handled by the selected IANA timezone.</p></section><section className="ict-side-section"><h3>لایه‌های نمودار</h3>{LAYER_ITEMS.map((item) => <button type="button" key={item.key} className="ict-layer-toggle" onClick={() => toggleLayer(item.key)} aria-pressed={layers[item.key]}><i style={{ background: item.color }}/><span>{faLabel(item.label)}</span><b className={layers[item.key] ? "is-on" : ""}/></button>)}</section></div>}
        </aside>

        <div className="ict-right-stack">
          <section className="ict-session-card ict-glass-card" id="ict-session-panel">
            <CardHeader title="سشن‌ها و مناطق کلیدی" icon="clock"/>
            <div className="ict-session-list">{SESSION_WINDOWS.map((session) => <div key={session.id} className="ict-session-item"><span style={{ color: session.color }}><TerminalIcon name={session.icon} size={15}/></span><strong>{faLabel(session.name)}</strong><small>{String(session.start).padStart(2, "0")}:00 – {String(session.end).padStart(2, "0")}:00</small></div>)}</div>
            <div className="ict-card-divider"/><h3 className="ict-subheading">مناطق کلیدی</h3>
            {KILL_ZONES.map((zone) => <div className="ict-kill-row" key={zone.name}><i style={{ background: zone.color }}/><span>{zone.name}</span><small>{zone.start} – {zone.end}</small></div>)}
            <small className="ict-timezone-note">Current candle: {currentSessionHour === null ? "—" : `${Math.floor(currentSessionHour).toString().padStart(2, "0")}:${Math.round((currentSessionHour % 1) * 60).toString().padStart(2, "0")}`} · {timezone}</small>
          </section>
          <section className="ict-concepts-card ict-glass-card">
            <CardHeader title="مفاهیم ICT" icon="layers"/>
            <div className="ict-concept-list">{[
              ["structure", "Market Structure"], ["fvg", "FVG"], ["orderBlocks", "Order Blocks"], ["liquidity", "Liquidity Sweep"], ["sessions", "Sessions"], ["killZones", "Kill Zones"], ["premiumDiscount", "Premium / Discount"],
            ].map(([key, label]) => <button type="button" key={key} className="ict-concept-row" onClick={() => toggleLayer(key as LayerKey)} aria-pressed={layers[key as LayerKey]}><span className="ict-concept-check"><TerminalIcon name="check" size={11}/></span><span>{faLabel(label)}</span><i className={`ict-switch${layers[key as LayerKey] ? " is-on" : ""}`}><b/></i></button>)}</div>
          </section>
        </div>
      </div>

      <div className="ict-analytics-grid">
        <section className="ict-analytics-card ict-glass-card" id="ict-market-structure">
          <CardHeader title="تحلیل ساختار بازار" icon="trend"/>
          <MiniCandleChart candles={analysis.candles} label="Market structure" swings/>
          <div className="ict-mini-metrics"><div><span>ساختار</span><strong>{faLabel(analysis.trend === "Uptrend" ? "Higher Highs / Higher Lows" : analysis.trend === "Downtrend" ? "Lower Highs / Lower Lows" : analysis.trend)}</strong></div><div><span>روند</span><strong className={analysis.trend === "Uptrend" ? "is-green" : analysis.trend === "Downtrend" ? "is-red" : ""}>{faLabel(analysis.trend)}</strong></div><div><span>سطح کلیدی</span><strong className="is-cyan">{formatICTPrice(analysis.latest?.close, precision)}</strong></div></div>
        </section>
        <section className="ict-analytics-card ict-glass-card" id="ict-liquidity-analysis">
          <CardHeader title="تحلیل نقدینگی" icon="wave"/>
          <div className="ict-liquidity-content"><LiquidityHeatmap analysis={analysis}/><div className="ict-liquidity-metrics"><strong>سمت خرید: <b>{formatICTPrice(analysis.buySideLiquidity, precision)}</b></strong><strong>سمت فروش: <b>{formatICTPrice(analysis.sellSideLiquidity, precision)}</b></strong><span>{analysis.liquiditySweeps.length ? `Last sweep: ${analysis.liquiditySweeps.at(-1)?.side === "buy-side" ? "BSL" : "SSL"} · ${formatICTPrice(analysis.liquiditySweeps.at(-1)?.price, precision)}` : "Liquidity Pool Coverage"}</span><div className="ict-progress"><i style={{ width: `${(Number(analysis.buySideLiquidity !== null) + Number(analysis.sellSideLiquidity !== null)) * 50}%` }}/></div><small>{Number(analysis.buySideLiquidity !== null) + Number(analysis.sellSideLiquidity !== null)} / 2 swing pools identified</small></div></div>
          <small className="ict-proxy-note">{analysis.volumeAvailable ? `OHLC + ${analysis.volumeSource === "real_volume" ? "real" : "tick"} volume proxy · not order-book depth` : "Price-range proxy · no L2 / depth feed connected"}</small>
        </section>
        <section className="ict-analytics-card ict-glass-card" id="ict-fvg-ob">
          <CardHeader title="گپ ارزش منصفانه و بلوک‌های سفارش" icon="layers"/>
          <MiniCandleChart candles={analysis.candles} label="FVG / Order Block"/>
          <div className="ict-zone-legend">{[
            { label: "Bullish FVG", zone: analysis.zones.filter((zone) => zone.kind === "FVG" && zone.direction === "bullish").at(-1), color: "#168BFF" },
            { label: "Bearish FVG", zone: analysis.zones.filter((zone) => zone.kind === "FVG" && zone.direction === "bearish").at(-1), color: "#FF465D" },
            { label: "Bullish OB", zone: analysis.zones.filter((zone) => zone.kind === "OB" && zone.direction === "bullish").at(-1), color: "#945BFF" },
            { label: "Bearish OB", zone: analysis.zones.filter((zone) => zone.kind === "OB" && zone.direction === "bearish").at(-1), color: "#D946EF" },
          ].map((item) => <div key={item.label}><i style={{ background: item.color }}/><span>{faLabel(item.label)}</span><strong>{item.zone ? `${formatICTPrice(item.zone.lower, precision)} – ${formatICTPrice(item.zone.upper, precision)}` : "—"}</strong></div>)}</div>
        </section>
        <section className="ict-analytics-card ict-kill-focus-card ict-glass-card" id="ict-kill-zone-focus">
          <CardHeader title="تمرکز بر مناطق کلیدی" icon="clock"/>
          <SessionHeatmap analysis={analysis} timezone={timezone}/>
        </section>
        <section className="ict-analytics-card ict-confluence-card ict-glass-card">
          <CardHeader title="همگرایی ICT" icon="target"/>
          <div className="ict-confluence-main"><DonutGauge value={confluenceScore} size={98} label="Rules"/><div><strong>{confluenceScore === null ? "Unavailable" : confluenceScore >= 70 ? "High Confluence" : confluenceScore >= 40 ? "Moderate Confluence" : "Low Confluence"}</strong><small>شاخص مبتنی بر قواعد؛ نه احتمال برد</small></div></div>
          <div className="ict-confluence-checks">{confluenceItems.map((item) => <div key={item.label} className={item.result === null ? "is-unknown" : item.result ? "is-confirmed" : "is-unconfirmed"}><TerminalIcon name={item.result ? "check" : item.result === null ? "minus" : "alert"} size={13}/><span>{faLabel(item.label)}</span></div>)}</div>
        </section>
      </div>

      <div className="ict-bottom-grid">
        <section className="ict-trade-table-card ict-glass-card">
          <div className="ict-bottom-heading"><h2>عملکرد استراتژی</h2><label><span className="sr-only">فیلتر ایده‌های معاملاتی</span><select value={setupFilter} onChange={(event) => setSetupFilter(event.target.value)}><option>همه</option><option>خرید</option><option>فروش</option><option>FVG</option><option>بلوک سفارش</option></select></label></div>
          <div className="ict-note-tabs" role="tablist" aria-label="Trade idea views">{(["Trade Ideas", "Active Setups", "Historical", "Watchlist"] as const).map((tab) => <button type="button" key={tab} role="tab" aria-selected={noteTab === tab} className={noteTab === tab ? "is-active" : ""} onClick={() => setNoteTab(tab)}>{faLabel(tab)}</button>)}</div>
          <div className="ict-table-wrap">
            <table className="ict-trade-table">
              <thead><tr><th>#</th><th>نماد</th><th>نوع</th><th>الگو</th><th>بازه زمانی</th><th>محدوده ورود</th><th>SL</th><th>TP</th><th>RR</th><th>اطمینان</th><th>وضعیت</th></tr></thead>
              <tbody>
                {noteTab === "Watchlist" ? <>{[{ label: "Buy-Side Liquidity", price: analysis.buySideLiquidity }, { label: "Sell-Side Liquidity", price: analysis.sellSideLiquidity }, { label: "POC", price: analysis.valueArea?.poc ?? null }].filter((item) => item.price !== null).map((item, index) => <tr key={item.label}><td>{index + 1}</td><td>{symbol}</td><td>سطح</td><td>{item.label}</td><td>{timeframe}</td><td>{formatICTPrice(item.price, precision)}</td><td>—</td><td>—</td><td>—</td><td title="مدل کالیبره‌شده‌ای برای اطمینان وجود ندارد">—</td><td><span className="ict-status-badge is-watching">در حال رصد</span></td></tr>)}</> : filteredSetups.filter((setup) => setupFilter === "All" || setup.direction === setupFilter || setup.kind === setupFilter).slice(0, 3).map((setup, index) => <SetupRow key={setup.id} setup={setup} index={index + 1} symbol={symbol} precision={precision}/>) }
                {noteTab !== "Watchlist" && !filteredSetups.some((setup) => setupFilter === "All" || setup.direction === setupFilter || setup.kind === setupFilter) ? <tr><td colSpan={11} className="ict-table-empty">{bars.length < 3 ? "Select a Dataset with at least three OHLC bars to calculate ICT zones." : "No qualifying FVG / Order Block setup was detected in the selected history."}</td></tr> : null}
              </tbody>
            </table>
          </div>
          <div className="ict-table-footnote">نامزدهای ICT بر اساس قواعد و از این مجموعه‌داده استخراج شده‌اند. میزان اطمینان کالیبره نشده و بیانگر احتمال نیست؛ حد ضرر و هدف صرفاً سطوح ساختاری هستند.</div>
        </section>

        <section className="ict-notes-card ict-glass-card">
          <CardHeader title="یادداشت‌ها و ژورنال" icon="journal"/>
          <textarea value={noteText} readOnly={isReadOnly} onChange={(event) => { setNoteText(event.target.value); setNotesMessage(""); setNoteSaved(false); }} placeholder="یادداشت تحلیل خود را وارد کنید..." aria-label="یادداشت‌های تحلیل" maxLength={12000}/>
          {attachedChart ? <div className="ict-attachment-chip"><TerminalIcon name="paper" size={13}/><span>تصویر نمودار پیوست شد</span><button type="button" onClick={() => setAttachedChart(null)} disabled={isReadOnly} aria-label="حذف پیوست نمودار">×</button></div> : null}
          <div className="ict-note-actions"><div className="ict-note-utility"><button type="button" onClick={startVoiceNote} disabled={isReadOnly} className={voiceRecording ? "is-recording" : ""} aria-label={voiceRecording ? "Voice note recording" : "Add voice note"} title="یادداشت صوتی"><TerminalIcon name="activity" size={15}/></button><button type="button" onClick={addTimestamp} disabled={isReadOnly} aria-label="درج زمان UTC" title="درج زمان UTC"><TerminalIcon name="clock" size={15}/></button></div><button type="button" className="ict-save-note" onClick={saveNote} disabled={isReadOnly || !noteText.trim() && !attachedChart}><TerminalIcon name="save" size={13}/>{noteSaved ? "Saved" : "Save Note"}</button><button type="button" className="ict-attach-chart" onClick={attachChart} disabled={isReadOnly || !analysis.latest}><TerminalIcon name="paper" size={13}/>پیوست نمودار</button></div>
          {notesMessage ? <p className="ict-notes-message" role="status">{notesMessage}</p> : isReadOnly ? <p className="ict-notes-message">دسترسی فقط‌خواندنی: امکان ذخیره یادداشت با این حساب وجود ندارد.</p> : null}
        </section>
      </div>

      <footer className="ict-data-footer"><span><i className={dataset ? "is-ready" : ""}/>{dataset ? `${dataset.symbol} · ${dataset.timeframe} · ${dataset.bar_count.toLocaleString("en-US")} bars` : "No Dataset selected"}</span><span>Structure / FVG / OB derived from OHLC · {analysis.volumeAvailable ? `${analysis.volumeSource} available` : "volume unavailable"} · Session calculations: {timezone}</span></footer>
      {isLoadingBars ? <div className="ict-loading-overlay"><span className="ict-loading-spinner"/>در حال بارگذاری تاریخچه بازار انتخاب‌شده…</div> : null}
      {!dataset ? <div className="ict-no-dataset-banner"><TerminalIcon name="database" size={16}/><strong>هیچ مجموعه‌داده بازاری انتخاب نشده است.</strong><span>برای بارگذاری محیط تحلیل ICT، یک مجموعه‌داده انتخاب یا وارد کنید.</span></div> : null}
    </div>
  </section>;
}

function SetupRow({ setup, index, symbol, precision }: { setup: ICTSetup; index: number; symbol: string; precision: number }) {
  const typeClass = setup.direction === "Buy" ? "is-buy" : "is-sell";
  const statusClass = setup.status.toLowerCase();
  return <tr><td>{index}</td><td>{symbol}</td><td><span className={`ict-trade-type ${typeClass}`}>{faLabel(setup.direction)}</span></td><td>{faLabel(setup.kind)}</td><td>{formatTimeframe(setup.timeframe)}</td><td>{formatICTPrice(setup.lower, precision)} – {formatICTPrice(setup.upper, precision)}</td><td>{formatICTPrice(setup.stopLoss, precision)}</td><td>{formatICTPrice(setup.takeProfit, precision)}</td><td>{setup.riskReward === null ? "—" : setup.riskReward.toFixed(2)}</td><td title="مدل کالیبره‌شده‌ای برای اطمینان وجود ندارد">—</td><td><span className={`ict-status-badge is-${statusClass}`}>{faLabel(setup.status)}</span></td></tr>;
}
