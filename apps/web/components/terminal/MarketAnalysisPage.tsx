"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import { faLabel } from "@/lib/i18n-fa";
import { MarketChart, type ChartLayerFlags, type ChartStyleKind } from "@/components/MarketChart";
import type { IndicatorConfig } from "@/lib/chart-tv-helpers";
import type { VolumeSourceKind } from "@/lib/terminal-analytics";
import type { BacktestRun, BacktestTrade, Dataset, EquityPoint, IndicatorSeries, MarketBar, MarketBarsResponse, StrategySignalMarker } from "@/lib/types";

type IconName =
  | "home" | "close" | "settings" | "save" | "expand" | "shield" | "trend" | "wave"
  | "drop" | "link" | "arrow-up" | "arrow-down" | "arrows" | "lightbulb" | "check"
  | "warning" | "info" | "star" | "calendar" | "chart" | "clock" | "external" | "layers";

function Icon({ name, size = 15 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, string> = {
    home: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6",
    close: "M18 6 6 18M6 6l12 12",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
    save: "M5 3h12l4 4v14H3V3h2Zm2 0v6h9V3M7 21v-8h10v8",
    expand: "M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M3 8l6-5M21 8l-6-5M3 16l6 5M21 16l-6 5",
    shield: "M12 3 20 6v5c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6zM9 12l2 2 4-5",
    trend: "M3 17 9 11l4 4 8-9M15 6h6v6",
    wave: "M2 12h4l3-7 5 14 3-7h5",
    drop: "M12 2.8S5.5 10 5.5 14.7a6.5 6.5 0 0 0 13 0C18.5 10 12 2.8 12 2.8Z",
    link: "M10 13.5a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7M14 10.5a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 20.6l1.7-1.7",
    "arrow-up": "M12 19V5m-7 7 7-7 7 7",
    "arrow-down": "M12 5v14m7-7-7 7-7-7",
    arrows: "M5 8h14m-5-5 5 5-5 5M19 16H5m5-5-5 5 5 5",
    lightbulb: "M9 18h6m-5 4h4m-6-7a7 7 0 1 1 8 0c-.8.6-1 1.3-1 2H9c0-.7-.2-1.4-1-2Z",
    check: "m5 12 4 4L19 6",
    warning: "M12 3 2 21h20L12 3Zm0 6v5m0 3h.01",
    info: "M12 11v6m0-10h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    star: "m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z",
    calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
    chart: "M3 3v18h18M6 15l4-5 4 3 6-8",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2",
    external: "M14 4h6v6m-11 5L20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6",
    layers: "m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5",
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function BullHeadIcon() {
  return <svg viewBox="0 0 48 48" width="39" height="39" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 17C10 15 7 11 6 6c5 1 10 3 13 8M33 17c5-2 8-6 9-11-5 1-10 3-13 8"/>
    <path d="M15 14c-2 4-4 8-4 13 0 9 5 15 13 17 8-2 13-8 13-17 0-5-2-9-4-13-3 2-6 3-9 3s-6-1-9-3Z"/>
    <path d="M18 24h.01M30 24h.01M20 33c2.5 2 5.5 2 8 0M24 28v2"/>
  </svg>;
}

function n(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function fmt(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}

function displayTimeframe(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = value.toUpperCase();
  const labels: Record<string, string> = {
    M1: "1M", M5: "5M", M15: "15M", M30: "30M",
    H1: "1H", H4: "4H", D1: "1D",
  };
  return labels[normalized] ?? value;
}

function normalizedBars(bars: MarketBar[], source: VolumeSourceKind) {
  return bars
    .map((bar) => {
      const realVolume = n(bar.real_volume);
      const tickVolume = n(bar.tick_volume);
      const selectedVolume = source === "real_volume" ? realVolume : source === "tick_volume" ? tickVolume : null;
      return {
        time: bar.timestamp_utc,
        open: n(bar.open),
        high: n(bar.high),
        low: n(bar.low),
        close: n(bar.close),
        volume: selectedVolume != null && selectedVolume > 0 ? selectedVolume : null,
        volumeSource: selectedVolume != null && selectedVolume > 0 ? source : null,
        isClosed: bar.is_closed,
      };
    })
    .filter((bar): bar is { time: string; open: number; high: number; low: number; close: number; volume: number | null; volumeSource: "real_volume" | "tick_volume" | null; isClosed: boolean | null } =>
      bar.open !== null && bar.high !== null && bar.low !== null && bar.close !== null)
    .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());
}

type CandlePoint = ReturnType<typeof normalizedBars>[number];
type ProfileBin = { price: number; volume: number; index: number };
type FvgZone = { direction: "bullish" | "bearish"; lower: number; upper: number; time: string; mitigation: "fresh" | "partial" };

const ANALYSIS_TABS = [
  "Overview",
  "Trend Analysis",
  "Volatility",
  "Liquidity",
  "Correlation",
  "Key Levels",
  "Market Structure",
  "Dashboard",
] as const;
type AnalysisTab = (typeof ANALYSIS_TABS)[number];
const ANALYSIS_TAB_LABELS: Record<AnalysisTab, string> = {
  Overview: "نمای کلی",
  "Trend Analysis": "تحلیل روند",
  Volatility: "نوسان",
  Liquidity: "نقدینگی",
  Correlation: "همبستگی",
  "Key Levels": "سطوح کلیدی",
  "Market Structure": "ساختار بازار",
  Dashboard: "داشبورد",
};

function ema(values: number[], period: number): number | null {
  if (values.length < period || period < 2) return null;
  const alpha = 2 / (period + 1);
  let average = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  for (let index = period; index < values.length; index += 1) {
    average = values[index] * alpha + average * (1 - alpha);
  }
  return average;
}

function atrSeries(candles: CandlePoint[], period = 14): number[] {
  if (candles.length < period || period < 2) return [];
  const ranges = candles.map((candle, index) => {
    const previousClose = candles[index - 1]?.close ?? candle.close;
    return Math.max(candle.high - candle.low, Math.abs(candle.high - previousClose), Math.abs(candle.low - previousClose));
  });
  const result: number[] = [];
  let average = ranges.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result.push(average);
  for (let index = period; index < ranges.length; index += 1) {
    average = ((average * (period - 1)) + ranges[index]) / period;
    result.push(average);
  }
  return result;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function correlation(a: number[], b: number[]): number | null {
  const count = Math.min(a.length, b.length);
  if (count < 8) return null;
  const left = a.slice(-count);
  const right = b.slice(-count);
  const meanA = left.reduce((sum, value) => sum + value, 0) / count;
  const meanB = right.reduce((sum, value) => sum + value, 0) / count;
  let covariance = 0;
  let varianceA = 0;
  let varianceB = 0;
  for (let index = 0; index < count; index += 1) {
    const da = left[index] - meanA;
    const db = right[index] - meanB;
    covariance += da * db;
    varianceA += da * da;
    varianceB += db * db;
  }
  const denominator = Math.sqrt(varianceA * varianceB);
  return denominator > 0 ? Math.max(-1, Math.min(1, covariance / denominator)) : null;
}

function correlationStrengthLabel(value: number): string {
  const magnitude = Math.abs(value);
  if (magnitude < 0.2) return "Near-zero correlation";
  const strength = magnitude >= 0.6 ? "Strong" : magnitude >= 0.35 ? "Moderate" : "Weak";
  return `${strength} ${value < 0 ? "Negative" : "Positive"}`;
}

function alignedReturns(left: CandlePoint[], right: CandlePoint[]) {
  const makeReturns = (candles: CandlePoint[]) => {
    const result = new Map<string, number>();
    for (let index = 1; index < candles.length; index += 1) {
      const previous = candles[index - 1];
      const current = candles[index];
      if (previous.close !== 0) {
        // Match the exact return interval, not merely its ending candle.
        result.set(`${previous.time}|${current.time}`, (current.close - previous.close) / previous.close);
      }
    }
    return result;
  };
  const a = makeReturns(left);
  const b = makeReturns(right);
  const keys = [...a.keys()].filter((key) => b.has(key)).sort();
  return { left: keys.map((key) => a.get(key)!), right: keys.map((key) => b.get(key)!) };
}

function buildProfile(candles: CandlePoint[], binCount = 24, mode: "volume" | "tpo" = "volume"): ProfileBin[] {
  if (!candles.length) return [];
  const minPrice = Math.min(...candles.map((bar) => bar.low));
  const maxPrice = Math.max(...candles.map((bar) => bar.high));
  const span = maxPrice - minPrice;
  if (span <= 0) return [];
  const step = span / binCount;
  const bins = Array.from({ length: binCount }, (_, index) => ({
    price: minPrice + (index + 0.5) * step,
    volume: 0,
    index,
  }));
  for (const candle of candles) {
    const firstBin = Math.min(binCount - 1, Math.max(0, Math.floor((candle.low - minPrice) / step)));
    const lastBin = Math.min(binCount - 1, Math.max(0, Math.floor((candle.high - minPrice) / step)));
    const touchedBins = Math.max(1, lastBin - firstBin + 1);
    const contribution = mode === "tpo" ? 1 : (candle.volume ?? 0) / touchedBins;
    for (let index = firstBin; index <= lastBin; index += 1) bins[index].volume += contribution;
  }
  return bins;
}

function calculateValueArea(bins: ProfileBin[]): { poc: number; vah: number; val: number; total: number } | null {
  if (!bins.length) return null;
  const total = bins.reduce((sum, bin) => sum + bin.volume, 0);
  if (total <= 0) return null;
  const pocIndex = bins.reduce((best, bin, index) => bin.volume > bins[best].volume ? index : best, 0);
  let low = pocIndex;
  let high = pocIndex;
  let accumulated = bins[pocIndex].volume;
  while (accumulated < total * 0.7 && (low > 0 || high < bins.length - 1)) {
    const lower = low > 0 ? bins[low - 1].volume : -1;
    const upper = high < bins.length - 1 ? bins[high + 1].volume : -1;
    if (upper > lower) { high += 1; accumulated += bins[high].volume; }
    else { low -= 1; accumulated += bins[low].volume; }
  }
  return { poc: bins[pocIndex].price, vah: bins[high].price, val: bins[low].price, total };
}

function Sparkline({ values, tone = "green", fill = false, title }: { values: number[]; tone?: "green" | "blue" | "red"; fill?: boolean; title?: string }) {
  if (values.length < 2) return <span className="ma-sparkline ma-chart-unavailable" title={title}>—</span>;
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 96 + 2},${29 - ((value - low) / span) * 25}`).join(" ");
  const color = tone === "red" ? "#F43F5E" : tone === "blue" ? "#22D3EE" : "#10B981";
  return <svg className={`ma-sparkline is-${tone}`} viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
    {title ? <title>{title}</title> : null}
    {fill ? <polygon points={`2,33 ${points} 98,33`} fill={color} opacity=".12"/> : null}
    <polyline points={points} fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"/>
  </svg>;
}

function MiniCandles({ candles, label }: { candles: CandlePoint[]; label: string }) {
  const visible = candles.slice(-34);
  if (visible.length < 2) return <div className="ma-mini-empty"><Icon name="chart" size={19}/><span>{label} dataset unavailable</span></div>;
  const low = Math.min(...visible.map((bar) => bar.low));
  const high = Math.max(...visible.map((bar) => bar.high));
  const pad = (high - low || 1) * 0.08;
  const min = low - pad;
  const max = high + pad;
  const height = 112;
  const plotTop = 7;
  const plotHeight = 98;
  const step = 248 / visible.length;
  const y = (price: number) => plotTop + ((max - price) / (max - min || 1)) * plotHeight;
  return <svg className="ma-mini-candles" viewBox={`0 0 256 ${height}`} preserveAspectRatio="none" role="img" aria-label={`${label} OHLC candlestick chart`}>
    {[0.2, 0.4, 0.6, 0.8].map((ratio) => <line key={ratio} x1="0" x2="256" y1={plotTop + plotHeight * ratio} y2={plotTop + plotHeight * ratio} className="ma-chart-gridline"/>)}
    {visible.map((bar, index) => {
      const x = 4 + index * step + step / 2;
      const up = bar.close >= bar.open;
      const top = y(Math.max(bar.open, bar.close));
      const bottom = y(Math.min(bar.open, bar.close));
      const bodyHeight = Math.max(2, bottom - top);
      return <g key={`${bar.time}-${index}`} className={up ? "is-up" : "is-down"}>
        <title>{`${new Date(bar.time).toLocaleString("en-GB")} · O ${bar.open.toFixed(2)} · H ${bar.high.toFixed(2)} · L ${bar.low.toFixed(2)} · C ${bar.close.toFixed(2)}`}</title>
        <line x1={x} x2={x} y1={y(bar.high)} y2={y(bar.low)} className="ma-candle-wick"/>
        <rect x={x - Math.max(1.5, step * 0.29)} y={top} width={Math.max(3, step * 0.58)} height={bodyHeight} rx=".7" className="ma-candle-body"/>
      </g>;
    })}
  </svg>;
}

function Donut({ value, size = 74, color = "#10B981", label }: { value: number | null; size?: number; color?: string; label?: string }) {
  if (value === null) return <div className="ma-donut-empty">—</div>;
  const radius = size * 0.37;
  const circumference = 2 * Math.PI * radius;
  const safe = Math.max(0, Math.min(100, value));
  return <div className="ma-donut-wrap" style={{ width: size, height: size }}>
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(safe)} percent ${label ?? "value"}`}>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(76,103,160,.22)" strokeWidth={size * 0.115}/>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color} strokeWidth={size * 0.115} strokeDasharray={`${circumference * safe / 100} ${circumference}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} strokeLinecap="round"/>
    </svg>
    <strong>{Math.round(safe)}%</strong>
  </div>;
}

function HalfGauge({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <div className="ma-gauge-empty">داده احساسات بازار در دسترس نیست</div>;
  const safe = Math.max(0, Math.min(100, value));
  const radius = 55;
  const circumference = Math.PI * radius;
  const progress = circumference * safe / 100;
  return <div className="ma-half-gauge">
    <svg viewBox="0 0 140 82" role="img" aria-label={`${label} ${safe} percent`}>
      <defs><linearGradient id="ma-gauge-gradient" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#10B981"/><stop offset="68%" stopColor="#22D3EE"/><stop offset="86%" stopColor="#F5C451"/><stop offset="100%" stopColor="#F43F5E"/></linearGradient></defs>
      <path d="M15 70 A55 55 0 0 1 125 70" fill="none" stroke="rgba(76,103,160,.24)" strokeWidth="13" strokeLinecap="round"/>
      <path d="M15 70 A55 55 0 0 1 125 70" fill="none" stroke="url(#ma-gauge-gradient)" strokeWidth="13" strokeLinecap="round" strokeDasharray={`${progress} ${circumference}`}/>
    </svg>
    <strong>{Math.round(safe)}%</strong>
    <span>{label}</span>
  </div>;
}

function CardHeader({ title, action, onAction, icon }: { title: string; action?: string; onAction?: () => void; icon?: IconName }) {
  return <div className="ma-card-header"><h2>{icon ? <span className="ma-card-icon"><Icon name={icon} size={14}/></span> : null}{title}</h2>{action ? <button type="button" onClick={onAction}>{action} <span>→</span></button> : null}</div>;
}


function strategyIcon(name: string): IconName {
  const value = name.toLowerCase();
  if (value.includes("ict") || value.includes("silver")) return "shield";
  if (value.includes("volume") || value.includes("profile")) return "chart";
  if (value.includes("order") || value.includes("flow")) return "layers";
  return "trend";
}

type TimeframeKey = "H1" | "M15" | "M1";
type Props = {
  datasets: Dataset[];
  dataset: Dataset | null;
  bars: MarketBar[];
  volumeSource: VolumeSourceKind;
  isLoadingBars: boolean;
  hasMoreBars: boolean;
  isLoadingOlderBars: boolean;
  onLoadOlderHistory: () => void;
  indicators: IndicatorSeries[];
  indicatorConfigs: Record<string, Partial<IndicatorConfig>>;
  signalMarkers: StrategySignalMarker[];
  trades: BacktestTrade[];
  chartStyle: ChartStyleKind;
  showSessions: boolean;
  backtests: BacktestRun[];
  latestRun: BacktestRun | null;
  equity: EquityPoint[];
  onSelectDataset: (id: string) => void;
  onGoDashboard: () => void;
};

const TIMEFRAMES: Array<{ key: TimeframeKey; label: string; title: string }> = [
  { key: "H1", label: "1H", title: "1H – Structure" },
  { key: "M15", label: "15M", title: "15M – Structure" },
  { key: "M1", label: "1M", title: "1M – Structure" },
];
const CORRELATION_ASSETS = [
  { key: "XAUUSD", aliases: ["XAUUSD"], label: "XAUUSD" },
  { key: "DXY", aliases: ["DXY", "USDX", "DOLLARINDEX"], label: "DXY" },
  { key: "US10Y", aliases: ["US10Y", "US10YR", "TNX", "UST10Y"], label: "US10Y" },
  { key: "SP500", aliases: ["SP500", "SPX500", "US500", "SPX", "USA500"], label: "S&P 500" },
] as const;

export function MarketAnalysisPage({
  datasets, dataset, bars, volumeSource, isLoadingBars, hasMoreBars, isLoadingOlderBars,
  onLoadOlderHistory, indicators, indicatorConfigs, signalMarkers, trades, chartStyle, showSessions,
  backtests, latestRun, equity, onSelectDataset, onGoDashboard,
}: Props) {
  const [activeTab, setActiveTab] = useState<AnalysisTab>("Overview");
  const [activeTf, setActiveTf] = useState<TimeframeKey>("H1");
  const [profileMode, setProfileMode] = useState<"profile" | "vp" | "tpo">("profile");
  const [orderFlowMode, setOrderFlowMode] = useState<"delta" | "cvd" | "footprint" | "imbalance">("delta");
  const [showSettings, setShowSettings] = useState(false);
  const [showAllStrategies, setShowAllStrategies] = useState(false);
  const [showProvenance, setShowProvenance] = useState(false);
  const [saved, setSaved] = useState(false);
  const [chartHeight, setChartHeight] = useState(492);
  const [chartWidthPercent, setChartWidthPercent] = useState(100);
  const [analysisChartStyle, setAnalysisChartStyle] = useState<ChartStyleKind>(chartStyle);
  const [crosshairBar, setCrosshairBar] = useState<{ bar: MarketBar; previousClose: number | null } | null>(null);
  const [tfBars, setTfBars] = useState<Partial<Record<TimeframeKey, CandlePoint[]>>>({});
  const [crossBars, setCrossBars] = useState<Partial<Record<(typeof CORRELATION_ASSETS)[number]["key"], CandlePoint[]>>>({});
  const [crossLoading, setCrossLoading] = useState(false);

  // Analysis is computed only from explicitly closed bars. The chart may still display the
  // full source series, including a forming/unknown candle, without leaking it into metrics.
  const confirmedBars = useMemo(() => bars.filter((bar) => bar.is_closed === true), [bars]);
  const currentCandles = useMemo(
    () => normalizedBars(confirmedBars, volumeSource).filter((bar) => bar.isClosed === true),
    [confirmedBars, volumeSource],
  );
  const marketChartLayers = useMemo<ChartLayerFlags>(() => ({
    marketStructure: true,
    ictZones: true,
    volumeProfile: volumeSource !== null,
    vwap: false,
  }), [volumeSource]);
  const symbol = dataset?.symbol ?? "—";

  const timeframeDatasets = useMemo(() => {
    const result: Partial<Record<TimeframeKey, Dataset>> = {};
    for (const timeframe of TIMEFRAMES) {
      const match = datasets.find((item) => item.symbol === dataset?.symbol && item.timeframe.toUpperCase() === timeframe.key);
      if (match) result[timeframe.key] = match;
    }
    return result;
  }, [datasets, dataset?.symbol]);

  const symbolDatasets = useMemo(() => {
    if (!dataset) return [];
    const order = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];
    return datasets
      .filter((item) => item.symbol === dataset.symbol)
      .slice()
      .sort((left, right) => order.indexOf(left.timeframe) - order.indexOf(right.timeframe));
  }, [datasets, dataset?.id, dataset?.symbol]);

  useEffect(() => {
    setCrosshairBar(null);
  }, [dataset?.id]);

  useEffect(() => {
    const selectedTimeframe = dataset?.timeframe?.toUpperCase();
    if (selectedTimeframe && TIMEFRAMES.some((item) => item.key === selectedTimeframe)) {
      setActiveTf(selectedTimeframe as TimeframeKey);
    }
  }, [dataset?.id, dataset?.timeframe]);

  useEffect(() => {
    let active = true;
    const next: Partial<Record<TimeframeKey, CandlePoint[]>> = {};
    const requests = TIMEFRAMES.map(async ({ key }) => {
      const match = timeframeDatasets[key];
      if (!match) return;
      if (match.id === dataset?.id) {
        next[key] = currentCandles;
        return;
      }
      try {
        const query = new URLSearchParams({ dataset_id: match.id, limit: "220" });
        const response = await apiFetch<MarketBarsResponse>(`/api/v1/market/bars?${query.toString()}`);
        next[key] = normalizedBars(response.bars, response.volume_source ?? null).filter((bar) => bar.isClosed === true);
      } catch {
        next[key] = [];
      }
    });
    setTfBars({});
    void Promise.all(requests).then(() => { if (active) setTfBars(next); });
    return () => { active = false; };
  }, [timeframeDatasets, dataset?.id, currentCandles]);

  const correlationDatasets = useMemo(() => {
    const result: Partial<Record<(typeof CORRELATION_ASSETS)[number]["key"], Dataset>> = {};
    if (!dataset) return result;
    const selectedTimeframe = dataset.timeframe.toUpperCase();
    for (const asset of CORRELATION_ASSETS) {
      const match = datasets.find((item) => (asset.aliases as readonly string[]).includes(item.symbol.toUpperCase().replace(/[^A-Z0-9]/g, "")) && item.timeframe.toUpperCase() === selectedTimeframe);
      if (match) result[asset.key] = match;
    }
    return result;
  }, [datasets, dataset?.timeframe]);

  useEffect(() => {
    let active = true;
    setCrossLoading(true);
    setCrossBars({});
    const next: Partial<Record<(typeof CORRELATION_ASSETS)[number]["key"], CandlePoint[]>> = {};
    const requests = CORRELATION_ASSETS.map(async ({ key }) => {
      const match = correlationDatasets[key];
      if (!match) return;
      if (match.id === dataset?.id) {
        next[key] = currentCandles;
        return;
      }
      try {
        const query = new URLSearchParams({ dataset_id: match.id, limit: "700" });
        const response = await apiFetch<MarketBarsResponse>(`/api/v1/market/bars?${query.toString()}`);
        next[key] = normalizedBars(response.bars, response.volume_source ?? null).filter((bar) => bar.isClosed === true);
      } catch {
        next[key] = [];
      }
    });
    void Promise.all(requests).then(() => {
      if (active) {
        setCrossBars(next);
        setCrossLoading(false);
      }
    });
    return () => { active = false; };
  }, [correlationDatasets, dataset?.id, currentCandles]);

  useEffect(() => {
    if (!showSettings && !showAllStrategies) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setShowSettings(false);
      setShowAllStrategies(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [showSettings, showAllStrategies]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("quantumtrade.market-analysis.layout.v2")
        ?? window.localStorage.getItem("quantumtrade.market-analysis.layout.v1");
      if (!raw) return;
      const layout = JSON.parse(raw) as { activeTab?: string; activeTf?: TimeframeKey; profileMode?: "profile" | "vp" | "tpo"; orderFlowMode?: "delta" | "cvd" | "footprint" | "imbalance"; showProvenance?: boolean; chartHeight?: number; chartWidthPercent?: number; chartStyle?: ChartStyleKind };
      if (layout.activeTab && ANALYSIS_TABS.includes(layout.activeTab as AnalysisTab)) setActiveTab(layout.activeTab as AnalysisTab);
      if (layout.activeTf && TIMEFRAMES.some((item) => item.key === layout.activeTf)) setActiveTf(layout.activeTf);
      if (layout.profileMode && ["profile", "vp", "tpo"].includes(layout.profileMode)) setProfileMode(layout.profileMode);
      if (layout.orderFlowMode && ["delta", "cvd", "footprint", "imbalance"].includes(layout.orderFlowMode)) setOrderFlowMode(layout.orderFlowMode);
      if (typeof layout.showProvenance === "boolean") setShowProvenance(layout.showProvenance);
      if (typeof layout.chartHeight === "number" && Number.isFinite(layout.chartHeight)) setChartHeight(Math.max(320, Math.min(1000, layout.chartHeight)));
      if (typeof layout.chartWidthPercent === "number" && Number.isFinite(layout.chartWidthPercent)) setChartWidthPercent(Math.max(55, Math.min(100, layout.chartWidthPercent)));
      if (layout.chartStyle && ["candles", "hollow", "heikin-ashi", "line", "area"].includes(layout.chartStyle)) setAnalysisChartStyle(layout.chartStyle);
    } catch {
      // An invalid local preference must never prevent the analysis workspace from rendering.
    }
  }, []);

  const analytics = useMemo(() => {
    const candles = currentCandles;
    if (!candles.length) return null;
    const closes = candles.map((bar) => bar.close);
    const fast = ema(closes.slice(-100), 9);
    const slow = ema(closes.slice(-150), 21);
    const atrValues = atrSeries(candles, 14);
    const currentAtr = atrValues.at(-1) ?? null;
    const atrMedian = median(atrValues.slice(-80));
    const atrRatio = currentAtr != null && atrMedian != null && atrMedian > 0 ? currentAtr / atrMedian : null;
    const directionalGap = fast != null && slow != null && currentAtr != null && currentAtr > 0 ? Math.abs(fast - slow) / currentAtr : null;
    const bias = fast == null || slow == null ? "Unavailable" : Math.abs(fast - slow) <= (currentAtr ?? 0) * 0.08 ? "Consolidation" : fast > slow ? "Bullish" : "Bearish";
    const strength = directionalGap == null ? null : Math.min(100, directionalGap * 100);
    const profileBins = buildProfile(candles, 26, "volume");
    const tpoBins = buildProfile(candles, 26, "tpo");
    const volumesAvailable = candles.some((bar) => bar.volume != null && bar.volume > 0);
    const sourceLabel = volumeSource === "real_volume" ? "REAL_VOLUME" : volumeSource === "tick_volume" ? "TICK_VOLUME" : "UNAVAILABLE";
    const recent = candles.slice(-80);
    let upVolume = 0;
    let downVolume = 0;
    let neutralVolume = 0;
    for (const bar of recent) {
      const volume = bar.volume ?? 1;
      if (bar.close > bar.open) upVolume += volume;
      else if (bar.close < bar.open) downVolume += volume;
      else neutralVolume += volume;
    }
    const totalDirectional = upVolume + downVolume + neutralVolume;
    const buySellTotal = upVolume + downVolume;
    const bullishShare = totalDirectional > 0 ? (upVolume / totalDirectional) * 100 : null;
    const bearishShare = totalDirectional > 0 ? (downVolume / totalDirectional) * 100 : null;
    const neutralShare = totalDirectional > 0 ? (neutralVolume / totalDirectional) * 100 : null;
    const buySellShare = buySellTotal > 0 ? (upVolume / buySellTotal) * 100 : null;
    const directionalFlow = recent.map((bar) => bar.close > bar.open ? (bar.volume ?? 1) : bar.close < bar.open ? -(bar.volume ?? 1) : 0);
    const deltaWindow = directionalFlow.slice(-14).reduce((sum, value) => sum + value, 0);
    const deltaWindowVolume = directionalFlow.slice(-14).reduce((sum, value) => sum + Math.abs(value), 0);
    const deltaWindowShare = deltaWindowVolume > 0 ? (deltaWindow / deltaWindowVolume) * 100 : null;
    const cumulativeDeltaSeries = directionalFlow.reduce<number[]>((values, value) => {
      values.push((values[values.length - 1] ?? 0) + value);
      return values;
    }, []);
    const cumulativeDelta = cumulativeDeltaSeries.at(-1) ?? null;
    const latest = candles[candles.length - 1];
    let fvg: FvgZone | null = null;
    const fvgStart = Math.max(2, candles.length - 80);
    for (let index = fvgStart; index < candles.length; index += 1) {
      const current = candles[index];
      const twoBarsBack = candles[index - 2];
      let candidate: Omit<FvgZone, "mitigation"> | null = null;
      if (current.low > twoBarsBack.high) {
        candidate = { direction: "bullish", lower: twoBarsBack.high, upper: current.low, time: current.time };
      } else if (current.high < twoBarsBack.low) {
        candidate = { direction: "bearish", lower: current.high, upper: twoBarsBack.low, time: current.time };
      }
      if (candidate) {
        const laterBars = candles.slice(index + 1);
        const fullyMitigated = laterBars.some((bar) => candidate!.direction === "bullish"
          ? bar.low <= candidate!.lower
          : bar.high >= candidate!.upper);
        const partiallyMitigated = laterBars.some((bar) => candidate!.direction === "bullish"
          ? bar.low < candidate!.upper
          : bar.high > candidate!.lower);
        if (!fullyMitigated) fvg = { ...candidate, mitigation: partiallyMitigated ? "partial" : "fresh" };
      }
    }
    const volumeValues = recent.map((bar) => bar.volume ?? 0);
    const medianVolume = median(volumeValues.filter((value) => value > 0));
    const relativeVolume = latest.volume != null && medianVolume != null && medianVolume > 0 ? (latest.volume / medianVolume) * 100 : null;
    const positiveBars = recent.filter((bar, index) => index > 0 && bar.close > recent[index - 1].close).length;
    const momentumShare = recent.length > 1 ? (positiveBars / (recent.length - 1)) * 100 : null;
    return {
      candles, latest, fast, slow, currentAtr, atrRatio, directionalGap, bias, strength, momentumShare,
      profileBins, tpoBins, volumesAvailable, volumeSource: sourceLabel, relativeVolume, upVolume, downVolume, neutralVolume,
      bullishShare, bearishShare, neutralShare, buySellShare, deltaWindow, deltaWindowShare,
      cumulativeDelta, cumulativeDeltaSeries, directionalFlow, fvg, volumeValues, positiveBars,
      trendSpark: closes.slice(-28), volumeSpark: volumeValues.slice(-28),
    };
  }, [currentCandles]);

  const correlations = useMemo(() => {
    const matrix: Record<string, Record<string, number | null>> = {};
    for (const row of CORRELATION_ASSETS) {
      matrix[row.key] = {};
      for (const column of CORRELATION_ASSETS) {
        if (row.key === column.key && crossBars[row.key]?.length) {
          matrix[row.key][column.key] = 1;
          continue;
        }
        const leftBars = crossBars[row.key] ?? [];
        const rightBars = crossBars[column.key] ?? [];
        if (!leftBars.length || !rightBars.length) {
          matrix[row.key][column.key] = null;
          continue;
        }
        const paired = alignedReturns(leftBars, rightBars);
        matrix[row.key][column.key] = correlation(paired.left, paired.right);
      }
    }
    return matrix;
  }, [crossBars]);

  const useTpoProfile = profileMode === "tpo" || (profileMode === "profile" && !analytics?.volumesAvailable);
  const profileBins = analytics ? (useTpoProfile ? analytics.tpoBins : analytics.profileBins) : [];
  const profileHasData = profileMode === "vp" ? Boolean(analytics?.volumesAvailable) : profileBins.some((bin) => bin.volume > 0);
  const maxProfile = Math.max(...profileBins.map((bin) => bin.volume), 0);
  const levels = profileHasData ? calculateValueArea(profileBins) : null;
  const sortedBacktests = useMemo(
    () => [...backtests].sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at)),
    [backtests],
  );
  const selectedPerformanceRun = (latestRun?.dataset_id === dataset?.id ? latestRun : null)
    ?? sortedBacktests.find((run) => run.dataset_id === dataset?.id)
    ?? null;
  const performanceMetrics = selectedPerformanceRun?.metrics as Record<string, unknown> | undefined;
  const performanceEquity = latestRun?.dataset_id === dataset?.id ? equity : [];
  const totalReturn = n(performanceMetrics?.total_return_pct as string | number | null | undefined);
  const netPnl = n(performanceMetrics?.net_pnl as string | number | null | undefined);
  const winRate = n(performanceMetrics?.win_rate_pct as string | number | null | undefined);
  const profitFactor = n(performanceMetrics?.profit_factor_net as string | number | null | undefined);
  const maxDrawdown = n(performanceMetrics?.max_drawdown_pct as string | number | null | undefined);
  const tradeCount = selectedPerformanceRun?.trade_count ?? null;

  const topStrategies = useMemo(() => {
    const latestByStrategy = new Map<string, BacktestRun>();
    for (const run of sortedBacktests) {
      if (run.dataset_id !== dataset?.id) continue;
      if (!latestByStrategy.has(run.strategy_name)) latestByStrategy.set(run.strategy_name, run);
    }
    return [...latestByStrategy.values()]
      .sort((left, right) => (Number(right.metrics.total_return_pct) || 0) - (Number(left.metrics.total_return_pct) || 0))
      .slice(0, 50);
  }, [sortedBacktests, dataset?.id]);

  const selectAnalysisTab = useCallback((tab: AnalysisTab) => {
    if (tab === "Dashboard") {
      onGoDashboard();
      return;
    }
    setActiveTab(tab);
    const targetMap: Partial<Record<AnalysisTab, string>> = {
      "Trend Analysis": "ma-timeframes",
      "Volatility": "ma-kpi-volatility",
      "Liquidity": "ma-kpi-liquidity",
      "Correlation": "ma-correlation",
      "Key Levels": "ma-profile",
      "Market Structure": "ma-timeframes",
    };
    requestAnimationFrame(() => {
      const content = document.querySelector<HTMLElement>(".ma-content-scroll");
      if (tab === "Overview") {
        content?.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      content?.querySelector<HTMLElement>(`#${targetMap[tab] ?? "market-analysis-top"}`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }, [onGoDashboard]);

  function saveLayout() {
    try {
      window.localStorage.setItem("quantumtrade.market-analysis.layout.v2", JSON.stringify({ activeTab, activeTf, profileMode, orderFlowMode, showProvenance, chartHeight, chartWidthPercent, chartStyle: analysisChartStyle, savedAt: new Date().toISOString() }));
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch {
      setShowSettings(true);
    }
  }

  function switchTimeframe(key: TimeframeKey) {
    const target = timeframeDatasets[key];
    if (!target) return;
    setActiveTf(key);
    if (target.id !== dataset?.id) onSelectDataset(target.id);
  }

  const sentiment = analytics?.bullishShare ?? null;
  const sentimentTone = sentiment == null ? "unavailable" : sentiment >= 55 ? "bullish" : sentiment <= 45 ? "bearish" : "neutral";
  const lastClose = analytics?.latest.close ?? null;
  const priceDecimals = dataset?.symbol?.includes("JPY") ? 3 : dataset?.symbol?.includes("XAU") ? 2 : 4;
  const closeVsPoc = lastClose != null && levels ? lastClose >= levels.poc : null;
  const insideValueArea = lastClose != null && levels ? lastClose >= levels.val && lastClose <= levels.vah : null;
  const dataBadge = dataset?.classification === "SYNTHETIC" ? "SYNTHETIC / QA" : dataset ? "USER DATASET" : "NO DATASET";
  const profileRange = analytics?.candles.length ? {
    min: Math.min(...analytics.candles.map((bar) => bar.low)),
    max: Math.max(...analytics.candles.map((bar) => bar.high)),
  } : null;
  const profileBinStep = profileRange ? (profileRange.max - profileRange.min) / 26 : 0;
  const profileTop = (price: number) => profileRange
    ? `${Math.max(0, Math.min(100, 100 - ((price - profileRange.min) / (profileRange.max - profileRange.min || 1)) * 100))}%`
    : "50%";
  const volatilityRegime = analytics?.atrRatio == null ? "Unavailable" : analytics.atrRatio > 1.25 ? "High" : analytics.atrRatio < .75 ? "Low" : "Normal";
  const volatilityTone = volatilityRegime === "High" ? "is-gold" : volatilityRegime === "Low" ? "is-cyan" : "is-green";
  const biasIconTone = analytics?.bias === "Bearish" ? "is-red" : analytics?.bias === "Consolidation" ? "is-cyan" : analytics ? "" : "is-muted";
  const chartLastBar = bars.at(-1) ?? null;
  const chartPreviousBar = bars.at(-2) ?? null;
  const displayedChartBar = crosshairBar?.bar ?? chartLastBar;
  const chartLastClose = n(displayedChartBar?.close);
  const chartPreviousClose = crosshairBar ? crosshairBar.previousClose : n(chartPreviousBar?.close);
  const chartChange = chartLastClose != null && chartPreviousClose != null ? chartLastClose - chartPreviousClose : null;
  const chartChangePct = chartChange != null && chartPreviousClose ? (chartChange / chartPreviousClose) * 100 : null;
  const volumeSourceLabel = volumeSource === "real_volume" ? "REAL VOLUME" : volumeSource === "tick_volume" ? "TICK VOLUME" : "VOLUME UNAVAILABLE";
  const closedBarCount = currentCandles.length;
  const unknownCloseCount = bars.filter((bar) => bar.is_closed == null).length;
  const displayedBarTime = displayedChartBar?.timestamp_utc ? new Date(displayedChartBar.timestamp_utc) : null;

  return <section className="market-analysis-page ma-institutional-v2" dir="rtl" id="market-analysis-top" aria-label="داشبورد تحلیل بازار">
    <div className="ma-page-header">
      <button className="ma-home-button" type="button" onClick={onGoDashboard} aria-label="بازگشت به داشبورد" title="داشبورد"><Icon name="home" size={18}/></button>
      <div className="ma-breadcrumb-tab"><strong>تحلیل بازار</strong><button type="button" onClick={onGoDashboard} aria-label="Close Market Analysis tab"><Icon name="close" size={12}/></button></div>
      <div className="ma-page-header-spacer"/>
    </div>

    <nav className="ma-tabbar" aria-label="Market analysis sections">
        {ANALYSIS_TABS.map((tab) =>
        <button key={tab} type="button" aria-current={activeTab === tab ? "page" : undefined} className={activeTab === tab ? "is-active" : ""} onClick={() => selectAnalysisTab(tab)}>{ANALYSIS_TAB_LABELS[tab]}</button>
      )}
      <span className="ma-tabbar-spacer"/>
      <div className="ma-layout-actions">
        <button type="button" className="ma-save-button" onClick={saveLayout}><Icon name="save" size={13}/>{saved ? "Saved" : "Save Layout"}</button>
        <div className="ma-settings-wrap">
          <button type="button" className={`ma-settings-button${showSettings ? " is-active" : ""}`} onClick={() => setShowSettings((value) => !value)} aria-expanded={showSettings} aria-label="Market analysis settings"><Icon name="settings" size={17}/></button>
          {showSettings ? <div className="ma-settings-popover" role="dialog" aria-label="تنظیمات محیط کار">
            <strong>تنظیمات محیط کار</strong>
            <label className="ma-settings-field-label" htmlFor="ma-dataset-select">مجموعه‌داده فعال بازار</label>
            <select id="ma-dataset-select" className="ma-dataset-select" aria-label="Select market dataset" value={dataset?.id ?? ""} onChange={(event) => { onSelectDataset(event.target.value); }}>
              <option value="" disabled>انتخاب مجموعه‌داده</option>
              {datasets.map((item) => <option key={item.id} value={item.id}>{item.symbol} · {displayTimeframe(item.timeframe)} · {item.name}</option>)}
            </select>
            <div className="ma-settings-source"><span>طبقه‌بندی داده</span><b className={dataset?.classification === "SYNTHETIC" ? "is-synthetic" : ""}>{dataBadge}</b></div>
            <label className="ma-settings-check"><input type="checkbox" checked={showProvenance} onChange={(event) => setShowProvenance(event.target.checked)}/> نمایش منشأ داده</label>
            <p>ترجیحات چیدمان به‌صورت محلی در این مرورگر ذخیره می‌شوند.</p>
          </div> : null}
        </div>
      </div>
    </nav>

    <div className="ma-content-scroll maq-workspace">
      <header className="maq-overview-heading">
        <div className="maq-title-block">
          <span className="maq-eyebrow">QUANTUMTRADE / MARKET INTELLIGENCE</span>
          <h1>تحلیل چندبعدی بازار</h1>
          <p>ساختار قیمت، مومنتوم، نوسان و مشارکت حجم بر پایهٔ کندل‌های بسته‌شده</p>
        </div>
        <div className="maq-dataset-meta">
          <strong><bdi dir="ltr">{symbol}</bdi></strong>
          <span>{dataset ? displayTimeframe(dataset.timeframe) : "بدون دیتاست"}</span>
          <span className={`maq-source-badge${dataset?.classification === "SYNTHETIC" ? " is-synthetic" : ""}`}>{dataBadge}</span>
          <span className="maq-source-badge">{closedBarCount.toLocaleString("en-US")} کندل بسته</span>
        </div>
      </header>

      <section className="maq-chart-panel" aria-labelledby="maq-chart-title">
        <div className="maq-chart-panel-header">
          <div className="maq-chart-title-group">
            <div className="maq-chart-title-line">
              <span className={`maq-live-indicator${isLoadingBars ? " is-loading" : bars.length ? " is-connected" : " is-offline"}`} aria-hidden="true"/>
              <h2 id="maq-chart-title">نمودار اصلی بازار</h2>
              <bdi className="maq-symbol-chip" dir="ltr">{symbol} · {displayTimeframe(dataset?.timeframe)}</bdi>
              <span className={`maq-source-badge${dataset?.classification === "SYNTHETIC" ? " is-synthetic" : ""}`}>{dataBadge}</span>
            </div>
            <p>نمودار OHLC تعاملی · ساختار بازار و نواحی ICT · حجم منطبق با منبع دیتاست</p>
          </div>
          <div className="maq-chart-actions">
            <label className="maq-chart-style-control">
              <span>نوع نمودار</span>
              <select aria-label="نوع نمایش نمودار" value={chartStyle} onChange={(event) => setAnalysisChartStyle(event.target.value as ChartStyleKind)}>
                <option value="candles">Candles</option>
                <option value="hollow">Hollow</option>
                <option value="heikin-ashi">Heikin-Ashi</option>
                <option value="line">Line</option>
                <option value="area">Area</option>
              </select>
            </label>
            {hasMoreBars ? <button type="button" className="maq-secondary-action" onClick={onLoadOlderHistory} disabled={isLoadingOlderBars || isLoadingBars}>{isLoadingOlderBars ? "در حال دریافت…" : "دریافت تاریخچهٔ قدیمی‌تر"}</button> : null}
            <button type="button" className="maq-secondary-action" onClick={() => { setChartHeight(492); setChartWidthPercent(100); }} title="بازگردانی ابعاد پیش‌فرض نمودار">بازنشانی اندازه</button>
            <span className="maq-chart-size-label" dir="ltr">{Math.round(chartWidthPercent)}% · {Math.round(chartHeight)}px</span>
          </div>
        </div>
        <div className="maq-price-strip" aria-label="آخرین اطلاعات قیمت">
          <div className="maq-last-price"><span>{crosshairBar ? "قیمت نشانگر" : "آخرین قیمت"}</span><strong dir="ltr">{fmt(chartLastClose, priceDecimals)}</strong><b className={chartChange == null ? "is-muted" : chartChange >= 0 ? "is-green" : "is-red"} dir="ltr">{chartChange == null ? "—" : `${chartChange >= 0 ? "+" : ""}${fmt(chartChange, priceDecimals)} (${chartChangePct == null ? "—" : `${chartChangePct >= 0 ? "+" : ""}${fmt(chartChangePct, 2)}%`})`}</b></div>
          <div className="maq-ohlc-strip" aria-label="Open high low close"><span>O <bdi dir="ltr">{fmt(n(displayedChartBar?.open), priceDecimals)}</bdi></span><span>H <bdi dir="ltr">{fmt(n(displayedChartBar?.high), priceDecimals)}</bdi></span><span>L <bdi dir="ltr">{fmt(n(displayedChartBar?.low), priceDecimals)}</bdi></span><span>C <bdi dir="ltr">{fmt(n(displayedChartBar?.close), priceDecimals)}</bdi></span></div>
          <div className="maq-chart-provenance"><span>{volumeSourceLabel}</span><span>{closedBarCount.toLocaleString("en-US")} closed / {bars.length.toLocaleString("en-US")} loaded</span><span>{displayedBarTime && Number.isFinite(displayedBarTime.getTime()) ? `${displayedBarTime.toISOString().replace("T", " ").slice(0, 19)} UTC` : "زمان کندل نامشخص"}</span></div>
        </div>
        {isLoadingBars && bars.length === 0 ? (
          <div className="maq-chart-state" role="status"><span className="maq-loading-ring"/><strong>در حال دریافت داده‌های نمودار</strong><small>در انتظار پاسخ سرویس Market Data…</small></div>
        ) : bars.length > 0 ? (
          <div className="maq-chart-width-container">
            <div className="chart-shell maq-chart-shell" style={{ height: `${chartHeight}px`, width: `${chartWidthPercent}%`, minWidth: 0, maxWidth: "100%", marginInline: "auto" }}>
              <MarketChart
                bars={bars}
                structureBars={confirmedBars}
                volumeSource={volumeSource}
                ariaLabel={`${symbol} ${displayTimeframe(dataset?.timeframe)} interactive OHLC chart with volume and market structure overlays`}
                hasMoreHistory={hasMoreBars}
                isLoadingOlderHistory={isLoadingOlderBars}
                onLoadOlderHistory={onLoadOlderHistory}
                indicators={indicators}
                indicatorConfigs={indicatorConfigs}
                signalMarkers={signalMarkers}
                trades={trades}
                height={chartHeight}
                widthPercent={chartWidthPercent}
                onHeightChange={setChartHeight}
                onWidthChange={setChartWidthPercent}
                chartStyle={analysisChartStyle}
                activeLayerFlags={marketChartLayers}
                showSessions={showSessions}
                onCrosshairBar={setCrosshairBar}
              />
            </div>
          </div>
        ) : (
          <div className="maq-chart-state" role="status"><Icon name="chart" size={28}/><strong>داده‌ای برای رسم نمودار وجود ندارد</strong><small>از تنظیمات صفحه یک Dataset معتبر انتخاب کنید یا ابتدا داده‌های بازار را بارگذاری کنید. هیچ کندل نمونه‌ای به‌جای دادهٔ واقعی ساخته نمی‌شود.</small></div>
        )}
        <div className="maq-chart-footnote"><span><b>منبع حجم:</b> {volumeSourceLabel}</span><span><b>وضعیت کندل:</b> {unknownCloseCount ? `${unknownCloseCount.toLocaleString("en-US")} کندل با وضعیت بسته‌شدن نامشخص؛ در محاسبات تحلیل وارد نشده‌اند.` : "محاسبات فقط بر اساس کندل‌های تأییدشده انجام می‌شود."}</span><span><b>لایه‌ها:</b> Market Structure · ICT Zones · Volume Profile</span></div>
      </section>


      <div className="ma-kpi-grid" aria-label="Market overview metrics">
        <article className="ma-card ma-bias-card" id="ma-kpi-bias">
          <div className="ma-card-label"><span className="ma-label-icon is-gold"><Icon name="shield" size={13}/></span>سوگیری بازار</div>
          <div className="ma-bias-content">
            <div className={`ma-bull-icon ${biasIconTone}`}>
              {analytics?.bias === "Bullish" ? <BullHeadIcon/> : <Icon name={analytics?.bias === "Bearish" ? "arrow-down" : analytics?.bias === "Consolidation" ? "wave" : "chart"} size={32}/ >}
            </div>
            <div className="ma-bias-copy"><strong className={analytics?.bias === "Bearish" ? "is-red" : analytics?.bias === "Consolidation" ? "is-cyan" : "is-green"}>{analytics?.bias ?? "Unavailable"}</strong><small title="Normalized EMA spread divided by ATR. This is an indicator-strength proxy, not a calibrated probability.">{analytics ? `Strength: ${analytics.strength == null ? "—" : `${fmt(analytics.strength, 0)}%`}` : "Select a dataset to calculate bias"}</small></div>
            <Sparkline values={analytics?.trendSpark ?? []} tone={analytics?.bias === "Bearish" ? "red" : "green"} fill/>
          </div>
        </article>
        <article className="ma-card ma-trend-card">
          <div className="ma-card-label"><span className="ma-label-icon"><Icon name="trend" size={13}/></span>قدرت روند</div>
          <div className="ma-trend-content"><Donut value={analytics?.strength ?? null} size={78}/><div className="ma-trend-legend"><span><i className="is-green"/>روند <b>{analytics?.strength == null ? "—" : `${fmt(analytics.strength, 0)}%`}</b></span><span><i className="is-blue"/>شتاب <b>{analytics?.momentumShare == null ? "—" : `${fmt(analytics.momentumShare, 0)}%`}</b></span><span><i className="is-gold"/>حجم <b>{analytics?.relativeVolume == null ? "—" : `${fmt(analytics.relativeVolume, 0)}%`}</b></span></div></div>
          {showProvenance ? <small className="ma-source-note">Trend = EMA spread / ATR; momentum = rising-bar share; volume = latest / median bar volume.</small> : null}
        </article>
        <article className="ma-card ma-volatility-card" id="ma-kpi-volatility">
          <div className="ma-card-label"><span className="ma-label-icon"><Icon name="wave" size={13}/></span>رژیم نوسان</div>
          <div className="ma-kpi-icon-row"><span className="ma-metric-orb is-blue"><Icon name="wave" size={31}/></span><div className="ma-kpi-main"><strong className={volatilityTone}>{volatilityRegime}</strong><small title="14-period Average True Range">ATR ({displayTimeframe(dataset?.timeframe)}): <b>{fmt(analytics?.currentAtr, priceDecimals)}</b></small></div></div>
          {showProvenance ? <small className="ma-source-note">Relative to median ATR over the latest 80 bars.</small> : null}
        </article>
        <article className="ma-card ma-liquidity-card" id="ma-kpi-liquidity">
          <div className="ma-card-label"><span className="ma-label-icon"><Icon name="drop" size={13}/></span>وضعیت نقدینگی</div>
          <div className="ma-kpi-icon-row"><span className="ma-metric-orb is-blue"><Icon name="drop" size={31}/></span><div className="ma-kpi-main"><strong className={analytics?.volumesAvailable ? "is-green" : "is-muted"}>{analytics?.volumesAvailable ? "Volume Only" : "Unavailable"}</strong><small>عمق: <b>متصل نیست</b></small></div><Sparkline values={analytics?.volumeSpark ?? []}/></div>
          {showProvenance ? <small className="ma-source-note">Bar volume is not Level‑2 order-book depth.</small> : null}
        </article>
        <article className="ma-card ma-correlation-card" id="ma-kpi-correlation">
          <div className="ma-card-label"><span className="ma-label-icon is-cyan"><Icon name="link" size={13}/></span>همبستگی (DXY)</div>
          <div className="ma-corr-kpi"><Icon name="link" size={31}/><strong>{correlations.XAUUSD?.DXY == null ? "—" : fmt(correlations.XAUUSD.DXY, 2)}</strong><Sparkline values={(crossBars.DXY ?? []).slice(-24).map((bar) => bar.close)} tone="blue"/></div>
          <small className="ma-kpi-subtitle">{correlations.XAUUSD?.DXY == null ? (crossLoading ? "Calculating from available datasets…" : "Matching DXY dataset unavailable") : correlationStrengthLabel(correlations.XAUUSD.DXY)}</small>
        </article>
      </div>

      <div className="ma-main-grid">
        <article className="ma-card ma-timeframe-card" id="ma-timeframes">
          <CardHeader title="Multi-Timeframe Analysis" action={undefined}/>
          <div className="ma-card-header-controls">
            <div className="ma-timeframe-pills" role="group" aria-label="Select market timeframe">
              {TIMEFRAMES.map((item) => <button type="button" key={item.key} aria-pressed={activeTf === item.key} className={activeTf === item.key ? "is-active" : ""} onClick={() => switchTimeframe(item.key)} disabled={!timeframeDatasets[item.key]} title={timeframeDatasets[item.key] ? `Open ${item.label} dataset` : `${item.label} dataset unavailable`}>{item.label}</button>)}
            </div>
            <button className="ma-icon-action" type="button" onClick={() => selectAnalysisTab("Trend Analysis")} aria-label="Focus multi-timeframe analysis"><Icon name="expand" size={14}/></button>
          </div>
          <div className="ma-timeframe-columns">
            {TIMEFRAMES.map((timeframe) => {
              const candles = timeframeDatasets[timeframe.key]?.id === dataset?.id ? currentCandles : tfBars[timeframe.key] ?? [];
              const last = candles[candles.length - 1];
              const fast = ema(candles.slice(-100).map((bar) => bar.close), 9);
              const slow = ema(candles.slice(-150).map((bar) => bar.close), 21);
              const atr = candles.length ? atrSeries(candles).at(-1) : null;
              const direction = fast == null || slow == null ? "Unavailable" : Math.abs(fast - slow) < (atr ?? 0) * .08 ? "Consolidation" : fast > slow ? "Uptrend" : "Short-term Bearish";
              const directionClass = direction === "Uptrend" ? "is-green" : direction === "Consolidation" ? "is-cyan" : direction === "Short-term Bearish" ? "is-red" : "is-muted";
              const keyLevel = last?.close;
              return <section className={`ma-timeframe-column${activeTf === timeframe.key ? " is-selected" : ""}`} key={timeframe.key}>
                <h3>{timeframe.title}</h3>
                <strong className={`ma-structure-state ${directionClass}`}><Icon name={direction === "Uptrend" ? "arrow-up" : direction === "Consolidation" ? "arrows" : direction === "Short-term Bearish" ? "arrow-down" : "chart"} size={17}/>{direction}</strong>
                <p>{timeframe.key === "M15" ? `Range: ${candles.length ? `${fmt(Math.min(...candles.slice(-24).map((bar) => bar.low)), priceDecimals)} – ${fmt(Math.max(...candles.slice(-24).map((bar) => bar.high)), priceDecimals)}` : "—"}` : `Key Level: ${fmt(keyLevel, priceDecimals)}`}</p>
                <MiniCandles candles={candles} label={timeframe.label}/>
                {showProvenance ? <small className="ma-timeframe-source">{timeframeDatasets[timeframe.key] ? `${timeframeDatasets[timeframe.key]?.symbol} · ${displayTimeframe(timeframeDatasets[timeframe.key]?.timeframe)}` : "No matching timeframe dataset"}</small> : null}
              </section>;
            })}
          </div>
        </article>

        <article className="ma-card ma-profile-card" id="ma-profile">
          <CardHeader title="Market Profile & Volume Profile"/>
          <button className="ma-icon-action ma-profile-expand" type="button" onClick={() => selectAnalysisTab("Key Levels")} aria-label="Focus Market Profile"><Icon name="expand" size={14}/></button>
          <div className="ma-profile-tabs" role="group" aria-label="Profile calculation mode">
            {[{ id: "profile", label: "Profile" }, { id: "vp", label: "VP" }, { id: "tpo", label: "TPO" }].map((item) => <button type="button" aria-pressed={profileMode === item.id} className={profileMode === item.id ? "is-active" : ""} key={item.id} onClick={() => setProfileMode(item.id as typeof profileMode)}>{item.label}</button>)}
          </div>
          <div className="ma-profile-visual">
            <div className="ma-profile-bars">
              {profileHasData ? [...profileBins].reverse().map((bin, index) => {
                const width = maxProfile > 0 ? (bin.volume / maxProfile) * 100 : 0;
                const isPoc = levels && profileBinStep > 0 && Math.abs(bin.price - levels.poc) <= profileBinStep / 2;
                return <i key={`${bin.index}-${index}`} className={isPoc ? "is-poc" : ""} style={{ width: `${Math.max(2, width)}%` }} title={`${fmt(bin.price, priceDecimals)} · ${fmtCompact(bin.volume)}`}/>;
              }) : <div className="ma-profile-empty">{profileMode === "vp" ? "Volume-at-price data unavailable" : "Profile data unavailable"}</div>}
            </div>
            <div className="ma-profile-axis">{Array.from({ length: 7 }, (_, index) => {
              const value = profileRange ? profileRange.max - (profileRange.max - profileRange.min) * index / 6 : null;
              return <span key={index}>{fmt(value, priceDecimals)}</span>;
            })}</div>
            {levels ? <>
              <div className="ma-profile-level is-vah" style={{ top: profileTop(levels.vah) }}><span>VAH: {fmt(levels.vah, priceDecimals)}</span></div>
              <div className="ma-profile-level is-poc" style={{ top: profileTop(levels.poc) }}><span>POC: {fmt(levels.poc, priceDecimals)}</span></div>
              <div className="ma-profile-level is-val" style={{ top: profileTop(levels.val) }}><span>VAL: {fmt(levels.val, priceDecimals)}</span></div>
            </> : null}
          </div>
          <div className="ma-profile-footer"><span>{useTpoProfile ? "TPO · OHLC range allocation" : `Volume-at-price · ${analytics?.volumeSource ?? "UNAVAILABLE"} · OHLC allocation proxy`}</span><span>{levels ? `${profileMode.toUpperCase()} · ${fmtCompact(levels.total)} units` : "No profile levels"}</span></div>
        </article>

        <article className="ma-card ma-insights-card" id="ma-insights">
          <CardHeader title="Key Insights" icon="lightbulb" action="View Details" onAction={() => selectAnalysisTab("Key Levels")}/>
          <div className="ma-insight-list">
            <div className="ma-insight-item"><span className={`ma-insight-icon ${closeVsPoc == null ? "is-blue" : closeVsPoc ? "is-green" : "is-orange"}`}><Icon name={closeVsPoc == null ? "info" : closeVsPoc ? "check" : "warning"} size={18}/></span><div><strong>{closeVsPoc == null ? "POC level unavailable" : closeVsPoc ? `Price above ${useTpoProfile ? "TPO POC" : "Volume POC proxy"}` : `Price below ${useTpoProfile ? "TPO POC" : "Volume POC proxy"}`}</strong><small>{levels ? `Last close ${fmt(lastClose, priceDecimals)} · POC ${fmt(levels.poc, priceDecimals)}` : "A valid profile is required to evaluate POC."}</small></div></div>
            <div className="ma-insight-item"><span className={`ma-insight-icon ${insideValueArea == null ? "is-blue" : insideValueArea ? "is-green" : "is-orange"}`}><Icon name={insideValueArea == null ? "info" : insideValueArea ? "check" : "warning"} size={18}/></span><div><strong>{insideValueArea == null ? "Value Area unavailable" : insideValueArea ? "Price inside Value Area" : lastClose != null && levels && lastClose > levels.vah ? "Price above Value Area" : "Price below Value Area"}</strong><small>{levels ? `VAL ${fmt(levels.val, priceDecimals)} · VAH ${fmt(levels.vah, priceDecimals)}` : "A valid profile is required to calculate VAH / VAL."}</small></div></div>
            <div className="ma-insight-item"><span className="ma-insight-icon is-blue"><Icon name="info" size={18}/></span><div><strong title={analytics?.fvg ? `Detected ${new Date(analytics.fvg.time).toLocaleString("en-GB")}` : "No unmitigated three-candle gap found in the recent data window"}>{analytics?.fvg ? `${analytics.fvg.mitigation === "partial" ? "Partially mitigated" : "Unmitigated"} FVG` : "No active FVG detected"}</strong><small>{analytics?.fvg ? `${analytics.fvg.direction === "bullish" ? "Bullish" : "Bearish"} · ${fmt(analytics.fvg.lower, priceDecimals)} – ${fmt(analytics.fvg.upper, priceDecimals)}` : "Three-candle gap check · latest 80 closed bars; fully mitigated zones excluded."}</small></div></div>
            <div className="ma-insight-item"><span className="ma-insight-icon is-purple"><Icon name="star" size={18}/></span><div><strong>{sentimentTone === "unavailable" ? "Market sentiment unavailable" : `Market sentiment ${sentimentTone}`}</strong><small>{sentiment == null ? "Volume/candle data is not available." : `${fmt(sentiment, 0)}% bullish · ${analytics?.volumesAvailable ? "volume-weighted proxy" : "equal-weight count proxy"}`}</small></div></div>
            <div className="ma-insight-item"><span className="ma-insight-icon is-blue"><Icon name="chart" size={18}/></span><div><strong>{signalMarkers.length ? `${signalMarkers.length} strategy signal markers loaded` : "No strategy signal markers"}</strong><small>{signalMarkers.length ? "Markers are linked to the active dataset and current strategy version." : "No matching signal calculation is loaded for this dataset and strategy. This is not a NO_SIGNAL engine decision."}</small></div></div>
          </div>
        </article>
      </div>

      <div className="ma-secondary-grid">
        <article className="ma-card ma-orderflow-card" id="ma-orderflow">
          <CardHeader title="Order Flow Analysis"/>
          <div className="ma-card-header-controls ma-orderflow-controls">
            <div className="ma-segment-tabs" role="group" aria-label="Order flow view">
              {[{ id: "delta", label: "Delta" }, { id: "cvd", label: "CVD" }, { id: "footprint", label: "Footprint" }, { id: "imbalance", label: "Imbalance" }].map((item) => <button type="button" aria-pressed={orderFlowMode === item.id} className={orderFlowMode === item.id ? "is-active" : ""} key={item.id} onClick={() => setOrderFlowMode(item.id as typeof orderFlowMode)}>{item.label}</button>)}
            </div>
            <select className="ma-select-like" aria-label="Order flow timeframe" value={dataset?.id ?? ""} disabled={symbolDatasets.length < 2} onChange={(event) => onSelectDataset(event.target.value)}>
              {symbolDatasets.map((item) => <option key={item.id} value={item.id}>{displayTimeframe(item.timeframe)}</option>)}
            </select>
          </div>
          {orderFlowMode === "footprint" || orderFlowMode === "imbalance" ? <div className="ma-orderflow-unavailable"><Icon name="layers" size={23}/><strong>{orderFlowMode === "footprint" ? "Footprint data unavailable" : "Bid/Ask imbalance unavailable"}</strong><span>این Dataset فقط OHLC و حجم تجمیعی دارد؛ Tick Bid/Ask یا Level‑2 برای محاسبه‌ی Footprint و Imbalance متصل نیست.</span></div> : <div className="ma-orderflow-metrics">
            <div className="ma-flow-metric"><span>{orderFlowMode === "delta" ? "Signed Delta Proxy · 14 Bars" : "Cumulative Delta Proxy · Full Window"}</span><strong className={((orderFlowMode === "delta" ? analytics?.deltaWindow : analytics?.cumulativeDelta) ?? 0) >= 0 ? "is-green" : "is-red"}>{fmtCompact(orderFlowMode === "delta" ? analytics?.deltaWindow : analytics?.cumulativeDelta)}</strong><small>{analytics?.volumesAvailable ? `${fmt(analytics.deltaWindowShare, 0)}% net directional share` : "Equal-weight candle-count proxy"}</small><Sparkline values={orderFlowMode === "delta" ? (analytics?.directionalFlow.slice(-14) ?? []) : (analytics?.cumulativeDeltaSeries ?? [])} fill/></div>
            <div className="ma-flow-metric"><span>{orderFlowMode === "delta" ? "Cumulative Delta Proxy · Full Window" : "14-bar CVD Change"}</span><strong className={((orderFlowMode === "delta" ? analytics?.cumulativeDelta : analytics?.deltaWindow) ?? 0) >= 0 ? "is-green" : "is-red"}>{fmtCompact(orderFlowMode === "delta" ? analytics?.cumulativeDelta : analytics?.deltaWindow)}</strong><small>Last {Math.min(80, currentCandles.length)} closed bars · signed candle proxy</small><Sparkline values={analytics?.cumulativeDeltaSeries.slice(-28) ?? []} fill/></div>
            <div className="ma-flow-metric ma-flow-donut"><span>Up / Down Volume Proxy*</span><Donut value={analytics?.buySellShare ?? null} size={69} color="#10B981" label="buy volume proxy"/><small>{analytics?.buySellShare == null ? "Unavailable" : `${fmt(analytics.buySellShare, 0)}% up · ${fmt(100 - analytics.buySellShare, 0)}% down · ${analytics.volumesAvailable ? "bar volume" : "bar count"}`}</small></div>
          </div>}
          <div className="ma-method-note">ESTIMATED · جهت کندل و حجم تجمیعی، Delta/CVD واقعی مبتنی بر Bid/Ask نیستند. Footprint و Imbalance تا زمان اتصال Tick Bid/Ask یا Level‑2 غیرفعال می‌مانند.</div>
        </article>

        <article className="ma-card ma-correlation-matrix-card" id="ma-correlation">
          <CardHeader title="Correlation Matrix" action="See All" onAction={() => selectAnalysisTab("Correlation")}/>
          <div className="ma-correlation-table-wrap"><table className="ma-correlation-table"><thead><tr><th></th>{CORRELATION_ASSETS.map((asset) => <th key={asset.key}>{asset.key === "SP500" ? "S&P 500" : asset.label}</th>)}</tr></thead><tbody>{CORRELATION_ASSETS.map((row) => <tr key={row.key}><th>{row.key === "SP500" ? "S&P 500" : row.label}</th>{CORRELATION_ASSETS.map((column) => {
            const value = correlations[row.key]?.[column.key] ?? null;
            const tone = value == null ? "is-empty" : value > .2 ? "is-positive" : value < -.2 ? "is-negative" : "is-neutral";
            return <td key={column.key} className={tone}>{value == null ? "—" : fmt(value, 2)}</td>;
          })}</tr>)}</tbody></table></div>
          {showProvenance ? <small className="ma-source-note">Pearson correlation of aligned close-to-close returns · {crossLoading ? "loading" : displayTimeframe(dataset?.timeframe)}</small> : null}
        </article>

        <article className="ma-card ma-sentiment-card" id="ma-sentiment">
          <CardHeader title="Sentiment Analysis"/>
          <HalfGauge value={sentiment} label={analytics?.volumesAvailable ? "Volume-weighted candle proxy" : "Equal-weight candle-count proxy"}/>
          <div className="ma-sentiment-legend"><span><i className="is-green"/>صعودی <b>{analytics?.bullishShare == null ? "—" : `${fmt(analytics.bullishShare, 0)}%`}</b></span><span><i className="is-neutral"/>خنثی <b>{analytics?.neutralShare == null ? "—" : `${fmt(analytics.neutralShare, 0)}%`}</b></span><span><i className="is-red"/>نزولی <b>{analytics?.bearishShare == null ? "—" : `${fmt(analytics.bearishShare, 0)}%`}</b></span><Sparkline values={analytics?.trendSpark ?? []}/></div>
          {showProvenance ? <small className="ma-method-note">Candle-direction volume share; not an exchange-wide sentiment feed.</small> : null}
        </article>

        <article className="ma-card ma-calendar-card" id="ma-calendar">
          <CardHeader title="تقویم اقتصادی" action="See All" onAction={() => window.open("https://www.forexfactory.com/calendar", "_blank", "noopener,noreferrer")}/>
          <div className="ma-calendar-empty"><span className="ma-calendar-icon"><Icon name="calendar" size={20}/></span><strong>خوراک رویدادهای دارای مجوز متصل نیست</strong><p>رویدادهای نمونه یا زمان‌بندی تأییدنشده نمایش داده نمی‌شود. تقویم منبع رسمی را باز کنید.</p><a href="https://www.forexfactory.com/calendar" target="_blank" rel="noreferrer">باز کردن Forex Factory <Icon name="external" size={12}/></a></div>
          {showProvenance ? <small className="ma-source-note">External calendar is not scraped or republished by this application.</small> : null}
        </article>
      </div>

      <div className="ma-performance-grid">
        <article className="ma-card ma-performance-card" id="ma-performance">
          <div className="ma-performance-heading"><CardHeader title="عملکرد استراتژی"/><span className="ma-performance-scope">مجموعه‌داده انتخاب‌شده · آخرین اجرای ذخیره‌شده</span></div>
          <div className="ma-performance-columns">
            <div className="ma-performance-total"><span>سود و زیان کل</span><strong className={totalReturn == null ? "is-muted" : totalReturn >= 0 ? "is-green" : "is-red"}>{totalReturn == null ? "—" : `${totalReturn >= 0 ? "+" : ""}${fmt(totalReturn, 2)}%`}</strong><b className={netPnl == null ? "is-muted" : netPnl >= 0 ? "is-green" : "is-red"}>{netPnl == null ? "No saved run" : `${netPnl >= 0 ? "+" : ""}${fmt(netPnl, 2)} ${String(performanceMetrics?.quote_currency ?? "")}`}</b><Sparkline values={performanceEquity.map((point) => Number(point.equity))} fill/></div>
            <div className="ma-performance-metric"><span>نرخ برد</span><Donut value={winRate} size={65}/></div>
            <div className="ma-performance-metric"><span>ضریب سود</span><strong>{fmt(profitFactor, 2)}</strong></div>
            <div className="ma-performance-metric"><span>حداکثر افت سرمایه</span><strong className="is-red">{maxDrawdown == null ? "—" : `-${fmt(Math.abs(maxDrawdown), 2)}%`}</strong></div>
            <div className="ma-performance-metric"><span>تعداد معاملات</span><strong>{tradeCount == null ? "—" : tradeCount.toLocaleString("en-US")}</strong></div>
          </div>
          {showProvenance ? <small className="ma-source-note">{selectedPerformanceRun ? `Saved run: ${selectedPerformanceRun.strategy_name} · ${selectedPerformanceRun.engine_version}` : "No saved backtest run for this Dataset."}</small> : null}
        </article>
        <article className="ma-card ma-top-strategies-card" id="ma-top-strategies">
          <CardHeader title="Top Strategies" action="See All" onAction={() => setShowAllStrategies(true)}/>
          <div className="ma-top-strategy-list">
            {topStrategies.length ? topStrategies.slice(0, 3).map((run, index) => {
              const value = n(run.metrics.total_return_pct as string | number | null | undefined);
              const strategyEquity = sortedBacktests
                .filter((item) => item.dataset_id === dataset?.id && item.strategy_name === run.strategy_name)
                .slice(0, 12)
                .reverse()
                .map((item) => n(item.metrics.total_return_pct as string | number | null | undefined))
                .filter((point): point is number => point != null);
              return <div className="ma-top-strategy" key={run.id}><span className={`ma-strategy-icon is-${index}`}><Icon name={strategyIcon(run.strategy_name)} size={12}/></span><strong>{run.strategy_name}</strong><b className={value == null ? "is-muted" : value >= 0 ? "is-green" : "is-red"}>{value == null ? "—" : `${value >= 0 ? "+" : ""}${fmt(value, 2)}%`}</b><Sparkline values={strategyEquity} title="Recorded backtest return history for this strategy on the selected dataset"/></div>;
            }) : <div className="ma-strategies-empty">{dataset ? "No saved strategy performance for this dataset." : "Select a dataset to compare saved strategies."}</div>}
          </div>
        </article>
      </div>

      {!dataset ? <div className="ma-no-dataset"><Icon name="chart" size={22}/><strong>مجموعه‌داده بازاری انتخاب نشده است</strong><span>Import or select a valid Dataset to populate Market Analysis with measured values.</span></div> : null}
    </div>
    {showAllStrategies ? <>
      <button type="button" className="ma-dialog-backdrop" aria-label="Close all strategies" onClick={() => setShowAllStrategies(false)}/>
      <section className="ma-strategy-dialog" role="dialog" aria-modal="true" aria-labelledby="ma-strategy-dialog-title">
        <header><div><h2 id="ma-strategy-dialog-title">عملکرد استراتژی‌های ذخیره‌شده</h2><p>Sorted by recorded return · values from saved backtest runs</p></div><button type="button" onClick={() => setShowAllStrategies(false)} aria-label="Close strategy list"><Icon name="close" size={17}/></button></header>
        <div className="ma-strategy-dialog-list">
          {topStrategies.length ? topStrategies.map((run) => {
            const value = n(run.metrics.total_return_pct as string | number | null | undefined);
            const sourceDataset = datasets.find((item) => item.id === run.dataset_id);
            return <div className="ma-strategy-dialog-row" key={run.id}><span><strong>{run.strategy_name}</strong><small>{sourceDataset ? `${sourceDataset.symbol} · ${displayTimeframe(sourceDataset.timeframe)}` : "Dataset not available"} · {new Date(run.created_at).toLocaleDateString("en-US")}</small></span><b className={value == null ? "is-muted" : value >= 0 ? "is-green" : "is-red"}>{value == null ? "—" : `${value >= 0 ? "+" : ""}${fmt(value, 2)}%`}</b></div>;
          }) : <p className="ma-strategies-empty">{dataset ? "No saved strategy performance for this dataset." : "Select a dataset to compare saved strategies."}</p>}
        </div>
      </section>
    </> : null}
  </section>;
}
