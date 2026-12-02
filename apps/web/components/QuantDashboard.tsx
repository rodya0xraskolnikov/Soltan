"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Dataset, MarketBar } from "@/lib/types";

type GlyphName =
  | "home" | "chart" | "target" | "trend" | "news" | "settings" | "search" | "bell" | "moon"
  | "arrow" | "caret" | "pulse" | "brain" | "calendar" | "globe" | "shield" | "clock" | "plus"
  | "database" | "layers" | "signals" | "risk" | "operation" | "spark" | "refresh" | "sliders";

function Glyph({ name, size = 16 }: { name: GlyphName; size?: number }) {
  const paths: Record<GlyphName, string> = {
    home: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6",
    chart: "M3 3v18h18M6 15l4-5 4 3 6-8",
    target: "M12 3v3m0 12v3M3 12h3m12 0h3M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-3a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
    trend: "M3 17 9 11l4 4 8-9M15 6h6v6",
    news: "M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
    search: "M20 20l-4.3-4.3M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
    bell: "M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
    moon: "M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z",
    arrow: "M4 12h15m-6-6 6 6-6 6",
    caret: "m7 10 5 5 5-5",
    pulse: "M2 12h4l3-7 5 14 3-7h5",
    brain: "M9 4a3 3 0 0 0-5 2 4 4 0 0 0 0 7 4 4 0 0 0 5 6m6-15a3 3 0 0 1 5 2 4 4 0 0 1 0 7 4 4 0 0 1-5 6M9 4v16m6-16v16M9 9h6m-6 6h6",
    calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
    globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20",
    shield: "M12 3 20 6v5c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6zM9 12l2 2 4-5",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2",
    plus: "M12 5v14M5 12h14",
    database: "M12 3c5 0 9 1.3 9 3s-4 3-9 3-9-1.3-9-3 4-3 9-3ZM3 6v12c0 1.7 4 3 9 3s9-1.3 9-3V6M3 12c0 1.7 4 3 9 3s9-1.3 9-3",
    layers: "m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5",
    signals: "M4 18 9 13l3 3 8-9M15 7h5v5",
    risk: "M12 3 21 20H3L12 3ZM12 9v5m0 3h.01",
    operation: "M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01M12 7h4M12 17h4",
    spark: "m12 3 1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7L12 3Zm7 12 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z",
    refresh: "M20 7v5h-5M4 17v-5h5M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5A7 7 0 0 0 18.5 15",
    sliders: "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-4 0v6",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function Sparkline({ values, down = false }: { values?: number[]; down?: boolean }) {
  const points = useMemo(() => {
    if (!values || values.length < 2) return "";
    const low = Math.min(...values);
    const high = Math.max(...values);
    const span = high - low || 1;
    return values.map((value, index) => `${(index / (values.length - 1)) * 92 + 2},${5 + ((high - value) / span) * 46}`).join(" ");
  }, [values]);
  if (!points) return <span className="qd-spark-empty" aria-label="دادهٔ نمودار در دسترس نیست">—</span>;
  return <svg className="qd-sparkline" viewBox="0 0 96 58" preserveAspectRatio="none" role="img" aria-label="نمودار کوچک از قیمت‌های دریافت‌شده"><polyline points={points} fill="none" stroke={down ? "#ff4d69" : "#00d5b8"} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

function RingGauge({ value, color = "#0bd3b0", compact = false }: { value: number; color?: string; compact?: boolean }) {
  const safeValue = Math.max(0, Math.min(100, value));
  const radius = compact ? 23 : 42;
  const circumference = 2 * Math.PI * radius;
  const progress = circumference * (safeValue / 100) * 0.76;
  return <svg className={compact ? "qd-ring qd-ring-small" : "qd-ring"} viewBox={compact ? "0 0 60 60" : "0 0 104 104"} aria-label={`${safeValue} درصد`}>
    <circle cx={compact ? 30 : 52} cy={compact ? 30 : 52} r={radius} fill="none" stroke="#122c41" strokeWidth={compact ? 5 : 8} strokeDasharray={`${circumference * 0.76} ${circumference * 0.24}`} transform={`rotate(135 ${compact ? 30 : 52} ${compact ? 30 : 52})`} strokeLinecap="round" />
    <circle cx={compact ? 30 : 52} cy={compact ? 30 : 52} r={radius} fill="none" stroke={color} strokeWidth={compact ? 5 : 8} strokeDasharray={`${progress} ${circumference - progress}`} transform={`rotate(135 ${compact ? 30 : 52} ${compact ? 30 : 52})`} strokeLinecap="round" />
  </svg>;
}

type Candle = { open: number; high: number; low: number; close: number; volume: number | null; timestamp: string };
function formatPrice(value: number | null | undefined, decimals = 2) {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}
function formatDate(value?: string | null, withTime = true) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", withTime
    ? { timeZone: "UTC", dateStyle: "short", timeStyle: "short" }
    : { timeZone: "UTC", dateStyle: "medium" }).format(date);
}
function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" }).format(date);
}
function timeframeLabel(value?: string | null) {
  const labels: Record<string, string> = { M1: "1m", M5: "5m", M15: "15m", M30: "30m", H1: "1H", H4: "4H", D1: "1D" };
  return value ? labels[value] ?? value : "—";
}
function timeframeBarsPerDay(value?: string | null) {
  const barsPerDay: Record<string, number> = { M1: 1440, M5: 288, M15: 96, M30: 48, H1: 24, H4: 6, D1: 1 };
  return barsPerDay[value ?? ""] ?? 96;
}

function DashboardCandles({ bars, timeframe, symbol, period, showEma }: { bars: MarketBar[]; timeframe: string; symbol: string; period: string; showEma: boolean }) {
  const candles = useMemo<Candle[]>(() => bars.map((bar) => ({
    open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close),
    volume: bar.real_volume != null && Number(bar.real_volume) > 0 ? Number(bar.real_volume) : bar.tick_volume != null && Number(bar.tick_volume) > 0 ? Number(bar.tick_volume) : null,
    timestamp: bar.timestamp_utc,
  })).filter((bar) => [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)), [bars]);

  if (!candles.length) {
    return <div className="qd-chart-empty"><Glyph name="chart" size={28} /><strong>داده‌ای برای رسم نمودار وجود ندارد</strong><span>یک Dataset معتبر انتخاب کنید یا از بخش مدیریت داده، کندل‌ها را وارد کنید. هیچ قیمت ساختگی نمایش داده نمی‌شود.</span></div>;
  }
  const values = candles.flatMap((candle) => [candle.high, candle.low]);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = Math.max((rawMax - rawMin) * 0.08, Math.abs(rawMax || 1) * 0.0001, 0.00001);
  const minPrice = rawMin - padding;
  const maxPrice = rawMax + padding;
  const left = 14;
  const top = 14;
  const plotWidth = 528;
  const plotHeight = 192;
  const scaleY = (price: number) => top + ((maxPrice - price) / (maxPrice - minPrice || 1)) * plotHeight;
  const displayedIndices = candles.length <= 62
    ? candles.map((_, index) => index)
    : Array.from({ length: 62 }, (_, index) => Math.round((index * (candles.length - 1)) / 61));
  const displayedCandles = displayedIndices.map((index) => candles[index]);
  const step = plotWidth / Math.max(displayedCandles.length, 1);
  const bodyWidth = Math.max(2.6, Math.min(5.1, step * 0.62));
  const volumeValues = candles.map((candle) => candle.volume ?? 0);
  const maxVolume = Math.max(...volumeValues, 0);
  const hasVolume = maxVolume > 0;
  const volumes = volumeValues.map((volume) => hasVolume ? Math.max(1, (volume / maxVolume) * 24) : 0);
  const emaSeries = (windowSize: number) => {
    const alpha = 2 / (windowSize + 1);
    let previous = candles[0].close;
    return candles.map((candle, index) => {
      previous = index === 0 ? candle.close : candle.close * alpha + previous * (1 - alpha);
      return previous;
    });
  };
  const emaPath = (windowSize: number) => {
    const emaValues = emaSeries(windowSize);
    return displayedIndices.map((sourceIndex, displayedIndex) => `${displayedIndex === 0 ? "M" : "L"}${left + displayedIndex * step + step / 2} ${scaleY(emaValues[sourceIndex])}`).join(" ");
  };
  const gridValues = Array.from({ length: 6 }, (_, index) => maxPrice - ((maxPrice - minPrice) * index) / 5);
  const last = candles[candles.length - 1];
  const delta = last.close - last.open;
  const deltaPercent = last.open ? (delta / last.open) * 100 : 0;
  const dateIndices = [0, Math.round((displayedCandles.length - 1) * 0.2), Math.round((displayedCandles.length - 1) * 0.4), Math.round((displayedCandles.length - 1) * 0.6), Math.round((displayedCandles.length - 1) * 0.8), displayedCandles.length - 1];
  const labels = [...new Set(dateIndices)].map((index) => ({ index, label: new Intl.DateTimeFormat("fa-IR", timeframe === "D1" ? { month: "short", day: "2-digit", timeZone: "UTC" } : { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(displayedCandles[index].timestamp)) }));
  return <div className="qd-chart-svg-wrap">
    <div className="qd-chart-tape"><span><bdi>{symbol || "—"}</bdi> <i>◉</i> {timeframeLabel(timeframe)} · {period}</span><span>O <bdi>{formatPrice(last.open, 5)}</bdi></span><span>H <bdi>{formatPrice(last.high, 5)}</bdi></span><span>L <bdi>{formatPrice(last.low, 5)}</bdi></span><span>C <bdi>{formatPrice(last.close, 5)}</bdi></span><strong className={delta >= 0 ? "qd-up-text" : "qd-down-text"}>{delta >= 0 ? "+" : "−"}{formatPrice(Math.abs(delta), 5)} ({deltaPercent >= 0 ? "+" : "−"}{Math.abs(deltaPercent).toFixed(3)}%)</strong></div>
    <svg className="qd-candles-svg" viewBox="0 0 650 282" role="img" aria-label={`نمودار کندل‌های دیتاست ${symbol} در ${timeframeLabel(timeframe)}`} preserveAspectRatio="none">
      <defs><linearGradient id="qd-volume-fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#00bba8" stopOpacity="0.45"/><stop offset="1" stopColor="#00bba8" stopOpacity="0.06"/></linearGradient></defs>
      <rect x="0" y="0" width="650" height="282" fill="#031526" />
      {gridValues.map((value, index) => <g key={`h-${index}`}><line x1="0" y1={scaleY(value)} x2="592" y2={scaleY(value)} stroke="#133149" strokeWidth="0.7"/><text x="642" y={scaleY(value) + 3} textAnchor="end" className="qd-axis-label">{formatPrice(value, 5)}</text></g>)}
      {Array.from({ length: 12 }, (_, index) => <line key={`v-${index}`} x1={index * 48 + 8} y1="8" x2={index * 48 + 8} y2="254" stroke="#102a40" strokeWidth="0.7" />)}
      {showEma ? <><path d={emaPath(20)} fill="none" stroke="#f04e72" strokeWidth="1.15" opacity="0.9" /><path d={emaPath(50)} fill="none" stroke="#437cff" strokeWidth="1.15" opacity="0.95" /></> : null}
      {displayedCandles.map((candle, index) => {
        const x = left + index * step + step / 2;
        const sourceIndex = displayedIndices[index];
        const isUp = candle.close >= candle.open;
        const color = isUp ? "#00d5b7" : "#fa5267";
        const openY = scaleY(candle.open);
        const closeY = scaleY(candle.close);
        const bodyY = Math.min(openY, closeY);
        const bodyH = Math.max(1.5, Math.abs(closeY - openY));
        const volumeH = volumes[sourceIndex];
        return <g key={`candle-${candle.timestamp}-${index}`}>
          <line x1={x} y1={scaleY(candle.high)} x2={x} y2={scaleY(candle.low)} stroke={color} strokeWidth="1" />
          <rect x={x - bodyWidth / 2} y={bodyY} width={bodyWidth} height={bodyH} rx="0.3" fill={color} />
          {hasVolume ? <rect x={x - bodyWidth / 2} y={260 - volumeH} width={bodyWidth} height={volumeH} fill={isUp ? "url(#qd-volume-fade)" : "#f0526639"} opacity="0.88" /> : null}
        </g>;
      })}
      <line x1="0" y1={scaleY(last.close)} x2="594" y2={scaleY(last.close)} stroke="#00d4b5" strokeDasharray="3 3" strokeWidth="0.8" opacity="0.65" />
      <rect x="594" y={scaleY(last.close) - 9} width="55" height="18" rx="2" fill="#00bfa6" />
      <text x="621" y={scaleY(last.close) + 3} textAnchor="middle" fill="#001b24" fontSize="9" fontWeight="700">{formatPrice(last.close, 5)}</text>
      <line x1="0" y1="260" x2="594" y2="260" stroke="#18364b" strokeWidth="0.8" />
      {labels.map(({ index, label }, labelIndex) => <text key={`${index}-${labelIndex}`} x={left + index * step + step / 2} y="276" textAnchor="middle" fill="#90a8bc" fontSize="9">{label}</text>)}
      {showEma ? <><text x="585" y="22" textAnchor="end" fill="#f04e72" fontSize="10">EMA 20</text><text x="585" y="35" textAnchor="end" fill="#80aaff" fontSize="10">EMA 50</text></> : null}
    </svg>
    <div className="qd-chart-meta-row"><span>{candles.length.toLocaleString("en-US")} کندل در بازه · {displayedCandles.length.toLocaleString("en-US")} کندل رسم‌شده</span><span>{formatDate(candles[0]?.timestamp)} — {formatDate(last.timestamp)}</span><span>{hasVolume ? "حجم از Dataset" : "حجم در Dataset موجود نیست"}</span></div>
  </div>;
}

type MarketSnapshot = {
  symbol: string; sourceSymbol: string; label: string; market: "کالاها" | "فارکس" | "کریپتو"; icon: string; decimals: number;
  status: "available" | "unavailable"; price: number | null; changePct: number | null; lastBarTime: string | null; closes: number[]; error?: string;
};
type MarketApiResponse = { source: string; asOf: string; status: "available" | "partial" | "unavailable"; available: number; total: number; items: MarketSnapshot[]; notice: string };
type WorkspaceLayout = "standard" | "wide" | "rail-left";

type WorkspaceEvent = { id: string; category: "داده" | "استراتژی" | "سیستم"; time: string; title: string; detail: string; tone: "high" | "medium" | "low"; badge: string };

type DashboardProps = {
  selectedDataset: Dataset | null;
  datasets: Dataset[];
  bars: MarketBar[];
  datasetsCount: number;
  backtestsCount: number;
  apiState: "online" | "offline" | "checking";
  databaseConnected: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  onLoadDemo: () => void;
  onSelectDataset: (id: string) => void;
};

const PERIOD_OPTIONS = ["1D", "5D", "1M", "3M", "6M", "1Y", "5Y", "All"];
const TIMEFRAME_ORDER = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];

export default function QuantDashboard({ selectedDataset, datasets, bars, datasetsCount, backtestsCount, apiState, databaseConnected, isRefreshing, onRefresh, onLoadDemo, onSelectDataset }: DashboardProps) {
  const [activeTab, setActiveTab] = useState("market");
  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayout>("standard");
  const [layoutPreferenceLoaded, setLayoutPreferenceLoaded] = useState(false);
  const [activeMarketFilter, setActiveMarketFilter] = useState("همه");
  const [activeNewsFilter, setActiveNewsFilter] = useState("همه");
  const [activePeriod, setActivePeriod] = useState("1D");
  const [dashboardEmaEnabled, setDashboardEmaEnabled] = useState(true);
  const [predictionRange, setPredictionRange] = useState("کوتاه‌مدت");
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [clockText, setClockText] = useState("--:--");
  const [marketPayload, setMarketPayload] = useState<MarketApiResponse | null>(null);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState("");
  const [reportTab, setReportTab] = useState<"summary" | "quality" | "range">("summary");

  const refreshMarketSnapshots = useCallback(async () => {
    setMarketLoading(true);
    setMarketError("");
    try {
      const response = await fetch("/api/tradingview/watchlist", { cache: "no-store" });
      const payload = await response.json() as MarketApiResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? `Market data request failed (${response.status})`);
      setMarketPayload(payload);
      if (payload.available === 0) setMarketError("هیچ‌کدام از نمادهای واچ‌لیست از منبع فعلی داده دریافت نکردند.");
    } catch (error) {
      setMarketError(error instanceof Error ? error.message : "اتصال به منبع دادهٔ بازار ناموفق بود.");
    } finally {
      setMarketLoading(false);
    }
  }, []);

  useEffect(() => {
    const updateClock = () => setClockText(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()));
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem("xau-quant-dashboard-layout:v1");
        if (saved === "standard" || saved === "wide" || saved === "rail-left") setWorkspaceLayout(saved);
      } catch { /* Preferences are optional; dashboard stays functional without storage. */ }
      setLayoutPreferenceLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!layoutPreferenceLoaded) return;
    try { window.localStorage.setItem("xau-quant-dashboard-layout:v1", workspaceLayout); }
    catch { /* The in-memory layout still works when storage is disabled. */ }
  }, [layoutPreferenceLoaded, workspaceLayout]);

  const cycleWorkspaceLayout = useCallback(() => {
    setWorkspaceLayout((current) => current === "standard" ? "wide" : current === "wide" ? "rail-left" : "standard");
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void refreshMarketSnapshots(); });
    const timer = window.setInterval(() => { void refreshMarketSnapshots(); }, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [refreshMarketSnapshots]);

  const numericBars = useMemo(() => bars.map((bar) => ({
    timestamp: bar.timestamp_utc,
    open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close),
    tickVolume: bar.tick_volume == null ? null : Number(bar.tick_volume),
    realVolume: bar.real_volume == null ? null : Number(bar.real_volume),
    isClosed: bar.is_closed,
  })).filter((bar) => [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)), [bars]);

  const analysis = useMemo(() => {
    const selectedCount = predictionRange === "کوتاه‌مدت" ? 12 : predictionRange === "میان‌مدت" ? 50 : 120;
    const recent = numericBars.slice(-Math.min(selectedCount, numericBars.length));
    if (!recent.length) return null;
    const last = recent[recent.length - 1];
    const earlier = recent[Math.max(0, recent.length - Math.min(20, recent.length))];
    const netChange = earlier.close ? ((last.close - earlier.close) / Math.abs(earlier.close)) * 100 : 0;
    const averageRange = recent.reduce((sum, candle) => sum + Math.max(0, candle.high - candle.low), 0) / recent.length;
    const resistance = recent.reduce((best, candle) => Math.max(best, candle.high), Number.NEGATIVE_INFINITY);
    const support = recent.reduce((best, candle) => Math.min(best, candle.low), Number.POSITIVE_INFINITY);
    const bullish = recent.filter((candle) => candle.close > candle.open).length;
    const bearish = recent.filter((candle) => candle.close < candle.open).length;
    const neutral = Math.max(0, recent.length - bullish - bearish);
    const total = Math.max(1, recent.length);
    const bullishPct = Math.round((bullish / total) * 100);
    const bearishPct = Math.round((bearish / total) * 100);
    const neutralPct = Math.max(0, 100 - bullishPct - bearishPct);
    const direction = Math.abs(netChange) < 0.015 ? "خنثی" : netChange > 0 ? "صعودی" : "نزولی";
    const lastBar = bars[bars.length - 1] ?? null;
    const issues = selectedDataset ? Object.values((selectedDataset.quality_summary.issue_counts ?? {}) as Record<string, number>).reduce((sum: number, count) => sum + (Number(count) || 0), 0) : 0;
    return { recent, last, netChange, averageRange, resistance, support, bullish, bearish, neutral, bullishPct, bearishPct, neutralPct, direction, lastBar, issues };
  }, [bars, numericBars, predictionRange, selectedDataset]);

  const activeDatasetTimeframes = useMemo(() => selectedDataset
    ? [...new Set(datasets.filter((dataset) => dataset.symbol === selectedDataset.symbol).map((dataset) => dataset.timeframe))].sort((a, b) => TIMEFRAME_ORDER.indexOf(a) - TIMEFRAME_ORDER.indexOf(b))
    : [...new Set(datasets.map((dataset) => dataset.timeframe))].sort((a, b) => TIMEFRAME_ORDER.indexOf(a) - TIMEFRAME_ORDER.indexOf(b)), [datasets, selectedDataset]);

  const chartBars = useMemo(() => {
    if (!numericBars.length) return [] as MarketBar[];
    const periodMultiplier: Record<string, number> = { "1D": 1, "5D": 5, "1M": 22, "3M": 66, "6M": 132, "1Y": 252, "5Y": 1260 };
    const count = activePeriod === "All" ? numericBars.length : timeframeBarsPerDay(selectedDataset?.timeframe) * (periodMultiplier[activePeriod] ?? 1);
    const availableCount = Math.min(numericBars.length, Math.max(1, count));
    return bars.slice(-availableCount);
  }, [activePeriod, bars, numericBars, selectedDataset?.timeframe]);

  const actualBarCount = selectedDataset ? bars.length.toLocaleString("en-US") : "—";
  const latestBar = bars.length ? bars[bars.length - 1] : null;
  const activeSymbol = selectedDataset?.symbol ?? "";
  const selectedSymbolDatasets = useMemo(() => datasets.filter((dataset) => dataset.symbol === activeSymbol), [datasets, activeSymbol]);
  const marketRows = marketPayload?.items ?? [];
  const filteredMarkets = marketRows.filter((row) => activeMarketFilter === "همه" || row.market === activeMarketFilter);

  const workspaceEvents = useMemo<WorkspaceEvent[]>(() => {
    const events: WorkspaceEvent[] = [];
    const now = new Date().toISOString();
    if (!selectedDataset) {
      events.push({ id: "no-dataset", category: "داده", time: now, title: "Dataset فعالی انتخاب نشده است", detail: "برای محاسبهٔ شاخص‌ها و سناریوها، یک Dataset از بخش مدیریت داده انتخاب کنید.", tone: "medium", badge: "ACTION" });
    } else {
      events.push({ id: `dataset-${selectedDataset.id}`, category: "داده", time: selectedDataset.end_time_utc, title: `Dataset فعال: ${selectedDataset.name}`, detail: `${selectedDataset.symbol} · ${selectedDataset.timeframe} · ${selectedDataset.bar_count.toLocaleString("en-US")} کندل`, tone: selectedDataset.quality_status === "VALIDATED" ? "low" : "medium", badge: selectedDataset.quality_status === "VALIDATED" ? "VALID" : "CHECK" });
      const issueCount = Object.values((selectedDataset.quality_summary.issue_counts ?? {}) as Record<string, number>).reduce((sum: number, count) => sum + (Number(count) || 0), 0);
      if (issueCount > 0 || selectedDataset.quality_status === "WARNING") {
        events.push({ id: `quality-${selectedDataset.id}`, category: "داده", time: selectedDataset.created_at, title: "نیاز به بررسی کیفیت داده", detail: `${issueCount.toLocaleString("en-US")} مورد کیفیتی در گزارش Dataset ثبت شده است؛ پیش از بک‌تست جزئیات را بررسی کنید.`, tone: "high", badge: "CHECK" });
      } else {
        events.push({ id: `quality-ok-${selectedDataset.id}`, category: "داده", time: selectedDataset.created_at, title: "گزارش کیفیت Dataset", detail: "در خلاصهٔ ثبت‌شده مورد کیفیتی گزارش نشده است؛ این وضعیت جایگزین اعتبارسنجی مستقل داده نیست.", tone: "low", badge: "INFO" });
      }
    }
    if (backtestsCount > 0) events.push({ id: "backtests", category: "استراتژی", time: now, title: "سوابق بک‌تست موجود است", detail: `${backtestsCount.toLocaleString("en-US")} اجرای بک‌تست در فهرست اخیر دریافت شده است. برای مشاهدهٔ نتایج وارد بخش بک‌تست شوید.`, tone: "low", badge: "READY" });
    if (apiState !== "online") events.push({ id: "api-status", category: "سیستم", time: now, title: apiState === "checking" ? "وضعیت API در حال بررسی است" : "اتصال API برقرار نیست", detail: "تا بازیابی سرویس، دادهٔ بازار یا گزارش تازه‌ای فرض نمی‌شود.", tone: apiState === "offline" ? "high" : "medium", badge: apiState === "offline" ? "OFFLINE" : "WAIT" });
    if (!databaseConnected) events.push({ id: "db-status", category: "سیستم", time: now, title: "وضعیت پایگاه داده تأیید نشده است", detail: "وضعیت اتصال را با دکمهٔ به‌روزرسانی کنترل کنید.", tone: "medium", badge: "CHECK" });
    if (selectedDataset && selectedDataset.classification === "SYNTHETIC") events.push({ id: "synthetic-dataset", category: "داده", time: selectedDataset.created_at, title: "Dataset آزمایشی است", detail: "نتایج این Dataset را به‌عنوان عملکرد بازار واقعی یا شواهد معاملاتی استفاده نکنید.", tone: "high", badge: "QA" });
    return events.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
  }, [apiState, backtestsCount, databaseConnected, selectedDataset]);
  const filteredEvents = workspaceEvents.filter((event) => activeNewsFilter === "همه" || event.category === activeNewsFilter);

  const fundamentalTitle = selectedDataset?.name ?? "Dataset انتخاب نشده";
  const closedBarCount = selectedDataset?.quality_summary.closed_bars ?? numericBars.filter((bar) => bar.isClosed === true).length;
  const openBarCount = selectedDataset?.quality_summary.open_bars ?? numericBars.filter((bar) => bar.isClosed === false).length;

  function jumpTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function onChooseSymbol(symbol: string) {
    const next = datasets.find((dataset) => dataset.symbol === symbol);
    if (next) onSelectDataset(next.id);
  }

  function onChooseTimeframe(timeframe: string) {
    const next = selectedSymbolDatasets.find((dataset) => dataset.timeframe === timeframe);
    if (next) onSelectDataset(next.id);
  }

  function priceSpanText(low: number | undefined, high: number | undefined) {
    if (!analysis || low === undefined || high === undefined) return "—";
    return `${formatPrice(Math.min(low, high), 5)} – ${formatPrice(Math.max(low, high), 5)}`;
  }

  const horizonMultiplier = predictionRange === "کوتاه‌مدت" ? 1 : predictionRange === "میان‌مدت" ? 2 : 4;
  const referencePrice = analysis?.last.close;
  const scenarioUp = referencePrice !== undefined && analysis ? referencePrice + analysis.averageRange * horizonMultiplier : undefined;
  const scenarioDown = referencePrice !== undefined && analysis ? referencePrice - analysis.averageRange * horizonMultiplier : undefined;

  return (
    <section className={`qd-dashboard qd-layout-${workspaceLayout}`} dir="rtl" id="overview" aria-label="مرکز تحلیل بازار">
      <div className="qd-workspace">
        <div className="qd-primary-column">
          <header className="qd-analysis-header">
            <div className="qd-title-group">
              <div className="qd-analysis-logo" aria-hidden="true"><span /><i /><b /></div>
              <div className="qd-page-title"><h1>تحقیق و تحلیل</h1><p>شاخص‌ها و سناریوها از Dataset انتخابی محاسبه می‌شوند؛ بدون داده، مقدار ساختگی نمایش داده نمی‌شود.</p></div>
            </div>
            <div className="qd-analysis-controls">
              <label className="qd-select qd-symbol-select"><span className="qd-gold-coin">◈</span><select aria-label="نماد Dataset فعال" value={activeSymbol} onChange={(event) => onChooseSymbol(event.target.value)} disabled={!datasets.length}><option value="">انتخاب نماد</option>{[...new Set(datasets.map((dataset) => dataset.symbol))].map((symbol) => <option key={symbol} value={symbol}>{symbol}</option>)}</select><Glyph name="caret" size={12} /></label>
              <label className="qd-select qd-timeframe"><select aria-label="تایم‌فریم Dataset فعال" value={selectedDataset?.timeframe ?? ""} onChange={(event) => onChooseTimeframe(event.target.value)} disabled={!activeDatasetTimeframes.length}><option value="">TF</option>{activeDatasetTimeframes.map((timeframe) => <option key={timeframe} value={timeframe}>{timeframeLabel(timeframe)}</option>)}</select><Glyph name="caret" size={12} /></label>
              <button type="button" className="qd-outline-button" onClick={() => jumpTo("strategy-section")}><Glyph name="sliders" size={13} /> تنظیمات تحلیل <Glyph name="settings" size={13} /></button>
              <button type="button" className="qd-outline-button qd-layout-cycle" onClick={cycleWorkspaceLayout} title="جابجایی ستون بازار به کنار یا زیر تحلیل؛ چیدمان ذخیره می‌شود" aria-label={`تغییر چیدمان صفحه؛ وضعیت فعلی ${workspaceLayout === "standard" ? "ستون بازار راست" : workspaceLayout === "wide" ? "تحلیل عریض، ستون بازار پایین" : "ستون بازار چپ"}`}><Glyph name="layers" size={13} /> {workspaceLayout === "standard" ? "چیدمان استاندارد" : workspaceLayout === "wide" ? "تحلیل عریض" : "ستون بازار چپ"}</button>
            </div>
          </header>

          <nav className="qd-tabs" aria-label="بخش‌های تحلیل">
            {[
              { key: "market", label: "تحلیل بازار", target: "overview" },
              { key: "news", label: "رویدادهای فضای کار", target: "qd-news" },
              { key: "experts", label: "تحلیل قاعده‌محور", target: "qd-ai-analysis" },
              { key: "management", label: "مدیریت استراتژی‌ها", target: "strategy-section" },
              { key: "sentiment", label: "ترکیب کندل‌ها", target: "qd-sentiment" },
            ].map((tab) => <button type="button" key={tab.key} className={activeTab === tab.key ? "qd-tab qd-tab-active" : "qd-tab"} onClick={() => { setActiveTab(tab.key); jumpTo(tab.target); }}>{tab.label}</button>)}
          </nav>

          <div className="qd-stat-grid" aria-label="شاخص‌های محاسبه‌شده از Dataset">
            <article className="qd-stat-card qd-sentiment-stat"><div className="qd-stat-top"><span>جهت پنجرهٔ اخیر</span><span className="qd-stat-icon"><Glyph name="trend" /></span></div><div className={`qd-stat-main ${analysis?.direction === "نزولی" ? "qd-down-text" : analysis?.direction === "صعودی" ? "qd-up-text" : ""}`}>{analysis?.direction ?? "—"}</div><div className="qd-stat-foot">تغییر خالص پنجره: <b>{analysis ? `${analysis.netChange >= 0 ? "+" : "−"}${Math.abs(analysis.netChange).toFixed(3)}%` : "—"}</b></div></article>
            <article className="qd-stat-card"><div className="qd-stat-top"><span>سهم کندل‌های صعودی</span><span className="qd-stat-icon"><Glyph name="signals" /></span></div><div className="qd-stat-main">{analysis ? `${analysis.bullishPct}%` : "—"}</div><div className="qd-progress"><i style={{ width: `${analysis?.bullishPct ?? 0}%` }} /></div><div className="qd-stat-foot">از {analysis?.recent.length.toLocaleString("en-US") ?? 0} کندل پنجرهٔ تحلیلی</div></article>
            <article className="qd-stat-card"><div className="qd-stat-top"><span>دامنهٔ متوسط کندل</span><span className="qd-stat-icon"><Glyph name="pulse" /></span></div><div className="qd-stat-main">{analysis ? formatPrice(analysis.averageRange, 5) : "—"}</div><div className="qd-stat-foot">میانگین High − Low · قیمت‌محور</div></article>
            <article className="qd-stat-card"><div className="qd-stat-top"><span>سطوح پنجرهٔ اخیر</span><span className="qd-stat-icon qd-target-icon"><Glyph name="target" /></span></div><div className="qd-level-row"><span>مقاومت</span><b>{formatPrice(analysis?.resistance, 5)}</b></div><div className="qd-level-row"><span>حمایت</span><b>{formatPrice(analysis?.support, 5)}</b></div></article>
            <article className="qd-stat-card"><div className="qd-stat-top"><span>آخرین کندل</span><span className="qd-stat-icon"><Glyph name="clock" /></span></div><div className="qd-stat-main qd-stat-main-small">{latestBar ? latestBar.is_closed === true ? "بسته‌شده" : latestBar.is_closed === false ? "باز / نامطمئن" : "وضعیت نامعلوم" : "—"}</div><div className="qd-stat-foot">{formatDate(latestBar?.timestamp_utc)}</div></article>
          </div>

          <div className="qd-analysis-row">
            <section className="qd-panel qd-chart-panel" aria-label={`تحلیل تکنیکال ${activeSymbol || "Dataset انتخابی"}`}>
              <div className="qd-panel-heading qd-chart-heading">
                <div className="qd-panel-title"><span className="qd-green-tick">⌁</span><h2>{activeSymbol || "نمودار قیمت"} · نمودار تکنیکال</h2><span className="qd-mini-chip">{timeframeLabel(selectedDataset?.timeframe)} · {activePeriod}</span></div>
                <div className="qd-chart-actions"><button type="button" onClick={() => setActivePeriod("1D")} title="نمایش پنجرهٔ یک‌روزه">پنجره 1D</button><button type="button" onClick={() => setActivePeriod(activePeriod === "1D" ? "5D" : "1D")} title="تغییر پنجرهٔ نمایش">{activePeriod === "1D" ? "پنجره 5D" : "پنجره 1D"}</button><button type="button" title="به‌روزرسانی وضعیت سرویس و Dataset" onClick={onRefresh} disabled={isRefreshing}><Glyph name="refresh" size={12} /></button></div>
              </div>
              <div className="qd-chart-container">
                <div className="qd-chart-tools" role="toolbar" aria-label="کنترل‌های پیش‌نمایش نمودار">
                  <button type="button" onClick={() => jumpTo("market-chart")} title="باز کردن نمودار معاملاتی کامل">OHLC</button>
                  <button type="button" className={dashboardEmaEnabled ? "is-on" : ""} aria-pressed={dashboardEmaEnabled} onClick={() => setDashboardEmaEnabled((value) => !value)} title="نمایش یا پنهان‌کردن میانگین‌های نمایی">EMA</button>
                  <button type="button" onClick={() => setActivePeriod((period) => period === "1D" ? "All" : "1D")} title="تغییر بین پنجرهٔ یک‌روزه و کل تاریخچه">بزرگ‌نمایی</button>
                  <button type="button" onClick={() => jumpTo("dataset-section")} title="مدیریت و بررسی Dataset">Data</button>
                </div>
                <div className="qd-chart-content"><DashboardCandles bars={chartBars} timeframe={selectedDataset?.timeframe ?? ""} symbol={activeSymbol} period={activePeriod} showEma={dashboardEmaEnabled} /></div>
              </div>
              <div className="qd-chart-footer"><div className="qd-range-switch">{PERIOD_OPTIONS.map((period) => <button type="button" key={period} className={activePeriod === period ? "active" : ""} onClick={() => setActivePeriod(period)}>{period}</button>)}</div><button type="button" className="qd-chart-gear" onClick={() => jumpTo("market-chart")} aria-label="باز کردن نمودار معاملاتی کامل" title="باز کردن محیط کامل نمودار"><Glyph name="settings" size={14} /></button></div>
              <div className="qd-chart-disclaimer">{selectedDataset ? <><span className={`qd-source-dot ${selectedDataset.quality_status === "VALIDATED" ? "qd-source-good" : ""}`} /> منبع: <b>{selectedDataset.source_label}</b> · {actualBarCount} کندل · آخرین زمان: {formatDate(selectedDataset.end_time_utc)}</> : <><span className="qd-source-dot" /> هنوز Dataset انتخاب نشده است. برای رسم قیمت، از مدیریت داده‌ها یک فایل وارد کنید یا Feed را دریافت کنید.</>}</div>
            </section>

            <section className="qd-panel qd-ai-panel" id="qd-ai-analysis">
              <div className="qd-panel-heading"><div className="qd-panel-title"><h2>تحلیل قاعده‌محور</h2></div><span className="qd-premium-badge">محلی</span></div>
              <div className="qd-ai-feature"><span className="qd-ai-avatar"><Glyph name="brain" size={21} /></span><strong>{analysis ? `خلاصهٔ ${predictionRange}` : "منتظر Dataset"}</strong></div>
              <p className="qd-ai-copy">{analysis ? `در ${analysis.recent.length} کندل اخیر، تغییر خالص ${analysis.netChange >= 0 ? "+" : "−"}${Math.abs(analysis.netChange).toFixed(3)}٪ و جهت محاسباتی ${analysis.direction} بوده است. سطوح صرفاً از High/Low همین پنجره استخراج شده‌اند؛ این مدل زبانی یا پیش‌بینی احتمالاتی نیست.` : "پس از انتخاب Dataset، تغییر خالص، توزیع کندل‌ها و سطوح واقعی همان داده نمایش داده می‌شود."}</p>
              <div className="qd-confidence"><RingGauge value={analysis?.bullishPct ?? 0} compact /><div><b>{analysis ? `${analysis.bullishPct}%` : "—"}</b><span>سهم کندل‌های صعودی</span></div></div>
              <div className="qd-scenarios-mini"><h3>محدوده‌های محاسبه‌شده</h3><div><span className="qd-dot qd-dot-green" />بالای قیمت فعلی <b>{analysis ? formatPrice(analysis.averageRange * horizonMultiplier, 5) : "—"}</b><em>{scenarioUp !== undefined ? formatPrice(scenarioUp, 5) : "—"}</em></div><div><span className="qd-dot qd-dot-blue" />محدودهٔ اخیر <b>High/Low</b><em>{analysis ? `${formatPrice(analysis.support, 5)} – ${formatPrice(analysis.resistance, 5)}` : "—"}</em></div><div><span className="qd-dot qd-dot-red" />پایین قیمت فعلی <b>{analysis ? formatPrice(analysis.averageRange * horizonMultiplier, 5) : "—"}</b><em>{scenarioDown !== undefined ? formatPrice(scenarioDown, 5) : "—"}</em></div></div>
              <button className="qd-primary-button" type="button" onClick={() => jumpTo("strategy-section")}>تنظیم و محاسبهٔ استراتژی‌ها <Glyph name="arrow" size={14} /></button>
            </section>
          </div>

          <div className="qd-lower-row">
            <section className="qd-panel qd-fundamental-panel">
              <div className="qd-panel-heading"><div className="qd-panel-title"><h2>گزارش Dataset و منبع داده</h2></div><span className="qd-heading-accent">واقعی</span></div>
              <div className="qd-chip-row"><button className={reportTab === "summary" ? "selected" : ""} type="button" onClick={() => setReportTab("summary")}>خلاصه Dataset</button><button className={reportTab === "quality" ? "selected" : ""} type="button" onClick={() => setReportTab("quality")}>کیفیت داده</button><button className={reportTab === "range" ? "selected" : ""} type="button" onClick={() => setReportTab("range")}>بازهٔ زمانی</button></div>
              <div className="qd-fundamental-content qd-report-content">
                <div className="qd-report-icon"><Glyph name={reportTab === "quality" ? "shield" : reportTab === "range" ? "calendar" : "database"} size={24} /></div>
                <div>
                  <h3>{reportTab === "summary" ? fundamentalTitle : reportTab === "quality" ? (selectedDataset?.quality_status ?? "بدون وضعیت") : "بازهٔ زمانی ثبت‌شده"}</h3>
                  {reportTab === "summary" ? <p>{selectedDataset ? `${selectedDataset.symbol} · ${selectedDataset.timeframe} · ${selectedDataset.classification}. منبع: ${selectedDataset.source_label || "ثبت نشده"}.` : "Dataset فعالی وجود ندارد؛ از مدیریت داده برای بارگذاری CSV یا ایجاد Dataset از Feed استفاده کنید."}</p> : null}
                  {reportTab === "quality" ? <p>{selectedDataset ? `وضعیت کیفیت: ${selectedDataset.quality_status}. موارد ثبت‌شده: ${analysis?.issues ?? 0}. کندل بسته: ${Number(closedBarCount).toLocaleString("en-US")} · باز یا نامطمئن: ${Number(openBarCount).toLocaleString("en-US")}. گزارش کامل را پیش از ارزیابی استراتژی بررسی کنید.` : "پس از انتخاب Dataset، شمارنده‌های کیفیت و وضعیت کندل‌ها از گزارش API نمایش داده خواهند شد."}</p> : null}
                  {reportTab === "range" ? <p>{selectedDataset ? `شروع: ${formatDate(selectedDataset.start_time_utc)} · پایان: ${formatDate(selectedDataset.end_time_utc)} · منطقهٔ زمانی ورودی: ${selectedDataset.source_timezone}.` : "برای نمایش بازهٔ زمانی، Dataset انتخاب کنید."}</p> : null}
                </div>
              </div>
              <button type="button" className="qd-secondary-button" onClick={() => jumpTo("dataset-section")}>باز کردن مدیریت داده</button>
            </section>

            <section className="qd-panel qd-forecast-panel">
              <div className="qd-panel-heading"><div className="qd-panel-title"><h2>سناریوهای مبتنی بر دامنه</h2></div><span className="qd-heading-accent">بدون احتمال‌سازی</span></div>
              <div className="qd-chip-row qd-forecast-tabs">{["بلندمدت", "میان‌مدت", "کوتاه‌مدت"].map((range) => <button key={range} type="button" className={predictionRange === range ? "selected" : ""} onClick={() => setPredictionRange(range)}>{range}</button>)}</div>
              <div className="qd-forecast-cards">
                <article className="qd-forecast-card qd-forecast-up"><strong>سناریوی بالاروی</strong><b>{analysis ? `${formatPrice(referencePrice, 5)} → ${formatPrice(scenarioUp, 5)}` : "—"}</b><span>فاصلهٔ مرجع <i>{analysis ? formatPrice(analysis.averageRange * horizonMultiplier, 5) : "—"}</i></span><Sparkline values={analysis?.recent.map((bar) => bar.close)} /></article>
                <article className="qd-forecast-card qd-forecast-flat"><strong>دامنهٔ مشاهده‌شده</strong><b>{priceSpanText(analysis?.support, analysis?.resistance)}</b><span>High / Low پنجرهٔ انتخابی</span><Sparkline values={analysis?.recent.map((bar) => bar.close)} /></article>
                <article className="qd-forecast-card qd-forecast-down"><strong>سناریوی پایین‌روی</strong><b>{analysis ? `${formatPrice(referencePrice, 5)} → ${formatPrice(scenarioDown, 5)}` : "—"}</b><span>فاصلهٔ مرجع <i>{analysis ? formatPrice(analysis.averageRange * horizonMultiplier, 5) : "—"}</i></span><Sparkline values={analysis?.recent.map((bar) => bar.close)} down /></article>
              </div>
            </section>

            <section className="qd-panel qd-sentiment-panel" id="qd-sentiment">
              <div className="qd-panel-heading"><div className="qd-panel-title"><h2>ترکیب جهت کندل‌ها</h2></div><button type="button" className="qd-mini-icon-button" onClick={onRefresh} aria-label="به‌روزرسانی Dataset"><Glyph name="refresh" size={13}/></button></div>
              <div className="qd-sentiment-body"><div className="qd-big-ring"><RingGauge value={analysis?.bullishPct ?? 0} color="#08d1ae"/><div><b>{analysis ? `${analysis.bullishPct}%` : "—"}</b><small>کندل صعودی</small></div></div><div className="qd-sentiment-legend"><div><i className="qd-dot-green"/><span>صعودی</span><b>{analysis ? `${analysis.bullishPct}%` : "—"}</b></div><div><i className="qd-dot-red"/><span>نزولی</span><b>{analysis ? `${analysis.bearishPct}%` : "—"}</b></div><div><i className="qd-dot-blue"/><span>بدون تغییر</span><b>{analysis ? `${analysis.neutralPct}%` : "—"}</b></div></div></div>
              <div className="qd-source-list"><strong>روش محاسبه</strong><div className="qd-source-description">شمارش جهت Close نسبت به Open در {analysis?.recent.length ?? 0} کندل اخیر. این داده، احساسات خبری/شبکه‌های اجتماعی نیست.</div></div>
            </section>
          </div>
        </div>

        <aside className="qd-market-rail" aria-label="نمای کلی بازار و سلامت سیستم">
          <section className="qd-panel qd-markets-panel">
            <div className="qd-rail-heading"><h2>بازارهای جهانی</h2><button type="button" className="qd-heading-live qd-market-refresh" onClick={() => void refreshMarketSnapshots()} disabled={marketLoading} aria-label="دریافت مجدد قیمت‌ها" title="دریافت مجدد کندل‌های ۱۵ دقیقه‌ای"><i className={marketLoading ? "qd-loading-dot" : ""}/><Glyph name="refresh" size={13}/></button></div>
            <div className="qd-chip-row qd-market-filters">{["همه", "کالاها", "فارکس", "کریپتو"].map((filter) => <button type="button" key={filter} className={activeMarketFilter === filter ? "selected" : ""} onClick={() => setActiveMarketFilter(filter)}>{filter}</button>)}</div>
            {marketError ? <div className="qd-feed-error" role="status">{marketError}</div> : null}
            <div className="qd-market-list">{filteredMarkets.map((row) => <div className="qd-market-row" key={row.symbol} title={row.status === "available" ? `${row.sourceSymbol} · آخرین کندل ${formatDate(row.lastBarTime)}` : row.error ?? "قیمت در دسترس نیست"}>
              <span className={`qd-market-flag ${row.symbol === "BTCUSD" ? "qd-bitcoin-flag" : ""}`}>{row.icon}</span>
              <div className="qd-market-name"><strong>{row.symbol}</strong><small>{row.label}</small></div>
              <div className="qd-market-price"><b>{row.status === "available" ? formatPrice(row.price, row.decimals) : "—"}</b><small className={row.changePct == null ? "" : row.changePct < 0 ? "qd-down-text" : "qd-up-text"}>{row.changePct == null ? row.status === "unavailable" ? "ناموجود" : "—" : `${row.changePct >= 0 ? "+" : "−"}${Math.abs(row.changePct).toFixed(3)}%`}</small></div>
              <Sparkline values={row.closes} down={(row.changePct ?? 0) < 0} />
            </div>)}{!filteredMarkets.length ? <div className="qd-empty-list">{marketLoading ? "در حال دریافت Snapshot بازار…" : marketPayload ? "برای این فیلتر نماد قابل‌نمایشی دریافت نشد." : "در انتظار دریافت دادهٔ بازار"}</div> : null}</div>
            <div className="qd-rail-disclaimer">{marketPayload ? `منبع: ${marketPayload.source}. ${marketPayload.available}/${marketPayload.total} نماد در آخرین درخواست قابل دریافت بودند. تغییر درصدی نسبت به کندل ۱۵ دقیقه‌ای قبل است، نه تغییر روزانه.` : "هیچ قیمت ثابتی به‌عنوان قیمت زنده نمایش داده نمی‌شود."} <span>زمان درخواست: {formatDate(marketPayload?.asOf)}</span></div>
          </section>

          <section className="qd-panel qd-news-panel" id="qd-news">
            <div className="qd-rail-heading"><h2>رویدادهای فضای کار</h2><button type="button" className="qd-heading-live qd-event-refresh" onClick={onRefresh} disabled={isRefreshing} title="به‌روزرسانی وضعیت پروژه"><Glyph name="refresh" size={13}/></button></div>
            <div className="qd-chip-row qd-news-filters">{["همه", "داده", "استراتژی", "سیستم"].map((filter) => <button type="button" key={filter} className={activeNewsFilter === filter ? "selected" : ""} onClick={() => setActiveNewsFilter(filter)}>{filter}</button>)}</div>
            <div className="qd-news-list">{filteredEvents.map((event) => <article className="qd-news-row" key={event.id}><span className="qd-news-time">{formatTime(event.time)}</span><div className="qd-news-copy"><strong>{event.title}</strong><small>{event.detail}</small></div><span className={`qd-news-level qd-news-${event.tone}`}>{event.badge}</span></article>)}</div>
            {!filteredEvents.length ? <div className="qd-empty-list">برای این فیلتر رویدادی ثبت نشده است.</div> : null}
            <button type="button" className="qd-text-link" onClick={() => jumpTo(activeNewsFilter === "استراتژی" ? "backtest-section" : "dataset-section")}>باز کردن بخش مرتبط <Glyph name="arrow" size={12}/></button>
          </section>

          <section className="qd-panel qd-calendar-panel">
            <div className="qd-rail-heading"><h2>زمان‌بندی و سلامت داده</h2><button type="button" className="qd-mini-select" onClick={onRefresh} disabled={isRefreshing}>{isRefreshing ? "بررسی…" : "به‌روزرسانی"} <Glyph name="refresh" size={11}/></button></div>
            <div className="qd-calendar-date">{selectedDataset ? selectedDataset.symbol : "بدون Dataset"} <span>{timeframeLabel(selectedDataset?.timeframe)}</span></div>
            <div className="qd-calendar-event"><b>آخرین کندل</b><span>{formatDate(latestBar?.timestamp_utc)}</span><small>{latestBar ? latestBar.is_closed === true ? "بسته‌شده" : latestBar.is_closed === false ? "باز / نامطمئن" : "وضعیت نامعلوم" : "—"}</small><i className={`qd-news-level ${latestBar?.is_closed === true ? "qd-news-low" : "qd-news-medium"}`}>{latestBar?.is_closed === true ? "CLOSED" : "CHECK"}</i></div>
            <div className="qd-calendar-event"><b>کیفیت</b><span>{selectedDataset?.quality_status ?? "نامشخص"}</span><small>{Number(analysis?.issues ?? 0).toLocaleString("en-US")} مورد ثبت‌شده</small><i className={`qd-news-level ${selectedDataset?.quality_status === "VALIDATED" ? "qd-news-low" : "qd-news-medium"}`}>{selectedDataset?.quality_status === "VALIDATED" ? "VALID" : "REVIEW"}</i></div>
            <div className="qd-calendar-event"><b>API / DB</b><span>{apiState === "online" ? "API آماده" : apiState === "checking" ? "در حال بررسی" : "API قطع"}</span><small>{databaseConnected ? "پایگاه داده متصل" : "اتصال DB تأیید نشده"}</small><i className={`qd-news-level ${apiState === "online" && databaseConnected ? "qd-news-low" : "qd-news-medium"}`}>{apiState === "online" && databaseConnected ? "READY" : "CHECK"}</i></div>
          </section>
        </aside>
      </div>

      <footer className="qd-bottom-strip">
        <div className="qd-bottom-state"><Glyph name="settings" size={14}/><span>وضعیت سرویس</span><b className={apiState === "online" ? "qd-state-good" : apiState === "checking" ? "qd-state-warn" : "qd-state-bad"}>{apiState === "online" ? "API آماده" : apiState === "checking" ? "در حال بررسی" : "API قطع"}</b></div>
        <div><span>آخرین قیمت Dataset</span><strong>{latestBar ? formatPrice(Number(latestBar.close), 5) : "—"}</strong></div>
        <div><span>Datasetهای ذخیره‌شده</span><strong>{datasetsCount}</strong></div>
        <div><span>تعداد بک‌تست</span><strong>{backtestsCount}</strong></div>
        <div><span>کندل بارگذاری‌شده</span><strong>{actualBarCount}</strong></div>
        <div className="qd-bottom-db"><span className={`qd-source-dot ${databaseConnected ? "qd-source-good" : ""}`}/><span>پایگاه داده</span><b>{databaseConnected ? "متصل" : "نامشخص"}</b></div>
        <button type="button" className="qd-alert-toggle" onClick={() => setAlertsEnabled((value) => !value)} aria-pressed={alertsEnabled}><span>هشدارهای کیفیت</span><i className={alertsEnabled ? "enabled" : ""}><b/></i></button>
      </footer>
      {alertsEnabled && selectedDataset && (selectedDataset.quality_status === "WARNING" || (analysis?.issues ?? 0) > 0) ? <div className="qd-quality-alert" role="status"><Glyph name="risk" size={15}/><span>کیفیت Dataset نیازمند بررسی است؛ {Number(analysis?.issues ?? 0).toLocaleString("en-US")} مورد در خلاصهٔ کیفیت ثبت شده.</span><button type="button" onClick={() => { setReportTab("quality"); jumpTo("overview"); }}>جزئیات کیفیت</button></div> : null}
      <div className="qd-dashboard-footnote"><span>قیمت واچ‌لیست از TradingView-API community و با کندل ۱۵ دقیقه‌ای دریافت می‌شود؛ تضمین بلادرنگ یا فید مجاز معاملاتی ندارد. تحلیل‌های داخلی فقط از Dataset انتخابی محاسبه می‌شوند.</span><span>{clockText} · <button type="button" onClick={onRefresh} disabled={isRefreshing}>{isRefreshing ? "در حال به‌روزرسانی…" : "به‌روزرسانی وضعیت"}</button> · <button type="button" onClick={onLoadDemo}>بارگذاری Fixture آزمایشی / QA</button></span></div>
    </section>
  );
}
