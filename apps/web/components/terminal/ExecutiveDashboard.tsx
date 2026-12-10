"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type {
  BacktestRun,
  Dataset,
  IndicatorSeries,
  LiveQuote,
  MarketBar,
  Mt5SnapshotStatus,
  StrategySignalMarker,
  SystemStatus,
} from "@/lib/types";
import { computeMarketRegime, computeVolumeProfile } from "@/lib/terminal-analytics";
import { buildPreviewBars, type ComparisonOverlaySeries, type IndicatorConfig } from "@/lib/chart-tv-helpers";
import {
  MarketChart,
  type ChartDrawingAction,
  type ChartLayerFlags,
  type ChartPriceAlert,
  type ChartStyleKind,
} from "@/components/MarketChart";
import { ReferenceChartPreview } from "./ReferenceChartPreview";
import { TerminalIcon } from "./TerminalIcon";

type FeedState = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";

const EXEC_CHART_SIZE_KEY = "quantumtrade-exec-chart-size-v1";
const MIN_CHART_HEIGHT = 320;
const MAX_CHART_HEIGHT = 860;
const DEFAULT_CHART_HEIGHT = 420;
const MIN_CHART_WIDTH = 60;
const MAX_CHART_WIDTH = 100;

type Props = {
  dataset: Dataset | null;
  datasets: Dataset[];
  bars: MarketBar[];
  volumeSource: "real_volume" | "tick_volume" | null;
  systemStatus: SystemStatus | null;
  mt5Status: Mt5SnapshotStatus | null;
  liveQuote: LiveQuote | null;
  liveBar: MarketBar | null;
  feedState: FeedState;
  previewMode: boolean;
  previewTimeframe?: string;
  chartStyle?: ChartStyleKind;
  priceAlerts?: ChartPriceAlert[];
  isReplay?: boolean;
  replayPosition?: number;
  isLoadingBars: boolean;
  hasMoreBars: boolean;
  isLoadingOlderBars: boolean;
  indicators: IndicatorSeries[];
  selectedIndicators: string[];
  indicatorConfigs?: Record<string, Partial<IndicatorConfig>>;
  showSessions?: boolean;
  comparisonOverlay?: ComparisonOverlaySeries | null;
  screenshotTrigger?: number;
  onScreenshotCaptured?: (ok: boolean) => void;
  chartToolbar?: ReactNode;
  signals: StrategySignalMarker[];
  backtests: BacktestRun[];
  drawingCommand: { action: ChartDrawingAction; sequence: number } | null;
  onSelectTimeframe: (timeframe: string) => void;
  onToggleIndicator?: (indicator: string, enabled: boolean) => void;
  onLoadOlderHistory: () => void;
  onChartFullscreen: () => void;
  onRefresh: () => void;
  onTogglePreview: () => void;
  onNotice: (message: string) => void;
};

const priceFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integerFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function finite(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function price(value: number | null | undefined): string { return value === null || value === undefined || !Number.isFinite(value) ? "—" : priceFmt.format(value); }
function pct(value: number | null | undefined, digits = 2): string { return value === null || value === undefined || !Number.isFinite(value) ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`; }
function timeframeKey(value: string): string {
  const normalized = value.toUpperCase().replace("MIN", "M").replace("HOUR", "H");
  const minuteSuffix = normalized.match(/^(\d+)M$/);
  if (minuteSuffix) return `M${minuteSuffix[1]}`;
  const hourSuffix = normalized.match(/^(\d+)H$/);
  if (hourSuffix) return `H${hourSuffix[1]}`;
  return normalized;
}
function timeframeDisplay(value: string): string {
  const k = timeframeKey(value);
  if (k === "H1") return "1H";
  if (k === "H4") return "4H";
  if (k === "D1") return "1D";
  if (k === "W1") return "1W";
  if (k === "MN1") return "1M";
  const m = k.match(/^M(\d+)$/);
  if (m) return `${m[1]}M`;
  return k;
}
function getTimeframeMatches(datasets: Dataset[], symbol: string, timeframe: string): Dataset | null {
  const target = timeframeKey(timeframe);
  return datasets.find((item) => item.symbol === symbol && timeframeKey(item.timeframe) === target) ?? null;
}
function statusFrom(value: string | null | undefined): "good" | "warning" | "bad" | "muted" {
  const normalized = (value ?? "").toUpperCase();
  if (["CONNECTED", "HEALTHY", "AVAILABLE", "ENABLED", "SNAPSHOT_AVAILABLE", "READY", "OK", "PASS", "VALID", "CLEAN", "ACCEPTED"].some((token) => normalized.includes(token))) return "good";
  if (["ERROR", "FAILED", "FAIL", "INVALID", "REJECTED", "DISCONNECTED", "NOT_CONNECTED", "UNAVAILABLE"].some((token) => normalized.includes(token))) return "bad";
  if (["DELAYED", "STALE", "CONNECTING", "WARNING", "PENDING", "LICENSE_REQUIRED", "DATA_UNAVAILABLE", "DISABLED"].some((token) => normalized.includes(token))) return "warning";
  return "muted";
}
function ageLabel(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}
function makeSparkline(values: number[]): string {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, Math.abs(max) * 0.00001, 1e-8);
  return values.map((value, index) => `${index === 0 ? "M" : "L"}${(index / (values.length - 1)) * 100},${30 - ((value - min) / span) * 24}`).join(" ");
}
function sampleSparkline(variant: number): string {
  const lines = [
    "M0 24 C8 23 11 17 17 19 S27 29 35 18 S45 8 53 15 S65 23 71 12 S84 8 91 12 S96 8 100 4",
    "M0 22 C8 26 12 8 20 14 S30 24 38 17 S47 3 56 9 S68 22 75 13 S88 7 93 9 S97 8 100 3",
    "M0 21 C8 20 13 9 20 15 S29 25 37 18 S47 7 55 13 S66 24 74 12 S88 8 94 13 S98 6 100 4",
    "M0 25 C8 19 12 22 18 17 S27 8 35 14 S45 20 52 13 S64 3 72 9 S83 17 90 10 S97 9 100 5",
  ];
  return lines[variant % lines.length];
}

function Sparkline({ values, sample = false, variant = 0, tone = "emerald" }: { values: number[]; sample?: boolean; variant?: number; tone?: "emerald" | "cyan" | "gold" }) {
  const path = sample ? sampleSparkline(variant) : makeSparkline(values);
  return (
    <svg className={`qt-exec-sparkline is-${tone}`} viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      {path ? (
        <>
          <path className="qt-spark-fill" d={`${path} L100 34 L0 34 Z`} />
          <path className="qt-spark-line" d={path} />
        </>
      ) : (
        <line className="qt-spark-line" x1="0" y1="22" x2="100" y2="22" strokeOpacity="0.22" />
      )}
    </svg>
  );
}

function PanelHeading({ icon, title, hint }: { icon: "chart" | "database" | "brain" | "analytics" | "target" | "news" | "strategy" | "activity"; title: string; hint?: string }) {
  return <div className="qt-exec-panel-heading"><span className="qt-exec-panel-icon"><TerminalIcon name={icon} size={16}/></span><div><h2>{title}</h2>{hint ? <small>{hint}</small> : null}</div></div>;
}

function StatusDot({ state }: { state: "good" | "warning" | "bad" | "muted" }) { return <i className={`qt-exec-status-dot is-${state}`} aria-hidden="true"/>; }

function RegimeDial({ previewMode, tone, label }: { previewMode: boolean; tone: string; label: string }) {
  const dialClass = previewMode ? `qt-exec-regime-dial is-${tone}` : `qt-exec-regime-dial is-derived is-${tone}`;
  return (
    <div className={dialClass} aria-label={previewMode ? "Sample regime confidence 68 percent" : `Computed market regime: ${label}; confidence is not calibrated`}>
      <div className="qt-exec-regime-dial-inner">
        {previewMode ? <><strong>68%</strong><span>sample</span></> : <><TerminalIcon name="activity" size={21}/><span>REGIME</span></>}
      </div>
    </div>
  );
}

function metricVolatility(bars: MarketBar[]): number | null {
  const closes = bars.slice(-49).map((bar) => finite(bar.close)).filter((value): value is number => value !== null && value > 0);
  if (closes.length < 9) return null;
  const returns = closes.slice(1).map((close, index) => Math.log(close / closes[index]));
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / Math.max(1, returns.length - 1);
  return Math.sqrt(variance) * 100;
}

function EmptyEvidence({ title, detail }: { title: string; detail: string }) {
  return <div className="qt-exec-empty-evidence"><span><TerminalIcon name="database" size={16}/></span><strong>{title}</strong><p>{detail}</p></div>;
}

function formatUtc(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date) + " UTC";
}

export function ExecutiveDashboard({
  dataset, datasets, bars, volumeSource, systemStatus, mt5Status, liveQuote, liveBar, feedState, previewMode,
  previewTimeframe = "H1", chartStyle = "candles", priceAlerts = [], isReplay = false, replayPosition,
  isLoadingBars, hasMoreBars, isLoadingOlderBars, indicators, selectedIndicators, indicatorConfigs,
  showSessions = false, comparisonOverlay = null, screenshotTrigger = 0, onScreenshotCaptured, chartToolbar,
  signals, backtests,
  drawingCommand, onSelectTimeframe, onToggleIndicator, onLoadOlderHistory, onChartFullscreen, onRefresh, onTogglePreview, onNotice,
}: Props) {
  const [range, setRange] = useState<"TODAY" | "24H" | "7D">("TODAY");
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [execChartHeight, setExecChartHeight] = useState(DEFAULT_CHART_HEIGHT);
  const [execChartWidthPercent, setExecChartWidthPercent] = useState(100);
  const [layerFlags, setLayerFlags] = useState<Omit<ChartLayerFlags, "vwap">>({
    marketStructure: true,
    ictZones: true,
    volumeProfile: true,
  });
  const [hoverCandle, setHoverCandle] = useState<{ bar: MarketBar; previousClose: number | null } | null>(null);
  const rightDragRef = useRef<{ pointerId: number; startX: number; startWidth: number; parentWidth: number } | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setNowMs(Date.now());
      try {
        const stored = window.localStorage.getItem(EXEC_CHART_SIZE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as { height?: unknown; widthPercent?: unknown };
          if (typeof parsed.height === "number" && Number.isFinite(parsed.height)) {
            setExecChartHeight(Math.max(MIN_CHART_HEIGHT, Math.min(MAX_CHART_HEIGHT, Math.round(parsed.height))));
          }
          if (typeof parsed.widthPercent === "number" && Number.isFinite(parsed.widthPercent)) {
            setExecChartWidthPercent(Math.max(MIN_CHART_WIDTH, Math.min(MAX_CHART_WIDTH, Math.round(parsed.widthPercent))));
          }
        }
      } catch {
        // Ignore storage errors
      }
    });
    const intervalId = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const persistChartSize = useCallback((heightVal: number, widthVal: number) => {
    try {
      window.localStorage.setItem(EXEC_CHART_SIZE_KEY, JSON.stringify({ height: heightVal, widthPercent: widthVal }));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleChartHeightChange = useCallback((nextHeight: number) => {
    const clamped = Math.max(MIN_CHART_HEIGHT, Math.min(MAX_CHART_HEIGHT, Math.round(nextHeight)));
    setExecChartHeight(clamped);
    setExecChartWidthPercent((currW) => {
      persistChartSize(clamped, currW);
      return currW;
    });
  }, [persistChartSize]);

  const handleChartWidthChange = useCallback((nextWidth: number) => {
    const clamped = Math.max(MIN_CHART_WIDTH, Math.min(MAX_CHART_WIDTH, Math.round(nextWidth)));
    setExecChartWidthPercent(clamped);
    setExecChartHeight((currH) => {
      persistChartSize(currH, clamped);
      return currH;
    });
  }, [persistChartSize]);

  const applyPresetSize = useCallback((heightVal: number, widthVal: number) => {
    const h = Math.max(MIN_CHART_HEIGHT, Math.min(MAX_CHART_HEIGHT, Math.round(heightVal)));
    const w = Math.max(MIN_CHART_WIDTH, Math.min(MAX_CHART_WIDTH, Math.round(widthVal)));
    setExecChartHeight(h);
    setExecChartWidthPercent(w);
    persistChartSize(h, w);
  }, [persistChartSize]);

  const onRightEdgePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const centerWidth = event.currentTarget.closest(".qt-exec-center")?.clientWidth ?? 900;
    rightDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: execChartWidthPercent,
      parentWidth: Math.max(centerWidth, 320),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const onRightEdgePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = rightDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaPercent = ((event.clientX - drag.startX) / drag.parentWidth) * 100 * 1.6;
    handleChartWidthChange(drag.startWidth + deltaPercent);
  };

  const onRightEdgePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (rightDragRef.current?.pointerId !== event.pointerId) return;
    rightDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const effectiveLayers: ChartLayerFlags = useMemo(
    () => ({ ...layerFlags, vwap: selectedIndicators.includes("VWAP") }),
    [layerFlags, selectedIndicators],
  );

  const previewSeries = useMemo(
    () => (previewMode ? buildPreviewBars(previewTimeframe) : []),
    [previewMode, previewTimeframe],
  );

  const regime = useMemo(() => computeMarketRegime(bars), [bars]);
  const profile = useMemo(() => computeVolumeProfile(bars, volumeSource, { binCount: 18, maxSampleBars: 480 }), [bars, volumeSource]);
  const latest = previewMode ? (previewSeries[previewSeries.length - 1] ?? null) : (bars[bars.length - 1] ?? null);
  const previous = previewMode ? (previewSeries[previewSeries.length - 2] ?? null) : (bars[bars.length - 2] ?? null);
  const close = finite(latest?.close);
  const previousClose = finite(previous?.close);
  void close;
  void previousClose;
  const liveReady = feedState === "CONNECTED" && liveQuote?.state === "QUOTE_AVAILABLE" && finite(liveQuote.age_seconds) !== null && Number(liveQuote.age_seconds) <= 5;
  const rangeBars = useMemo(() => {
    if (previewMode || bars.length === 0) return bars;
    const lastTimestamp = Date.parse(bars[bars.length - 1]?.timestamp_utc ?? "");
    if (!Number.isFinite(lastTimestamp)) return [];
    const cutoff = range === "TODAY"
      ? Date.UTC(new Date(lastTimestamp).getUTCFullYear(), new Date(lastTimestamp).getUTCMonth(), new Date(lastTimestamp).getUTCDate())
      : lastTimestamp - (range === "24H" ? 24 : 24 * 7) * 60 * 60 * 1000;
    return bars.filter((bar) => {
      const timestamp = Date.parse(bar.timestamp_utc);
      return Number.isFinite(timestamp) && timestamp >= cutoff && timestamp <= lastTimestamp;
    });
  }, [bars, previewMode, range]);
  const rangeFirstClose = finite(rangeBars[0]?.close);
  const rangeLastClose = finite(rangeBars[rangeBars.length - 1]?.close);
  const rangeChangePct = rangeBars.length >= 2 && rangeFirstClose !== null && rangeLastClose !== null && rangeFirstClose !== 0
    ? ((rangeLastClose - rangeFirstClose) / rangeFirstClose) * 100
    : null;
  const recentVolatility = useMemo(() => metricVolatility(rangeBars), [rangeBars]);
  const lastSignals = useMemo(() => [...signals].sort((a, b) => Date.parse(a.execution_time_utc) - Date.parse(b.execution_time_utc)).slice(-2).reverse(), [signals]);
  const recentRuns = useMemo(() => [...backtests].slice(0, 4), [backtests]);
  const symbol = previewMode ? "XAUUSD" : dataset?.symbol ?? "XAUUSD";
  const chartTimeframe = previewMode ? "H1" : dataset?.timeframe ?? "H1";
  const activeDisplayTimeframe = previewMode ? previewTimeframe : chartTimeframe;
  const calendarSourceState = systemStatus?.data_conditional_modules?.FOREX_FACTORY_EVENT_INGESTION ?? null;
  const apiState = systemStatus ? "good" as const : "muted" as const;
  const databaseState = statusFrom(systemStatus?.database);
  const mt5State = previewMode ? "warning" as const : mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE" ? "good" as const : statusFrom(systemStatus?.mt5_agent);
  const feedStatus: "good" | "warning" | "bad" | "muted" = feedState === "CONNECTED" ? "good" : feedState === "ERROR" ? "bad" : feedState === "CONNECTING" ? "warning" : "muted";
  const historicalState = dataset && bars.length ? statusFrom(dataset.quality_status) : "muted";
  const quoteAge = finite(liveQuote?.age_seconds);
  const barAge = nowMs !== null && latest?.timestamp_utc ? (nowMs - new Date(latest.timestamp_utc).getTime()) / 1000 : null;
  const dataAge = liveReady ? quoteAge : barAge;
  const validHighs = bars.slice(-480).map((bar) => finite(bar.high)).filter((value): value is number => value !== null);
  const validLows = bars.slice(-480).map((bar) => finite(bar.low)).filter((value): value is number => value !== null);
  const high = validHighs.length ? Math.max(...validHighs) : null;
  const low = validLows.length ? Math.min(...validLows) : null;
  const rangeSignalCounts = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => 0);
    if (previewMode || rangeBars.length < 2) return counts;
    const start = Date.parse(rangeBars[0].timestamp_utc);
    const end = Date.parse(rangeBars[rangeBars.length - 1].timestamp_utc);
    const span = end - start;
    if (!Number.isFinite(start) || !Number.isFinite(end) || span <= 0) return counts;
    for (const signal of signals) {
      const timestamp = Date.parse(signal.execution_time_utc);
      if (!Number.isFinite(timestamp) || timestamp < start || timestamp > end) continue;
      const bucket = Math.min(11, Math.floor(((timestamp - start) / span) * 12));
      counts[bucket] += 1;
    }
    return counts;
  }, [signals, rangeBars, previewMode]);
  const signalCount = previewMode ? 3 : rangeSignalCounts.reduce((sum, value) => sum + value, 0);
  const dataQualityLabel = dataset ? dataset.quality_status : "Unavailable";
  const marketTime = nowMs !== null ? new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(nowMs)) : "—";

  const displayCandle = hoverCandle?.bar ?? latest;
  const displayOpen = finite(displayCandle?.open);
  const displayHigh = finite(displayCandle?.high);
  const displayLow = finite(displayCandle?.low);
  const displayClose = finite(displayCandle?.close);
  const displayPrev = hoverCandle ? hoverCandle.previousClose : previousClose;
  const displayDelta = displayClose !== null && displayPrev !== null ? displayClose - displayPrev : null;
  const displayDeltaPct = displayDelta !== null && displayPrev ? (displayDelta / displayPrev) * 100 : null;

  const levels = previewMode ? [
    ["PDH", "2,713.25", "+0.15%", "positive"], ["PWH", "2,716.80", "+0.33%", "positive"],
    ["Session High", "2,712.40", "+0.22%", "positive"], ["VWAP", "2,707.62", "−0.04%", "negative"],
    ["POC", "2,706.35", "−0.11%", "negative"], ["VAL", "2,702.10", "−0.32%", "negative"],
  ] as const : [
    ["Dataset High", price(high), "range", "neutral"], ["Dataset Low", price(low), "range", "neutral"],
    ["Last Close", price(close), "latest", "neutral"], ["POC", price(profile?.poc), "profile", "neutral"],
    ["VAH", price(profile?.vah), "profile", "neutral"], ["VAL", price(profile?.val), "profile", "neutral"],
  ] as const;

  const timeframeOptions = [
    { key: "H1", label: "1H" }, { key: "M15", label: "15M" }, { key: "M1", label: "1M" },
  ];

  const connectionRows = [
    { label: "MT5 Demo Bridge", detail: mt5Status?.snapshot_state ?? systemStatus?.mt5_agent ?? "Not reported", state: previewMode ? "good" as const : mt5State, statusLabel: previewMode ? "Healthy" : mt5State === "good" ? "Healthy" : mt5State === "warning" ? "Attention" : mt5State === "bad" ? "Error" : "Unavailable" },
    { label: "Broker Price Feed", detail: previewMode ? "Illustrative broker sample" : feedState, state: previewMode ? "good" as const : feedStatus, statusLabel: previewMode ? "Healthy" : feedStatus === "good" ? "Healthy" : feedStatus === "warning" ? "Attention" : feedStatus === "bad" ? "Error" : "Unavailable" },
    { label: "Historical Data", detail: previewMode ? "Illustrative OHLCV fixture" : dataset ? `${integerFmt.format(dataset.bar_count)} bars · ${dataset.quality_status}` : "No Dataset selected", state: previewMode ? "good" as const : historicalState, statusLabel: previewMode ? "Healthy" : historicalState === "good" ? "Healthy" : historicalState === "warning" ? "Attention" : historicalState === "bad" ? "Error" : "Unavailable" },
    { label: "News Provider", detail: previewMode ? "Simulated sample · delayed" : "Provider status not exposed by API", state: previewMode ? "warning" as const : "muted" as const, statusLabel: previewMode ? "Delayed" : "Unavailable" },
    { label: "Economic Calendar", detail: previewMode ? "No calendar connection in sample" : calendarSourceState ?? "Not reported by API", state: previewMode ? "bad" as const : statusFrom(calendarSourceState), statusLabel: previewMode ? "Not connected" : statusFrom(calendarSourceState) === "good" ? "Healthy" : statusFrom(calendarSourceState) === "warning" ? "Attention" : statusFrom(calendarSourceState) === "bad" ? "Error" : "Unavailable" },
  ];

  return (
    <section className="qt-executive-dashboard" aria-label="QuantumTrade Executive Command Center" data-preview={previewMode ? "true" : "false"}>
      <div className="qt-exec-left-rail">
        <section className="qt-exec-panel qt-exec-regime-panel">
          <div className="qt-exec-panel-topline"><PanelHeading icon="activity" title="Market Regime"/><button type="button" onClick={() => onNotice("Market Regime detail is derived from the selected Dataset. Confidence calibration is not currently exposed by the engine.")}>See More <TerminalIcon name="chevron" size={12}/></button></div>
          <div className="qt-exec-regime-state"><span className={`qt-exec-regime-symbol is-${previewMode ? "bullish" : regime.tone}`}><TerminalIcon name="trend" size={19}/></span><div><strong>{previewMode ? "Transition → Bullish" : regime.label}</strong><small>{previewMode ? "Illustrative regime state" : regime.detail}</small></div></div>
          <div className="qt-exec-regime-body">
            <RegimeDial previewMode={previewMode} tone={previewMode ? "bullish" : regime.tone} label={regime.label}/>
            <div className="qt-exec-regime-breakdown">
              {previewMode ? <>
                <div className="qt-regime-row"><span>Uptrend</span><b>58%</b><i><u style={{ width: "58%" }}/></i></div>
                <div className="qt-regime-row is-range"><span>Range</span><b>27%</b><i><u style={{ width: "27%" }}/></i></div>
                <div className="qt-regime-row is-down"><span>Downtrend</span><b>15%</b><i><u style={{ width: "15%" }}/></i></div>
              </> : <>
                <div className="qt-regime-fact"><span>Selected timeframe</span><b>{dataset?.timeframe ?? "—"}</b></div>
                <div className="qt-regime-fact"><span>Bars evaluated</span><b>{integerFmt.format(Math.min(bars.length, 48))} / 48</b></div>
                <div className="qt-regime-fact"><span>Confidence</span><b>Not calibrated</b></div>
              </>}
            </div>
          </div>
          <div className="qt-exec-session-line"><StatusDot state={previewMode ? "good" : "muted"}/><span>{previewMode ? "Session: London / NY Overlap · sample" : `London reference clock: ${nowMs !== null ? new Intl.DateTimeFormat("en-US", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(nowMs)) : "—"} · session classification unavailable`}</span></div>
        </section>

        <section className="qt-exec-panel qt-exec-connections-panel">
          <PanelHeading icon="database" title="Data & Connections" hint="Provider health and provenance"/>
          <div className="qt-exec-connection-list">
            {connectionRows.map((item) => <div className={`qt-exec-connection-row${previewMode ? " is-preview" : ""}`} key={item.label} title={item.detail}>
              <StatusDot state={item.state}/><span className="qt-exec-connection-name">{item.label}</span><b className={`is-${item.state}`}>{item.statusLabel}</b>
              {!previewMode ? <small title={item.detail}>{item.detail}</small> : null}
            </div>)}
          </div>
          <div className="qt-exec-provenance-legend"><span><i className="is-broker"/>Broker</span><span><i className="is-provider"/>Provider</span><span><i className="is-estimated"/>Estimated</span><span><i className="is-simulated"/>Simulated</span></div>
        </section>

        <section className="qt-exec-panel qt-exec-ai-brief-panel">
          <div className="qt-exec-panel-topline"><PanelHeading icon="brain" title="AI Market Brief"/><button type="button" onClick={() => onNotice("No evidence-linked AI market briefing endpoint is currently exposed to the Dashboard.")}>See More <TerminalIcon name="chevron" size={12}/></button></div>
          {previewMode ? <ol className="qt-exec-brief-list">
            <li><b>1H</b><span>Structure remains constructive</span></li>
            <li><b>15M</b><span>Pullback near prior value area</span></li>
            <li><b>Risk</b><span>High-impact event risk later today</span></li>
          </ol> : <EmptyEvidence title="Briefing not available" detail={systemStatus?.ai_provider ? `AI provider status: ${systemStatus.ai_provider}. No evidence-linked briefing was returned.` : "Configure an AI provider and connect its evidence-linked briefing endpoint."}/>}
          <div className="qt-exec-brief-foot"><TerminalIcon name="shield" size={13}/><span>{previewMode ? "Sample copy · not sourced analysis" : "AI output requires source-backed evidence"}</span></div>
        </section>
      </div>

      <div className="qt-exec-center">
        <div className="qt-exec-dashboard-heading">
          <div className="qt-exec-dashboard-title"><span className="qt-exec-title-mark"><TerminalIcon name="analytics" size={18}/></span><div><h1>Market Command Center</h1><p>{symbol} · {timeframeDisplay(activeDisplayTimeframe)} · {previewMode ? `Sample Snapshot · ${marketTime} UTC` : dataset ? dataset.name : "No market Dataset selected"}</p></div><button type="button" className={`qt-exec-snapshot-badge qt-exec-preview-toggle ${previewMode ? "is-sample" : liveReady ? "is-live" : "is-muted"}`} onClick={onTogglePreview} aria-pressed={previewMode} title={previewMode ? "Return to source-backed operational dashboard" : "Open the reference dashboard with clearly labeled sample data"}>{previewMode ? "SAMPLE SNAPSHOT · EXIT" : liveReady ? "LIVE QUOTE · VIEW SAMPLE" : "OPEN REFERENCE PREVIEW"}</button></div>
          <div className="qt-exec-range-switch" role="group" aria-label="Dashboard time range">{([ ["TODAY", "Today"], ["24H", "24H"], ["7D", "7D"] ] as const).map(([key, label]) => <button type="button" key={key} className={range === key ? "is-active" : ""} aria-pressed={range === key} onClick={() => setRange(key)} title={key === "TODAY" ? "Filter summary metrics to the UTC day of the last loaded candle" : key === "24H" ? "Filter summary metrics to the last 24 hours of loaded data" : "Filter summary metrics to the last 7 days of loaded data"}>{label}</button>)}</div>
        </div>

        <div className="qt-exec-kpi-grid">
          <article className="qt-exec-kpi-card is-emerald"><div className="qt-exec-kpi-copy"><span>{previewMode ? "XAUUSD Change" : "Selected Range Change"}</span><strong>{previewMode ? "+0.42%" : pct(rangeChangePct)}</strong><small>{previewMode ? "Illustrative snapshot" : rangeBars.length >= 2 ? `${range === "TODAY" ? "UTC day" : range === "24H" ? "Last 24 hours" : "Last 7 days"} · ${rangeBars.length} bars` : "No bars in selected range"}</small></div><Sparkline sample={previewMode} variant={0} values={rangeBars.slice(-24).map((bar) => Number(bar.close)).filter(Number.isFinite)}/></article>
          <article className="qt-exec-kpi-card is-cyan"><div className="qt-exec-kpi-copy"><span>{previewMode ? "Realized Volatility" : "48-bar Return σ"}</span><strong>{previewMode ? "14.8%" : recentVolatility === null ? "—" : `${recentVolatility.toFixed(3)}%`}</strong><small>{previewMode ? "Illustrative sample" : "Last 48 bars · unannualized log-return σ"}</small></div><Sparkline sample={previewMode} variant={1} tone="cyan" values={rangeBars.slice(-24).map((bar) => Number(bar.close)).filter(Number.isFinite).slice(2)}/></article>
          <article className="qt-exec-kpi-card is-gold"><div className="qt-exec-kpi-copy"><span>{previewMode ? "Active Signals" : "Strategy Events"}</span><strong>{previewMode ? "03" : dataset ? integerFmt.format(signalCount) : "—"}</strong><small>{previewMode ? "Sample signals · not actionable" : "Strategy events in selected range"}</small></div><Sparkline sample={previewMode} variant={2} tone="gold" values={rangeSignalCounts}/></article>
          <article className="qt-exec-kpi-card is-emerald"><div className="qt-exec-kpi-copy"><span>{previewMode ? "Data Quality" : "Dataset QA"}</span><strong>{previewMode ? "98.6%" : dataQualityLabel}</strong><small>{previewMode ? "Illustrative QA score" : dataset ? `${integerFmt.format(dataset.bar_count)} source bars · ${dataset.classification}` : "No Dataset selected"}</small></div>{previewMode ? <Sparkline sample variant={3} tone="emerald" values={[]}/> : <div className={`qt-exec-quality-indicator is-${historicalState}`} title={`Dataset quality status: ${dataQualityLabel}`}><span/><b>{dataset ? dataset.classification : "NO DATA"}</b></div>}</article>
        </div>

        {chartToolbar ? <div className="qt-exec-toolbar-slot">{chartToolbar}</div> : null}

        <section
          className="qt-exec-chart-panel"
          id="qt-exec-market-chart"
          style={
            {
              width: `${execChartWidthPercent}%`,
              marginInline: "auto",
              "--qt-chart-canvas-h": `${execChartHeight}px`,
            } as CSSProperties
          }
        >
          <div className="qt-exec-chart-head">
            <div className="qt-exec-chart-instrument">
              <strong>{symbol} · {timeframeDisplay(activeDisplayTimeframe)} · Spot</strong>
              <span>
                {previewMode && !hoverCandle && activeDisplayTimeframe === "H1" ? (
                  <><b>O: 2,709.48</b> H: 2,711.20 L: 2,706.95 C: 2,710.81 <em className="is-up">+1.33 (+0.05%)</em></>
                ) : displayCandle ? (
                  <><b>O: {price(displayOpen)}</b> H: {price(displayHigh)} L: {price(displayLow)} C: {price(displayClose)} {displayDelta !== null ? <em className={displayDelta >= 0 ? "is-up" : "is-down"}>{displayDelta >= 0 ? "+" : "−"}{price(Math.abs(displayDelta))} ({pct(displayDeltaPct)})</em> : null}</>
                ) : "Waiting for selected market data"}
              </span>
            </div>
            <div className="qt-exec-chart-meta">
              <div className="qt-exec-size-presets" role="group" aria-label="Chart size presets">
                <button
                  type="button"
                  className={execChartHeight <= 350 && execChartWidthPercent === 100 ? "is-active" : ""}
                  onClick={() => applyPresetSize(330, 100)}
                  title="Compact height (330px × 100%)"
                >S</button>
                <button
                  type="button"
                  className={execChartHeight > 350 && execChartHeight <= 460 && execChartWidthPercent === 100 ? "is-active" : ""}
                  onClick={() => applyPresetSize(DEFAULT_CHART_HEIGHT, 100)}
                  title="Balanced executive size (420px × 100%)"
                >M</button>
                <button
                  type="button"
                  className={execChartHeight >= 540 && execChartWidthPercent === 100 ? "is-active" : ""}
                  onClick={() => applyPresetSize(580, 100)}
                  title="Expanded analysis height (580px × 100%)"
                >L</button>
                <button
                  type="button"
                  className={execChartWidthPercent < 95 ? "is-active" : ""}
                  onClick={() => applyPresetSize(450, 78)}
                  title="Focused 78% width × 450px height"
                >78%</button>
                {(execChartHeight !== DEFAULT_CHART_HEIGHT || execChartWidthPercent !== 100) ? (
                  <button
                    type="button"
                    className="is-reset"
                    onClick={() => applyPresetSize(DEFAULT_CHART_HEIGHT, 100)}
                    title="Reset chart size to default (100% × 420px)"
                  >Reset</button>
                ) : null}
                <span className="qt-exec-size-readout" title="Drag chart right/bottom edges or corner grip to resize">{execChartWidthPercent}% · {execChartHeight}px</span>
              </div>
              <span className={`qt-exec-source-chip ${previewMode ? "is-sample" : dataset?.classification === "SYNTHETIC" ? "is-simulated" : ""}`}>{previewMode ? "BROKER SAMPLE" : dataset ? dataset.classification : "NO DATA"}</span>
              <button type="button" onClick={onChartFullscreen} aria-label="Fullscreen chart" title="Fullscreen chart"><TerminalIcon name="maximize" size={15}/></button>
            </div>
          </div>
          <div className="qt-exec-chart-layerbar" role="group" aria-label="TradingView interactive overlays">
            <button
              type="button"
              className={effectiveLayers.marketStructure ? "is-active" : ""}
              aria-pressed={effectiveLayers.marketStructure}
              onClick={() => setLayerFlags((curr) => ({ ...curr, marketStructure: !curr.marketStructure }))}
            >Market Structure</button>
            <button
              type="button"
              className={effectiveLayers.ictZones ? "is-active" : ""}
              aria-pressed={effectiveLayers.ictZones}
              onClick={() => setLayerFlags((curr) => ({ ...curr, ictZones: !curr.ictZones }))}
            >ICT Zones</button>
            <button
              type="button"
              className={effectiveLayers.volumeProfile ? "is-active" : ""}
              aria-pressed={effectiveLayers.volumeProfile}
              onClick={() => setLayerFlags((curr) => ({ ...curr, volumeProfile: !curr.volumeProfile }))}
            >Volume Profile</button>
            <button
              type="button"
              className={effectiveLayers.vwap ? "is-active" : ""}
              aria-pressed={effectiveLayers.vwap}
              onClick={() => onToggleIndicator?.("VWAP", !effectiveLayers.vwap)}
            >VWAP</button>
            <small>{previewMode ? "OHLCV · INTERACTIVE TV" : volumeSource ? `${volumeSource.replace("_", " ")} · PRICE ALLOCATION ESTIMATED` : "VOLUME PROFILE UNAVAILABLE"}</small>
          </div>
          <div className="qt-exec-chart-canvas">
            {previewMode ? (
              <div className="chart-shell reference-chart-shell qt-exec-reference-chart-shell">
                <ReferenceChartPreview
                  previewTimeframe={previewTimeframe}
                  selectedIndicators={selectedIndicators}
                  indicatorConfigs={indicatorConfigs}
                  chartStyle={chartStyle}
                  drawingCommand={drawingCommand}
                  activeLayerFlags={effectiveLayers}
                  priceAlerts={priceAlerts}
                  isReplay={isReplay}
                  replayPosition={replayPosition}
                  height={execChartHeight}
                  widthPercent={execChartWidthPercent}
                  onHeightChange={handleChartHeightChange}
                  onWidthChange={handleChartWidthChange}
                  showSessions={showSessions}
                  comparisonOverlay={comparisonOverlay}
                  screenshotTrigger={screenshotTrigger}
                  onScreenshotCaptured={onScreenshotCaptured}
                  onCrosshairBar={setHoverCandle}
                />
              </div>
            ) : isLoadingBars ? (
              <div className="qt-exec-chart-empty"><span className="qt-exec-loader"/><strong>Loading market history</strong><small>Waiting for the selected Dataset candles.</small></div>
            ) : bars.length ? (
              <div className="chart-shell reference-chart-shell qt-exec-real-chart-shell">
                <MarketChart
                  bars={bars}
                  volumeSource={volumeSource}
                  liveBar={liveReady ? liveBar : null}
                  ariaLabel={`${symbol} ${chartTimeframe} executive dashboard chart`}
                  hasMoreHistory={hasMoreBars}
                  isLoadingOlderHistory={isLoadingOlderBars}
                  onLoadOlderHistory={onLoadOlderHistory}
                  indicators={indicators}
                  indicatorConfigs={indicatorConfigs}
                  signalMarkers={signals}
                  trades={[]}
                  height={execChartHeight}
                  widthPercent={execChartWidthPercent}
                  onHeightChange={handleChartHeightChange}
                  onWidthChange={handleChartWidthChange}
                  drawingCommand={drawingCommand}
                  chartStyle={chartStyle}
                  activeLayerFlags={effectiveLayers}
                  priceAlerts={priceAlerts}
                  showSessions={showSessions}
                  comparisonOverlay={comparisonOverlay}
                  screenshotTrigger={screenshotTrigger}
                  screenshotLabel={`${symbol}-${chartTimeframe}`}
                  onScreenshotCaptured={onScreenshotCaptured}
                  onCrosshairBar={setHoverCandle}
                />
                <div className="reference-chart-tv-mark" aria-hidden="true">TV</div>
              </div>
            ) : (
              <div className="qt-exec-chart-empty"><span><TerminalIcon name="chart" size={23}/></span><strong>No market Dataset selected</strong><small>Choose or import a validated Dataset to display real OHLC history. No synthetic candles are shown in operational mode.</small></div>
            )}
          </div>
          <div
            className="qt-exec-resize-right"
            role="separator"
            aria-label="Resize chart width horizontally"
            aria-orientation="vertical"
            aria-valuemin={MIN_CHART_WIDTH}
            aria-valuemax={MAX_CHART_WIDTH}
            aria-valuenow={execChartWidthPercent}
            tabIndex={0}
            title="Drag horizontally to resize chart width"
            onPointerDown={onRightEdgePointerDown}
            onPointerMove={onRightEdgePointerMove}
            onPointerUp={onRightEdgePointerUp}
            onPointerCancel={onRightEdgePointerUp}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") { e.preventDefault(); handleChartWidthChange(execChartWidthPercent - 4); }
              else if (e.key === "ArrowRight") { e.preventDefault(); handleChartWidthChange(execChartWidthPercent + 4); }
            }}
          />
          <div className="qt-exec-chart-footer"><span><i className="qt-exec-live-dot"/>{previewMode ? "Interactive TradingView sample · not live" : liveReady ? `Live quote · ${ageLabel(quoteAge)}` : dataset ? "Historical Dataset · not a live consolidated market feed" : "No source connected"}</span><span>{previewMode ? "Profile: OHLCV Interactive" : dataset ? `${dataset.timeframe} · ${integerFmt.format(bars.length)} bars · ${dataset.quality_status}` : "Data provenance unavailable"}</span></div>
        </section>

        <div className="qt-exec-analysis-row">
          <section className="qt-exec-panel qt-exec-mtf-panel">
            <PanelHeading icon="analytics" title="Multi-Timeframe Bias" hint="Higher timeframe context → execution timeframe"/>
            <div className="qt-exec-mtf-table">
              <div className="qt-exec-mtf-header"><span>Dimension</span>{timeframeOptions.map((item) => <button key={item.key} type="button" className={timeframeKey(activeDisplayTimeframe) === item.key ? "is-current" : ""} onClick={() => onSelectTimeframe(item.key)}>{item.label}</button>)}</div>
              {previewMode ? <>
                <div className="qt-exec-mtf-row"><b>Bias</b><span className="is-positive">Bullish</span><span className="is-warning">Pullback</span><span>Waiting</span></div>
                <div className="qt-exec-mtf-row"><b>Structure</b><span className="is-positive">Uptrend</span><span>Consolidation</span><span>—</span></div>
                <div className="qt-exec-mtf-row"><b>Confirmation</b><span className="is-check">✓</span><span className="is-check">✓</span><span>—</span></div>
              </> : (["Bias", "Structure", "Confirmation"] as const).map((dimension) => (
                <div className="qt-exec-mtf-row" key={dimension}>
                  <b>{dimension}</b>
                  {timeframeOptions.map((item) => {
                    const selected = timeframeKey(chartTimeframe) === item.key;
                    const available = getTimeframeMatches(datasets, symbol, item.key);
                    if (selected) {
                      if (dimension === "Bias") return <span key={item.key} className={regime.tone === "bullish" ? "is-positive" : regime.tone === "bearish" ? "is-negative" : ""}>{regime.label}</span>;
                      if (dimension === "Structure") return <span key={item.key} title={regime.detail}>{regime.tone === "unavailable" ? "Insufficient data" : "Regime proxy"}</span>;
                      return <span key={item.key} title="No independent order-flow or strategy confirmation matrix is exposed by this dashboard data contract.">Not evaluated</span>;
                    }
                    if (dimension === "Bias" && available) return <span key={item.key}><button type="button" onClick={() => onSelectTimeframe(item.key)}>Load dataset</button></span>;
                    return <span key={item.key}>{available ? "Not loaded" : "No dataset"}</span>;
                  })}
                </div>
              ))}
            </div>
            <div className="qt-exec-panel-foot"><span>Confluence</span><b>{previewMode ? "Partial · 2/3 (sample)" : "Not calculated across unloaded timeframes"}</b></div>
          </section>

          <section className="qt-exec-panel qt-exec-levels-panel">
            <PanelHeading icon="target" title="Key Market Levels" hint={previewMode ? "Illustrative sample levels" : "Derived only from selected Dataset"}/>
            <div className="qt-exec-level-table">
              <div className="qt-exec-table-head"><span>Level</span><span>Price</span><span>Context</span></div>
              {levels.map(([name, value, context, tone]) => <div className="qt-exec-level-row" key={name}><b>{name}</b><strong>{value}</strong><span className={`is-${tone}`}>{context}</span></div>)}
            </div>
            {!previewMode && !profile ? <small className="qt-exec-inline-note">POC / Value Area requires a valid volume field and sufficient bars.</small> : null}
          </section>

          <section className="qt-exec-panel qt-exec-signals-panel">
            <div className="qt-exec-panel-topline"><PanelHeading icon="target" title="Signal Intelligence" hint="Evidence score · not win probability"/><button type="button" onClick={() => onNotice("Signal Center is a separate navigation module; the current Dashboard only displays strategy-engine markers.")}>Open Signal Center <TerminalIcon name="chevron" size={11}/></button></div>
            {previewMode ? <div className="qt-exec-signal-list">
              <article className="qt-exec-signal-card is-bullish"><div className="qt-exec-signal-symbol"><TerminalIcon name="arrow-up" size={17}/></div><div className="qt-exec-signal-main"><div className="qt-exec-signal-title"><strong>Bullish continuation · WATCH</strong><b>Score: 87/100</b></div><p>Strategy: Price Action | TF: 1H / 15M</p><small>Entry Zone: 2,709 – 2,711 · SL: 2,706 · TP: 2,716</small></div></article>
              <article className="qt-exec-signal-card is-developing"><div className="qt-exec-signal-symbol"><TerminalIcon name="alert" size={16}/></div><div className="qt-exec-signal-main"><div className="qt-exec-signal-title"><strong>Liquidity sweep reversal · DEVELOPING</strong><b>Score: 72/100</b></div><p>Strategy: ICT | TF: 1H</p><small>Entry Zone: 2,705 – 2,707 · SL: 2,703 · TP: 2,712</small></div></article>
            </div> : lastSignals.length ? <div className="qt-exec-signal-list">{lastSignals.map((signal, index) => <article className={`qt-exec-signal-card ${signal.direction === 1 ? "is-bullish" : signal.direction === -1 ? "is-bearish" : "is-developing"}`} key={`${signal.execution_time_utc}-${signal.code}-${index}`}><div className="qt-exec-signal-symbol"><TerminalIcon name={signal.direction === 1 ? "arrow-up" : signal.direction === -1 ? "arrow-down" : "activity"} size={17}/></div><div className="qt-exec-signal-main"><div className="qt-exec-signal-title"><strong>{signal.direction === 1 ? "Bullish signal" : signal.direction === -1 ? "Bearish signal" : "Exit marker"} · {signal.code}</strong><b>{price(finite(signal.execution_price))}</b></div><p>{formatUtc(signal.execution_time_utc)}</p><small>{signal.reason}</small></div></article>)}</div> : <EmptyEvidence title="No strategy signals returned" detail={dataset ? "Run the configured strategy calculation to populate this panel. Scores, SL/TP and confidence are not inferred from chart markers." : "Select a Dataset before generating strategy signals."}/>}
          </section>
        </div>

        <div className="qt-exec-bottom-row">
          <section className="qt-exec-panel qt-exec-news-panel">
            <PanelHeading icon="news" title="News & Economic Risk" hint={previewMode ? "Illustrative event schedule" : "Licensed provider data required"}/>
            {previewMode ? <div className="qt-exec-news-content"><div className="qt-exec-news-table"><div className="qt-exec-news-head"><span>Time</span><span>Event</span><span>Impact on Gold</span><span>Source</span></div><div><b>14:30</b><span>US CPI YoY</span><em className="is-high">● High</em><small>BLS</small></div><div><b>16:00</b><span>Fed Speaker (Williams)</span><em className="is-medium">● Medium</em><small>Fed</small></div><div><b>18:00</b><span>US 10Y Treasury Yields</span><em className="is-medium">● Medium</em><small>FRED</small></div></div><div className="qt-exec-sentiment-block"><strong>Sentiment</strong><div className="qt-exec-sentiment-gauge"><div><b>62%</b></div></div><span className="is-positive">Bullish · sample</span></div><div className="qt-exec-reaction-block"><strong>Market Reaction</strong><Sparkline sample variant={2} tone="emerald" values={[]}/><small>Simulated response</small></div></div> : <EmptyEvidence title="News feed is not available in Dashboard" detail={`No headlines, gold-specific sentiment or observed market reaction were returned. Calendar ingestion status: ${calendarSourceState ?? "not reported by API"}. Connect an approved news/calendar source before using event-risk analysis.`}/>}
          </section>

          <section className="qt-exec-panel qt-exec-strategy-panel">
            <div className="qt-exec-panel-topline"><PanelHeading icon="strategy" title="Strategy Monitor" hint="Versioned strategy performance"/><small>{previewMode ? "Illustrative OOS sample" : `${backtests.length} saved runs`}</small></div>
            <div className="qt-exec-strategy-table">
              <div className="qt-exec-strategy-head"><span>Strategy</span><span>Regime Fit</span><span>Status</span><span>{previewMode ? "OOS Expectancy" : "Net P&L"}</span></div>
              {previewMode ? <>
                <div><b>Price Action</b><span>85%</span><em className="is-active">Active</em><strong className="is-positive">+12.4%</strong></div>
                <div><b>ICT</b><span>78%</span><em className="is-active">Active</em><strong className="is-positive">+10.7%</strong></div>
                <div><b>VWAP Mean Reversion</b><span>72%</span><em className="is-monitoring">Monitoring</em><strong className="is-positive">+7.1%</strong></div>
                <div><b>Volume Profile</b><span>75%</span><em className="is-active">Active</em><strong className="is-positive">+9.3%</strong></div>
              </> : recentRuns.length ? recentRuns.map((run) => {
                const netPnl = finite(run.metrics.net_pnl);
                return <div key={run.id}><b title={run.strategy_name}>{run.strategy_name}</b><span>—</span><em className="is-recorded">Recorded</em><strong className={netPnl === null ? "" : netPnl >= 0 ? "is-positive" : "is-negative"}>{netPnl === null ? "—" : price(netPnl)}</strong></div>;
              }) : <div className="qt-exec-strategy-empty">No saved backtest runs. OOS expectancy is unavailable until a validated out-of-sample evaluation is stored.</div>}
            </div>
          </section>
        </div>
      </div>

      <footer className="qt-exec-system-footer">
        <div><StatusDot state={previewMode ? "warning" : feedStatus}/><span>WebSocket: {previewMode ? "Demo" : feedState}</span></div>
        <i className="qt-exec-footer-separator"/>
        <div><StatusDot state={mt5State}/><span>MT5: {previewMode ? "Demo bridge · disconnected" : mt5Status?.snapshot_state ?? "Not connected"}</span></div>
        <i className="qt-exec-footer-separator"/>
        <div><StatusDot state={databaseState}/><span>PostgreSQL: {systemStatus?.database ?? "Not reported"}</span></div>
        <i className="qt-exec-footer-separator"/>
        <div><StatusDot state={apiState}/><span>API: {systemStatus ? "Status available" : "Not reported"}</span></div>
        <i className="qt-exec-footer-separator"/>
        <div><TerminalIcon name="clock" size={12}/><span>Last update: {marketTime} UTC</span></div>
        <i className="qt-exec-footer-separator"/>
        <div><TerminalIcon name="database" size={12}/><span>Data age: {previewMode ? "12s · sample" : ageLabel(dataAge)}</span></div>
        <button type="button" className="qt-exec-refresh" onClick={onRefresh} aria-label="Refresh data" title="Refresh data"><TerminalIcon name="refresh" size={13}/></button>
        <strong className={`qt-exec-live-badge ${previewMode ? "is-sample" : liveReady ? "is-live" : "is-snapshot"}`}>{previewMode ? "SAMPLE DATA · NOT LIVE" : liveReady ? "LIVE QUOTE · READ ONLY" : "DATASET SNAPSHOT · NOT LIVE"}</strong>
      </footer>
    </section>
  );
}
