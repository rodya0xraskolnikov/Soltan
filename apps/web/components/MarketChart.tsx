"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Logical,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { BacktestTrade, EquityPoint, IndicatorSeries, MarketBar, StrategySignalMarker } from "@/lib/types";
import { TerminalIcon } from "@/components/terminal/TerminalIcon";
import { computeInitialVisibleRange, computeVolumeProfile, type VolumeSourceKind } from "@/lib/terminal-analytics";
import {
  computeSessionWindows,
  detectChartStructures,
  transformToHeikinAshi,
  type ComparisonOverlaySeries,
  type IndicatorConfig,
} from "@/lib/chart-tv-helpers";

export type ChartDrawingAction =
  | "select"
  | "horizontal"
  | "trendline"
  | "measure"
  | "clear"
  | "fit"
  | "undo"
  | "redo"
  | "range"
  | "fibonacci"
  | "annotation"
  | "channel"
  | "long-position"
  | "short-position"
  | "screenshot"
  | "zoom-in"
  | "zoom-out";

export type ChartStyleKind = "candles" | "hollow" | "heikin-ashi" | "line" | "area";
export type ChartScaleMode = "normal" | "log" | "percent";

export type ChartLayerFlags = {
  marketStructure: boolean;
  ictZones: boolean;
  volumeProfile: boolean;
  vwap: boolean;
};

export type ChartPriceAlert = {
  id: string;
  price: number;
  direction: "above" | "below";
  active: boolean;
};

type DrawingTool =
  | "none"
  | "horizontal"
  | "trendline"
  | "measure"
  | "range"
  | "fibonacci"
  | "annotation"
  | "channel"
  | "long-position"
  | "short-position";

type DrawingPoint = { time: UTCTimestamp; price: number };

type DrawingShape =
  | { id: string; kind: "horizontal"; price: number; color: string; title: string }
  | { id: string; kind: "trendline"; p1: DrawingPoint; p2: DrawingPoint; color: string }
  | { id: string; kind: "channel"; p1: DrawingPoint; p2: DrawingPoint; offset: number; color: string }
  | { id: string; kind: "range"; p1: DrawingPoint; p2: DrawingPoint; color: string }
  | { id: string; kind: "fibonacci"; p1: DrawingPoint; p2: DrawingPoint; color: string }
  | { id: string; kind: "annotation"; point: DrawingPoint; text: string; color: string }
  | {
      id: string;
      kind: "position_rr";
      side: "long" | "short";
      entry: DrawingPoint;
      endTime: UTCTimestamp;
      stopPrice: number;
      targetPrice: number;
    };

export type ChartEventMarker = {
  time_utc: string;
  position: "aboveBar" | "belowBar";
  color: string;
  shape: "circle" | "square" | "arrowUp" | "arrowDown";
  text: string;
};

type ChartProps = {
  bars: MarketBar[];
  structureBars?: MarketBar[];
  volumeSource: VolumeSourceKind;
  liveBar?: MarketBar | null;
  ariaLabel: string;
  hasMoreHistory: boolean;
  isLoadingOlderHistory: boolean;
  onLoadOlderHistory: () => void;
  indicators: IndicatorSeries[];
  indicatorConfigs?: Record<string, Partial<IndicatorConfig>>;
  signalMarkers: StrategySignalMarker[];
  trades: BacktestTrade[];
  eventMarkers?: ChartEventMarker[];
  height: number;
  widthPercent: number;
  onHeightChange: (height: number) => void;
  onWidthChange: (widthPercent: number) => void;
  drawingCommand?: { action: ChartDrawingAction; sequence: number } | null;
  chartStyle?: ChartStyleKind;
  activeLayerFlags?: ChartLayerFlags | null;
  priceAlerts?: ChartPriceAlert[];
  showSessions?: boolean;
  comparisonOverlay?: ComparisonOverlaySeries | null;
  screenshotTrigger?: number;
  screenshotLabel?: string;
  onScreenshotCaptured?: (ok: boolean) => void;
  onCrosshairBar?: (payload: { bar: MarketBar; previousClose: number | null } | null) => void;
};

type EquityChartProps = { points: EquityPoint[] };

type DragStart = {
  pointerId: number;
  mode: "height" | "both";
  x: number;
  y: number;
  height: number;
  widthPercent: number;
  availableWidth: number;
};

function toUtcTimestamp(iso: string): UTCTimestamp {
  return Math.floor(new Date(iso).getTime() / 1000) as UTCTimestamp;
}

const baseOptions = {
  autoSize: false,
  layout: {
    attributionLogo: false,
    background: { type: ColorType.Solid, color: "#061018" },
    textColor: "#8FA4B2",
    fontFamily: 'Inter, "SF Pro Display", "Segoe UI", sans-serif',
    fontSize: 11,
    panes: {
      separatorColor: "rgba(116, 174, 192, 0.16)",
      separatorHoverColor: "rgba(245, 196, 81, 0.50)",
      enableResize: true,
    },
  },
  grid: {
    vertLines: { color: "rgba(118, 172, 192, 0.05)" },
    horzLines: { color: "rgba(118, 172, 192, 0.065)" },
  },
  rightPriceScale: {
    borderColor: "rgba(118, 172, 192, 0.14)",
    minimumWidth: 84,
    scaleMargins: { top: 0.16, bottom: 0.20 },
  },
  timeScale: {
    borderColor: "rgba(118, 172, 192, 0.14)",
    timeVisible: true,
    secondsVisible: false,
    rightOffset: 6,
    barSpacing: 7.5,
  },
  crosshair: {
    vertLine: { color: "rgba(233, 200, 121, 0.50)", width: 1 as const, style: 2 },
    horzLine: { color: "rgba(233, 200, 121, 0.45)", width: 1 as const, style: 2 },
  },
};

const HISTORY_PREFETCH_THRESHOLD = 50;
const INDICATOR_COLORS: Record<string, string> = {
  EMA_9: "#F5C451",
  EMA_21: "#38BDF8",
  EMA_50: "#F472B6",
  SMA_20: "#C084FC",
  SMA_50: "#818CF8",
  VWAP: "#22D3EE",
  BB_UPPER_20_2: "#64748B",
  BB_MIDDLE_20_2: "#818CF8",
  BB_LOWER_20_2: "#64748B",
  PA_RESISTANCE: "#F5C451",
  PA_SUPPORT: "#10B981",
  RSI_14: "#A78BFA",
  MACD: "#38BDF8",
  MACD_SIGNAL: "#F5C451",
  ATR_14: "#22D3EE",
};

const FIB_LEVELS = [
  { ratio: 0, label: "0", color: "#94A3B8" },
  { ratio: 0.236, label: "0.236", color: "#38BDF8" },
  { ratio: 0.382, label: "0.382", color: "#22D3EE" },
  { ratio: 0.5, label: "0.5", color: "#23D6A2" },
  { ratio: 0.618, label: "0.618", color: "#E9C879" },
  { ratio: 0.786, label: "0.786", color: "#F59E0B" },
  { ratio: 1, label: "1", color: "#A855F7" },
] as const;

function signalMarker(marker: StrategySignalMarker): SeriesMarker<UTCTimestamp> {
  if (marker.direction === 1) {
    return { time: toUtcTimestamp(marker.execution_time_utc), position: "belowBar", color: "#45c2a4", shape: "arrowUp", text: "ورود خرید", size: 1 };
  }
  if (marker.direction === -1) {
    return { time: toUtcTimestamp(marker.execution_time_utc), position: "aboveBar", color: "#f06e79", shape: "arrowDown", text: "ورود فروش", size: 1 };
  }
  return { time: toUtcTimestamp(marker.execution_time_utc), position: "aboveBar", color: "#d5a85b", shape: "circle", text: "سیگنال خروج", size: 1 };
}

function tradeMarkers(trades: BacktestTrade[]): SeriesMarker<UTCTimestamp>[] {
  const markers: SeriesMarker<UTCTimestamp>[] = [];
  for (const trade of trades.slice(-200)) {
    markers.push({
      time: toUtcTimestamp(trade.entry_time_utc),
      position: trade.direction === "LONG" ? "belowBar" : "aboveBar",
      color: trade.direction === "LONG" ? "#45c2a4" : "#f06e79",
      shape: trade.direction === "LONG" ? "arrowUp" : "arrowDown",
      text: trade.direction === "LONG" ? "ورود خرید" : "ورود فروش",
      size: 1,
    });
    markers.push({
      time: toUtcTimestamp(trade.exit_time_utc),
      position: trade.direction === "LONG" ? "aboveBar" : "belowBar",
      color: Number(trade.net_pnl) >= 0 ? "#8ea8b9" : "#dba0a4",
      shape: "circle",
      text: `خروج ${trade.exit_reason}`,
      size: 1,
    });
  }
  return markers;
}

function formatDurationSeconds(seconds: number): string {
  const abs = Math.abs(Math.round(seconds));
  if (abs < 3600) return `${Math.max(1, Math.round(abs / 60))}m`;
  if (abs < 86400) return `${Math.floor(abs / 3600)}h ${Math.floor((abs % 3600) / 60)}m`;
  return `${Math.floor(abs / 86400)}d ${Math.floor((abs % 86400) / 3600)}h`;
}

function buildPositionShape(
  id: string,
  side: "long" | "short",
  entry: DrawingPoint,
  second: DrawingPoint,
): Extract<DrawingShape, { kind: "position_rr" }> {
  const rawDelta = second.price - entry.price;
  const fallbackSpan = Math.max(0.8, entry.price * 0.0012);
  let targetPrice: number;
  let stopPrice: number;

  if (side === "long") {
    if (rawDelta >= 0) {
      const reward = Math.max(fallbackSpan, rawDelta);
      targetPrice = entry.price + reward;
      stopPrice = entry.price - reward * 0.5;
    } else {
      const risk = Math.max(fallbackSpan * 0.5, Math.abs(rawDelta));
      stopPrice = entry.price - risk;
      targetPrice = entry.price + risk * 2;
    }
  } else if (rawDelta <= 0) {
    const reward = Math.max(fallbackSpan, Math.abs(rawDelta));
    targetPrice = entry.price - reward;
    stopPrice = entry.price + reward * 0.5;
  } else {
    const risk = Math.max(fallbackSpan * 0.5, rawDelta);
    stopPrice = entry.price + risk;
    targetPrice = entry.price - risk * 2;
  }

  const endTime = Math.max(Number(entry.time) + 3600, Number(second.time)) as UTCTimestamp;
  return { id, kind: "position_rr", side, entry, endTime, stopPrice, targetPrice };
}

export function MarketChart({
  bars,
  structureBars,
  volumeSource,
  liveBar = null,
  ariaLabel,
  hasMoreHistory,
  isLoadingOlderHistory,
  onLoadOlderHistory,
  indicators,
  indicatorConfigs,
  signalMarkers,
  trades,
  eventMarkers = [],
  height,
  widthPercent,
  onHeightChange,
  onWidthChange,
  drawingCommand = null,
  chartStyle = "candles",
  activeLayerFlags = null,
  priceAlerts = [],
  showSessions = false,
  comparisonOverlay = null,
  screenshotTrigger = 0,
  screenshotLabel = "XAUUSD",
  onScreenshotCaptured,
  onCrosshairBar,
}: ChartProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const svgOverlayRef = useRef<SVGSVGElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const lineSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const comparisonSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const volumeSourceRef = useRef<VolumeSourceKind>(null);
  const previousBarsRef = useRef<MarketBar[]>([]);
  const userInteractedRef = useRef(false);
  const indicatorSeriesRef = useRef(new Map<string, ISeriesApi<"Line">>());
  const alertLinesRef = useRef<Array<ReturnType<ISeriesApi<"Candlestick">["createPriceLine"]>>>([]);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const dragStartRef = useRef<DragStart | null>(null);

  const [drawingTool, setDrawingTool] = useState<DrawingTool>("none");
  const [drawings, setDrawings] = useState<DrawingShape[]>([]);
  const redoStackRef = useRef<DrawingShape[]>([]);
  const [drawingsHidden, setDrawingsHidden] = useState(false);
  const [drawingsLocked, setDrawingsLocked] = useState(false);
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const [scaleMode, setScaleMode] = useState<ChartScaleMode>("normal");
  const [autoScaleEnabled, setAutoScaleEnabled] = useState(true);
  const [measureLabel, setMeasureLabel] = useState("");
  const [measureBox, setMeasureBox] = useState<{ p1: DrawingPoint; p2: DrawingPoint } | null>(null);
  const [hoverPoint, setHoverPoint] = useState<DrawingPoint | null>(null);
  const [draftAnchors, setDraftAnchors] = useState<DrawingPoint[]>([]);
  const [annotationDraft, setAnnotationDraft] = useState<{ point: DrawingPoint; x: number; y: number } | null>(null);
  const [annotationInput, setAnnotationInput] = useState("");
  const [plotMetrics, setPlotMetrics] = useState<{ width: number; height: number; rev: number }>({ width: 0, height: 0, rev: 0 });
  const [chartApi, setChartApi] = useState<{ chart: IChartApi; series: ISeriesApi<"Candlestick"> } | null>(null);

  const drawingToolRef = useRef(drawingTool);
  const drawingsLockedRef = useRef(drawingsLocked);
  const magnetEnabledRef = useRef(magnetEnabled);
  const draftAnchorsRef = useRef<DrawingPoint[]>(draftAnchors);
  const onCrosshairBarRef = useRef(onCrosshairBar);

  const historyStateRef = useRef<{
    hasMoreHistory: boolean;
    isLoadingOlderHistory: boolean;
    onLoadOlderHistory: () => void;
  }>({
    hasMoreHistory: false,
    isLoadingOlderHistory: false,
    onLoadOlderHistory: () => {},
  });

  const displayBars = useMemo(
    () => (chartStyle === "heikin-ashi" ? transformToHeikinAshi(bars) : bars),
    [bars, chartStyle],
  );

  const structureSnapshot = useMemo(
    () => (activeLayerFlags && (activeLayerFlags.marketStructure || activeLayerFlags.ictZones) ? detectChartStructures(structureBars ?? bars) : null),
    [bars, structureBars, activeLayerFlags],
  );

  const vpSnapshot = useMemo(
    () => (activeLayerFlags?.volumeProfile ? computeVolumeProfile(structureBars ?? bars, volumeSource ?? "tick_volume", { binCount: 20, maxSampleBars: 70 }) : null),
    [bars, structureBars, volumeSource, activeLayerFlags?.volumeProfile],
  );

  const sessionBands = useMemo(
    () => (showSessions ? computeSessionWindows(displayBars) : []),
    [showSessions, displayBars],
  );

  useEffect(() => { onCrosshairBarRef.current = onCrosshairBar; }, [onCrosshairBar]);
  useEffect(() => { historyStateRef.current = { hasMoreHistory, isLoadingOlderHistory, onLoadOlderHistory }; }, [hasMoreHistory, isLoadingOlderHistory, onLoadOlderHistory]);
  useEffect(() => { drawingsLockedRef.current = drawingsLocked; }, [drawingsLocked]);
  useEffect(() => { magnetEnabledRef.current = magnetEnabled; }, [magnetEnabled]);

  useEffect(() => {
    drawingToolRef.current = drawingTool;
    draftAnchorsRef.current = [];
    queueMicrotask(() => {
      setDraftAnchors([]);
      setHoverPoint(null);
      if (drawingTool !== "measure") setMeasureBox(null);
      if (drawingTool !== "annotation") setAnnotationDraft(null);
    });
  }, [drawingTool]);

  const bumpOverlayRender = useCallback(() => {
    const mount = canvasMountRef.current;
    setPlotMetrics((prev) => ({
      width: mount?.clientWidth ?? prev.width,
      height: mount?.clientHeight ?? prev.height,
      rev: prev.rev + 1,
    }));
  }, []);

  const captureScreenshot = useCallback(async () => {
    const chart = chartRef.current;
    if (!chart) {
      onScreenshotCaptured?.(false);
      return;
    }
    try {
      const baseCanvas = chart.takeScreenshot(true, false);
      const composite = document.createElement("canvas");
      composite.width = baseCanvas.width;
      composite.height = baseCanvas.height;
      const ctx = composite.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");
      ctx.drawImage(baseCanvas, 0, 0);

      const svgEl = svgOverlayRef.current;
      if (svgEl) {
        try {
          const serializer = new XMLSerializer();
          const svgMarkup = serializer.serializeToString(svgEl);
          const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              ctx.drawImage(img, 0, 0, composite.width, composite.height);
              URL.revokeObjectURL(url);
              resolve();
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              resolve();
            };
            img.src = url;
          });
        } catch {
          // Proceed with base candlestick + indicators canvas if SVG serialization fails.
        }
      }

      const dataUrl = composite.toDataURL("image/png");
      const link = document.createElement("a");
      const safeLabel = screenshotLabel.replace(/[^a-zA-Z0-9_-]+/g, "-");
      link.download = `QuantumTrade-${safeLabel}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onScreenshotCaptured?.(true);
    } catch {
      onScreenshotCaptured?.(false);
    }
  }, [screenshotLabel, onScreenshotCaptured]);

  const lastScreenshotSeqRef = useRef(0);
  useEffect(() => {
    if (screenshotTrigger > 0 && screenshotTrigger !== lastScreenshotSeqRef.current) {
      lastScreenshotSeqRef.current = screenshotTrigger;
      void captureScreenshot();
    }
  }, [screenshotTrigger, captureScreenshot]);

  const handleUndo = useCallback(() => {
    setDrawings((curr) => {
      if (!curr.length) return curr;
      const last = curr[curr.length - 1];
      redoStackRef.current = [...redoStackRef.current, last];
      return curr.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (!stack.length) return;
    const item = stack[stack.length - 1];
    redoStackRef.current = stack.slice(0, -1);
    setDrawings((d) => [...d, item]);
  }, []);

  const handleClearDrawings = useCallback(() => {
    setDrawings([]);
    redoStackRef.current = [];
    draftAnchorsRef.current = [];
    setDraftAnchors([]);
    setMeasureBox(null);
    setMeasureLabel("");
    setDrawingTool("none");
  }, []);

  useEffect(() => {
    if (!drawingCommand) return;
    const { action } = drawingCommand;
    if (action === "select") { queueMicrotask(() => setDrawingTool("none")); return; }
    if (action === "screenshot") { void captureScreenshot(); return; }
    if (["horizontal", "trendline", "measure", "range", "fibonacci", "annotation", "channel", "long-position", "short-position"].includes(action)) {
      queueMicrotask(() => setDrawingTool(action as DrawingTool));
      return;
    }
    if (action === "fit") { chartRef.current?.timeScale().fitContent(); return; }
    if (action === "zoom-in" || action === "zoom-out") {
      const scale = chartRef.current?.timeScale();
      const range = scale?.getVisibleLogicalRange();
      if (scale && range) {
        const center = (range.from + range.to) / 2;
        const currentSpan = Math.max(8, range.to - range.from);
        const nextSpan = Math.max(8, Math.min(600, currentSpan * (action === "zoom-in" ? 0.72 : 1.38)));
        scale.setVisibleLogicalRange({ from: center - nextSpan / 2, to: center + nextSpan / 2 });
      }
      return;
    }
    if (action === "clear") { queueMicrotask(handleClearDrawings); return; }
    if (action === "undo") { queueMicrotask(handleUndo); return; }
    if (action === "redo") { queueMicrotask(handleRedo); }
  }, [drawingCommand, handleClearDrawings, handleUndo, handleRedo, captureScreenshot]);

  useEffect(() => {
    const surface = surfaceRef.current;
    const container = canvasMountRef.current;
    if (!surface || !container) return;
    const indicatorSeries = indicatorSeriesRef.current;

    const chart = createChart(container, {
      ...baseOptions,
      width: Math.max(container.clientWidth, 280),
      height: Math.max(container.clientHeight, 180),
      localization: {
        locale: "en-US",
        priceFormatter: (price: number) => price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      },
    });

    const applyChartTheme = () => {
      const isLight = document.documentElement.dataset.theme === "light";
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: isLight ? "#F8FAFD" : "#061018" },
          textColor: isLight ? "#334155" : "#8EA4B2",
        },
        grid: {
          vertLines: { color: isLight ? "rgba(15, 23, 42, 0.055)" : "rgba(118, 172, 192, 0.05)" },
          horzLines: { color: isLight ? "rgba(15, 23, 42, 0.065)" : "rgba(118, 172, 192, 0.065)" },
        },
        rightPriceScale: { borderColor: isLight ? "rgba(15, 23, 42, 0.12)" : "rgba(118, 172, 192, 0.15)" },
        timeScale: { borderColor: isLight ? "rgba(15, 23, 42, 0.12)" : "rgba(118, 172, 192, 0.15)" },
      });
    };
    applyChartTheme();
    const themeObserver = new MutationObserver(applyChartTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: "#2BD9A2",
      downColor: "#E45A6B",
      borderUpColor: "#2BD9A2",
      borderDownColor: "#E45A6B",
      wickUpColor: "#2BD9A2",
      wickDownColor: "#E45A6B",
      priceLineVisible: true,
      lastValueVisible: true,
      priceLineColor: "#2BD9A2",
    });
    const areaSeries = chart.addSeries(AreaSeries, {
      lineColor: "#2BD9A2",
      topColor: "rgba(43, 217, 162, 0.28)",
      bottomColor: "rgba(43, 217, 162, 0.02)",
      lineWidth: 2,
      visible: false,
      priceLineVisible: false,
      lastValueVisible: false,
    });

    chartRef.current = chart;
    seriesRef.current = candleSeries;
    lineSeriesRef.current = areaSeries;
    markersPluginRef.current = createSeriesMarkers(candleSeries, []);

    const resolvePoint = (param: { point?: { x: number; y: number }; time?: Time }): DrawingPoint | null => {
      if (!param.point) return null;
      const rawPrice = candleSeries.coordinateToPrice(param.point.y);
      if (rawPrice === null || !Number.isFinite(rawPrice)) return null;
      let resolvedTime: UTCTimestamp | null = typeof param.time === "number" ? (param.time as UTCTimestamp) : null;
      if (resolvedTime === null) {
        const logical = chart.timeScale().coordinateToLogical(param.point.x);
        const list = previousBarsRef.current;
        if (logical !== null && list.length > 0) {
          const clampedIdx = Math.max(0, Math.min(list.length - 1, Math.round(logical)));
          resolvedTime = toUtcTimestamp(list[clampedIdx].timestamp_utc);
        }
      }
      if (resolvedTime === null) return null;
      let price = Number(rawPrice);
      if (magnetEnabledRef.current) {
        const candle = previousBarsRef.current.find((bar) => Number(toUtcTimestamp(bar.timestamp_utc)) === Number(resolvedTime));
        if (candle) {
          const levels = [Number(candle.open), Number(candle.high), Number(candle.low), Number(candle.close)].filter(Number.isFinite);
          if (levels.length) {
            price = levels.reduce((nearest, candidate) => (Math.abs(candidate - price) < Math.abs(nearest - price) ? candidate : nearest), levels[0]);
          }
        }
      }
      return { time: resolvedTime, price };
    };

    const handleCrosshairMove = (param: { point?: { x: number; y: number }; time?: Time }) => {
      if (typeof param.time === "number" && onCrosshairBarRef.current) {
        const list = previousBarsRef.current;
        const idx = list.findIndex((bar) => Number(toUtcTimestamp(bar.timestamp_utc)) === Number(param.time));
        if (idx >= 0) {
          const previousClose = idx > 0 ? Number(list[idx - 1].close) : null;
          onCrosshairBarRef.current({ bar: list[idx], previousClose });
        }
      } else if (!param.time && onCrosshairBarRef.current) {
        onCrosshairBarRef.current(null);
      }

      const tool = drawingToolRef.current;
      if (tool !== "none" && draftAnchorsRef.current.length > 0) {
        const pt = resolvePoint(param);
        if (pt) setHoverPoint(pt);
      }
    };
    chart.subscribeCrosshairMove(handleCrosshairMove);

    const handleChartClick = (param: { point?: { x: number; y: number }; time?: Time }) => {
      const tool = drawingToolRef.current;
      if (tool === "none" || drawingsLockedRef.current || !param.point) return;
      const point = resolvePoint(param);
      if (!point) return;

      if (tool === "horizontal") {
        setDrawings((curr) => [...curr, { id: `d-${Date.now()}-${Math.random()}`, kind: "horizontal", price: point.price, color: "#E9C879", title: `Level ${point.price.toFixed(2)}` }]);
        redoStackRef.current = [];
        setMeasureLabel(`Horizontal level · ${point.price.toFixed(2)}`);
        return;
      }

      if (tool === "annotation") {
        setAnnotationDraft({ point, x: param.point.x, y: param.point.y });
        setAnnotationInput("");
        return;
      }

      if (tool === "channel") {
        const anchors = [...draftAnchorsRef.current, point];
        if (anchors.length < 3) {
          draftAnchorsRef.current = anchors;
          setDraftAnchors(anchors);
          setMeasureLabel(`Channel point ${anchors.length} of 3`);
          return;
        }
        const [startPoint, endPoint, offsetPoint] = anchors;
        const span = Number(endPoint.time) - Number(startPoint.time);
        const fraction = span === 0 ? 0 : (Number(offsetPoint.time) - Number(startPoint.time)) / span;
        const expectedAtOffset = startPoint.price + (endPoint.price - startPoint.price) * fraction;
        const offset = offsetPoint.price - expectedAtOffset;
        setDrawings((curr) => [...curr, { id: `d-${Date.now()}-${Math.random()}`, kind: "channel", p1: startPoint, p2: endPoint, offset, color: "#38BDF8" }]);
        redoStackRef.current = [];
        draftAnchorsRef.current = [];
        setDraftAnchors([]);
        setHoverPoint(null);
        setMeasureLabel("Parallel channel added.");
        return;
      }

      const first = draftAnchorsRef.current[0];
      if (!first) {
        draftAnchorsRef.current = [point];
        setDraftAnchors([point]);
        if (tool === "measure") setMeasureBox(null);
        setMeasureLabel(tool === "measure" ? "Select second point to measure" : "Select second anchor");
        return;
      }

      if (tool === "trendline") {
        setDrawings((curr) => [...curr, { id: `d-${Date.now()}-${Math.random()}`, kind: "trendline", p1: first, p2: point, color: "#F5C451" }]);
        redoStackRef.current = [];
        setMeasureLabel("Trendline drawn.");
      } else if (tool === "range") {
        setDrawings((curr) => [...curr, { id: `d-${Date.now()}-${Math.random()}`, kind: "range", p1: first, p2: point, color: "#22D3EE" }]);
        redoStackRef.current = [];
        setMeasureLabel(`Range · ${Math.min(first.price, point.price).toFixed(2)}–${Math.max(first.price, point.price).toFixed(2)}`);
      } else if (tool === "fibonacci") {
        setDrawings((curr) => [...curr, { id: `d-${Date.now()}-${Math.random()}`, kind: "fibonacci", p1: first, p2: point, color: "#E9C879" }]);
        redoStackRef.current = [];
        setMeasureLabel("Fibonacci retracement added.");
      } else if (tool === "long-position" || tool === "short-position") {
        const side = tool === "long-position" ? "long" : "short";
        const shape = buildPositionShape(`d-${Date.now()}-${Math.random()}`, side, first, point);
        setDrawings((curr) => [...curr, shape]);
        redoStackRef.current = [];
        const risk = Math.abs(shape.entry.price - shape.stopPrice);
        const reward = Math.abs(shape.targetPrice - shape.entry.price);
        const rr = risk > 0 ? reward / risk : 0;
        setMeasureLabel(`${side === "long" ? "Long" : "Short"} R:R 1:${rr.toFixed(2)} · Entry ${shape.entry.price.toFixed(2)}`);
      } else if (tool === "measure") {
        setMeasureBox({ p1: first, p2: point });
        const dp = point.price - first.price;
        const pctChange = first.price !== 0 ? (dp / first.price) * 100 : 0;
        const dur = formatDurationSeconds(Number(point.time) - Number(first.time));
        setMeasureLabel(`${dp >= 0 ? "+" : ""}${dp.toFixed(2)} (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(2)}%) · ${dur}`);
      }

      draftAnchorsRef.current = [];
      setDraftAnchors([]);
      setHoverPoint(null);
    };
    chart.subscribeClick(handleChartClick);

    const markUserInteraction = () => { userInteractedRef.current = true; };
    const onRangeChange = () => {
      bumpOverlayRender();
      if (!userInteractedRef.current) return;
      const range = chart.timeScale().getVisibleLogicalRange();
      if (!range) return;
      const historyState = historyStateRef.current;
      if (!historyState.hasMoreHistory || historyState.isLoadingOlderHistory) return;
      const rangeInfo = candleSeries.barsInLogicalRange(range);
      if (rangeInfo && rangeInfo.barsBefore < HISTORY_PREFETCH_THRESHOLD) historyState.onLoadOlderHistory();
    };

    const observer = new ResizeObserver(() => {
      if (!container.isConnected) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 180);
      chart.applyOptions({ width: w, height: h });
      bumpOverlayRender();
    });

    surface.addEventListener("pointerdown", markUserInteraction, { passive: true });
    surface.addEventListener("wheel", markUserInteraction, { passive: true });
    chart.timeScale().subscribeVisibleLogicalRangeChange(onRangeChange);
    observer.observe(container);
    queueMicrotask(() => {
      if (!container.isConnected) return;
      setChartApi({ chart, series: candleSeries });
      bumpOverlayRender();
    });

    return () => {
      queueMicrotask(() => setChartApi(null));
      observer.disconnect();
      themeObserver.disconnect();
      surface.removeEventListener("pointerdown", markUserInteraction);
      surface.removeEventListener("wheel", markUserInteraction);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRangeChange);
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart.unsubscribeClick(handleChartClick);
      for (const line of indicatorSeries.values()) chart.removeSeries(line);
      indicatorSeries.clear();
      if (comparisonSeriesRef.current) chart.removeSeries(comparisonSeriesRef.current);
      comparisonSeriesRef.current = null;
      if (volumeSeriesRef.current) chart.removeSeries(volumeSeriesRef.current);
      volumeSeriesRef.current = null;
      volumeSourceRef.current = null;
      markersPluginRef.current = null;
      previousBarsRef.current = [];
      userInteractedRef.current = false;
      seriesRef.current = null;
      lineSeriesRef.current = null;
      chartRef.current = null;
      chart.remove();
    };
  }, [bumpOverlayRender]);

  // Apply Chart Style & Scale Mode dynamically without recreating chart
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = seriesRef.current;
    const areaSeries = lineSeriesRef.current;
    if (!chart || !candleSeries || !areaSeries) return;

    const showAreaOrLine = chartStyle === "line" || chartStyle === "area";
    candleSeries.applyOptions({
      visible: !showAreaOrLine,
      upColor: chartStyle === "hollow" ? "transparent" : "#2BD9A2",
      downColor: "#E45A6B",
      borderUpColor: "#2BD9A2",
      borderDownColor: "#E45A6B",
      wickUpColor: "#2BD9A2",
      wickDownColor: "#E45A6B",
    });
    areaSeries.applyOptions({
      visible: showAreaOrLine,
      topColor: chartStyle === "area" ? "rgba(43, 217, 162, 0.28)" : "rgba(43, 217, 162, 0)",
      bottomColor: "rgba(43, 217, 162, 0)",
      lineColor: "#2BD9A2",
      lineWidth: 2,
      priceLineVisible: showAreaOrLine,
      lastValueVisible: showAreaOrLine,
    });

    const modeMap: Record<ChartScaleMode, PriceScaleMode> = {
      normal: PriceScaleMode.Normal,
      log: PriceScaleMode.Logarithmic,
      percent: PriceScaleMode.Percentage,
    };
    chart.priceScale("right").applyOptions({
      mode: modeMap[scaleMode],
      autoScale: autoScaleEnabled,
    });
    bumpOverlayRender();
  }, [chartStyle, scaleMode, autoScaleEnabled, bumpOverlayRender]);

  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = seriesRef.current;
    const areaSeries = lineSeriesRef.current;
    if (!chart || !candleSeries || !areaSeries) return;

    const previousBars = previousBarsRef.current;
    const isSameEnd = previousBars.length > 0 && displayBars.length > 0 && displayBars[displayBars.length - 1]?.timestamp_utc === previousBars[previousBars.length - 1]?.timestamp_utc;
    const isOlderHistoryPrepend =
      isSameEnd &&
      displayBars.length > previousBars.length &&
      Date.parse(displayBars[0]?.timestamp_utc ?? "") < Date.parse(previousBars[0]?.timestamp_utc ?? "");
    const previousRange = isOlderHistoryPrepend ? chart.timeScale().getVisibleLogicalRange() : null;
    const addedOlderBars = isOlderHistoryPrepend ? displayBars.length - previousBars.length : 0;

    candleSeries.setData(displayBars.map((bar) => ({
      time: toUtcTimestamp(bar.timestamp_utc),
      open: Number(bar.open),
      high: Number(bar.high),
      low: Number(bar.low),
      close: Number(bar.close),
    })));
    areaSeries.setData(displayBars.map((bar) => ({
      time: toUtcTimestamp(bar.timestamp_utc),
      value: Number(bar.close),
    })));

    if (!previousBars.length && displayBars.length > 0) {
      const initialRange = computeInitialVisibleRange(displayBars.length, 76, 8);
      if (initialRange) chart.timeScale().setVisibleLogicalRange(initialRange);
      else chart.timeScale().fitContent();
    } else if (previousRange && addedOlderBars > 0) {
      chart.timeScale().setVisibleLogicalRange({ from: previousRange.from + addedOlderBars, to: previousRange.to + addedOlderBars });
    } else if (displayBars.length > 0 && previousBars.length > 0 && !isSameEnd && Math.abs(displayBars.length - previousBars.length) > 10) {
      // New timeframe / dataset switched -> fit nicely to recent 76 candles
      const initialRange = computeInitialVisibleRange(displayBars.length, 76, 8);
      if (initialRange) chart.timeScale().setVisibleLogicalRange(initialRange);
      else chart.timeScale().fitContent();
    }
    previousBarsRef.current = displayBars;
    queueMicrotask(bumpOverlayRender);
  }, [displayBars, bumpOverlayRender]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    if (volumeSeriesRef.current) chart.removeSeries(volumeSeriesRef.current);
    volumeSeriesRef.current = null;
    volumeSourceRef.current = null;

    if (!volumeSource) return;

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: "",
      priceFormat: { type: "volume" },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });
    volumeSeries.setData(displayBars.map((bar) => ({
      time: toUtcTimestamp(bar.timestamp_utc),
      value: Number(bar[volumeSource] ?? 0),
      color: Number(bar.close) >= Number(bar.open) ? "rgba(38, 214, 162, .42)" : "rgba(228, 90, 107, .42)",
    })));
    volumeSeriesRef.current = volumeSeries;
    volumeSourceRef.current = volumeSource;
  }, [displayBars, volumeSource]);

  useEffect(() => {
    const volumeSeries = volumeSeriesRef.current;
    const source = volumeSourceRef.current;
    if (!volumeSeries || !source || !liveBar || liveBar[source] === null || liveBar[source] === undefined) return;
    try {
      volumeSeries.update({
        time: toUtcTimestamp(liveBar.timestamp_utc),
        value: Number(liveBar[source]),
        color: Number(liveBar.close) >= Number(liveBar.open) ? "rgba(38, 214, 162, .42)" : "rgba(228, 90, 107, .42)",
      });
    } catch {
      // Ignore out-of-order updates.
    }
  }, [liveBar]);

  useEffect(() => {
    const candleSeries = seriesRef.current;
    const areaSeries = lineSeriesRef.current;
    if (!candleSeries || !areaSeries || !liveBar) return;
    const liveTime = toUtcTimestamp(liveBar.timestamp_utc);
    const lastClosed = previousBarsRef.current[previousBarsRef.current.length - 1];
    if (lastClosed && Number(liveTime) < Number(toUtcTimestamp(lastClosed.timestamp_utc))) return;
    try {
      candleSeries.update({
        time: liveTime,
        open: Number(liveBar.open),
        high: Number(liveBar.high),
        low: Number(liveBar.low),
        close: Number(liveBar.close),
      });
      areaSeries.update({ time: liveTime, value: Number(liveBar.close) });
    } catch {
      // Ignore out-of-order forming candle.
    }
  }, [liveBar]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    for (const line of indicatorSeriesRef.current.values()) chart.removeSeries(line);
    indicatorSeriesRef.current.clear();

    const oscillatorGroups = [...new Set(indicators.flatMap((item) => {
      if (item.name.startsWith("RSI_")) return ["rsi"];
      if (item.name.startsWith("MACD")) return ["macd"];
      if (item.name.startsWith("ATR_")) return ["atr"];
      return [];
    }))];
    const paneIndexes = new Map(oscillatorGroups.map((group, index) => [group, index + 1]));

    for (const indicator of indicators) {
      const group = indicator.name.startsWith("RSI_") ? "rsi"
        : indicator.name.startsWith("MACD") ? "macd"
          : indicator.name.startsWith("ATR_") ? "atr" : null;
      const paneIndex = group ? paneIndexes.get(group) ?? 1 : 0;
      const configKey = indicator.name.startsWith("BB_") ? "BBANDS_20_2" : indicator.name;
      const customCfg = indicatorConfigs?.[configKey] ?? indicatorConfigs?.[indicator.name];
      const line = chart.addSeries(LineSeries, {
        color: customCfg?.color ?? INDICATOR_COLORS[indicator.name] ?? "#a5b9ca",
        lineWidth: ((customCfg?.lineWidth ?? (indicator.name === "VWAP" ? 2 : 1)) as 1 | 2 | 3 | 4),
        lineStyle: indicator.name.startsWith("BB_UPPER") || indicator.name.startsWith("BB_LOWER") ? 2 : 0,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      }, paneIndex);
      line.setData(indicator.values.flatMap((point) => (point.value === null ? [] : [{
        time: toUtcTimestamp(point.timestamp_utc),
        value: Number(point.value),
      }])));
      indicatorSeriesRef.current.set(indicator.name, line);
    }
    for (const group of oscillatorGroups) {
      const paneIndex = paneIndexes.get(group);
      if (paneIndex !== undefined) chart.panes()[paneIndex]?.setHeight(group === "macd" ? 96 : 84);
    }
  }, [indicators, indicatorConfigs]);

  // Secondary Multi-Timeframe / Symbol Comparison LineSeries on left price scale
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    if (comparisonSeriesRef.current) {
      chart.removeSeries(comparisonSeriesRef.current);
      comparisonSeriesRef.current = null;
    }
    if (!comparisonOverlay || comparisonOverlay.values.length === 0) {
      chart.applyOptions({ leftPriceScale: { visible: false } });
      return;
    }
    chart.applyOptions({
      leftPriceScale: {
        visible: true,
        borderColor: "rgba(167, 139, 250, 0.28)",
        scaleMargins: { top: 0.16, bottom: 0.20 },
      },
    });
    const compSeries = chart.addSeries(LineSeries, {
      priceScaleId: "left",
      color: comparisonOverlay.color || "#A78BFA",
      lineWidth: 2,
      lineStyle: 0,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
    }, 0);
    compSeries.setData(
      comparisonOverlay.values.map((pt) => ({
        time: toUtcTimestamp(pt.timestamp_utc),
        value: pt.value,
      })),
    );
    comparisonSeriesRef.current = compSeries;
    bumpOverlayRender();
  }, [comparisonOverlay, bumpOverlayRender]);

  // Render price alerts directly on chart price axis
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    for (const line of alertLinesRef.current) series.removePriceLine(line);
    alertLinesRef.current = [];
    for (const alert of priceAlerts) {
      if (!Number.isFinite(alert.price)) continue;
      const handle = series.createPriceLine({
        price: alert.price,
        color: alert.active ? "#E9C879" : "#64748B",
        lineWidth: 1,
        lineStyle: 1,
        axisLabelVisible: true,
        title: `Alert ${alert.direction === "above" ? "↑" : "↓"}`,
      });
      alertLinesRef.current.push(handle);
    }
  }, [priceAlerts]);

  useEffect(() => {
    const markerPlugin = markersPluginRef.current;
    if (!markerPlugin) return;
    const baseMarkers = trades.length ? tradeMarkers(trades) : signalMarkers.slice(-300).map(signalMarker);
    const structureMarkers: SeriesMarker<UTCTimestamp>[] = eventMarkers.map((marker) => ({
      time: toUtcTimestamp(marker.time_utc),
      position: marker.position,
      color: marker.color,
      shape: marker.shape,
      text: marker.text,
      size: 1,
    }));
    markerPlugin.setMarkers([...baseMarkers, ...structureMarkers].sort((left, right) => Number(left.time) - Number(right.time)));
  }, [signalMarkers, trades, eventMarkers]);

  // Helper to convert (UTCTimestamp, price) -> live chart pixel coordinates
  const timestampToIndex = useMemo(() => {
    const map = new Map<number, number>();
    displayBars.forEach((b, idx) => map.set(Number(toUtcTimestamp(b.timestamp_utc)), idx));
    return map;
  }, [displayBars]);

  const projectX = useCallback((timeUtc: UTCTimestamp): number | null => {
    if (!chartApi) return null;
    const direct = chartApi.chart.timeScale().timeToCoordinate(timeUtc);
    if (direct !== null) return direct;
    const idx = timestampToIndex.get(Number(timeUtc));
    if (idx !== undefined) return chartApi.chart.timeScale().logicalToCoordinate(idx as Logical);
    return null;
  }, [chartApi, timestampToIndex]);

  const projectY = useCallback((price: number): number | null => {
    if (!chartApi) return null;
    return chartApi.series.priceToCoordinate(price);
  }, [chartApi]);

  const submitAnnotation = (event: FormEvent) => {
    event.preventDefault();
    if (!annotationDraft) return;
    const text = annotationInput.trim();
    if (text) {
      setDrawings((curr) => [...curr, { id: `d-${Date.now()}-${Math.random()}`, kind: "annotation", point: annotationDraft.point, text: text.slice(0, 64), color: "#38BDF8" }]);
      redoStackRef.current = [];
      setMeasureLabel(`Note pinned at ${annotationDraft.point.price.toFixed(2)}`);
    }
    setAnnotationDraft(null);
    setAnnotationInput("");
    setDrawingTool("none");
  };

  const onKeyDownChart = (event: KeyboardEvent<HTMLDivElement>) => {
    if (annotationDraft) return;
    if (event.key === "Escape") {
      draftAnchorsRef.current = [];
      setDraftAnchors([]);
      setHoverPoint(null);
      setMeasureBox(null);
      setDrawingTool("none");
      setMeasureLabel("");
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      handleRedo();
    }
  };

  const onResizePointerDown = useCallback((event: PointerEvent<HTMLDivElement>, mode: DragStart["mode"]) => {
    if (event.button !== 0) return;
    const execCenter = event.currentTarget.closest(".qt-exec-center");
    const shell = event.currentTarget.closest(".chart-shell");
    const availableWidth = execCenter?.clientWidth ?? shell?.parentElement?.clientWidth ?? surfaceRef.current?.clientWidth ?? 0;
    dragStartRef.current = {
      pointerId: event.pointerId,
      mode,
      x: event.clientX,
      y: event.clientY,
      height,
      widthPercent,
      availableWidth: Math.max(availableWidth, 1),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }, [height, widthPercent]);

  const onResizePointerMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    onHeightChange(Math.max(320, Math.min(1000, start.height + event.clientY - start.y)));
    if (start.mode === "both") {
      const minPercent = Math.min(100, Math.max(55, (320 / start.availableWidth) * 100));
      const nextWidth = Math.max(minPercent, Math.min(100, start.widthPercent + ((event.clientX - start.x) / start.availableWidth) * 100));
      onWidthChange(nextWidth);
    }
  }, [onHeightChange, onWidthChange]);

  const onResizePointerUp = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current?.pointerId !== event.pointerId) return;
    dragStartRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);

  const onResizeKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown" && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    if (event.key === "Home") onHeightChange(320);
    else if (event.key === "End") onHeightChange(1000);
    else onHeightChange(Math.max(320, Math.min(1000, height + (event.key === "ArrowDown" ? 24 : -24))));
  }, [height, onHeightChange]);

  const onCornerKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") { onHeightChange(320); onWidthChange(100); }
    else if (event.key === "End") { onHeightChange(1000); onWidthChange(55); }
    else if (event.key === "ArrowUp") onHeightChange(Math.max(320, height - 24));
    else if (event.key === "ArrowDown") onHeightChange(Math.min(1000, height + 24));
    else onWidthChange(Math.max(55, Math.min(100, widthPercent + (event.key === "ArrowRight" ? 2.5 : -2.5))));
  }, [height, widthPercent, onHeightChange, onWidthChange]);

  const plotW = Math.max(0, plotMetrics.width - 84);
  const plotH = Math.max(0, plotMetrics.height - 24);
  void plotMetrics.rev;

  const activeMeasure = drawingTool === "measure" && draftAnchors.length === 1 && hoverPoint
    ? { p1: draftAnchors[0], p2: hoverPoint }
    : measureBox;

  const renderShape = (shape: DrawingShape, isPreview = false) => {
    if (shape.kind === "horizontal") {
      const y = projectY(shape.price);
      if (y === null || y < 0 || y > plotMetrics.height) return null;
      return (
        <g key={shape.id} opacity={isPreview ? 0.65 : 0.92}>
          <line x1={0} x2={plotW} y1={y} y2={y} stroke={shape.color} strokeWidth={1.3} strokeDasharray="4 3" />
          <rect x={plotW + 2} y={y - 9} width={76} height={18} rx={4} fill="#1A2834" stroke={shape.color} strokeWidth={0.8} />
          <text x={plotW + 40} y={y + 3.5} textAnchor="middle" fill="#F6E2A3" fontSize="9.5" fontWeight="600">{shape.price.toFixed(2)}</text>
        </g>
      );
    }

    if (shape.kind === "trendline") {
      const x1 = projectX(shape.p1.time);
      const y1 = projectY(shape.p1.price);
      const x2 = projectX(shape.p2.time);
      const y2 = projectY(shape.p2.price);
      if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
      return (
        <g key={shape.id} opacity={isPreview ? 0.72 : 1}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={shape.color} strokeWidth={1.8} strokeDasharray={isPreview ? "4 3" : undefined} />
          <circle cx={x1} cy={y1} r={3.5} fill="#07121B" stroke={shape.color} strokeWidth={1.6} />
          <circle cx={x2} cy={y2} r={3.5} fill="#07121B" stroke={shape.color} strokeWidth={1.6} />
        </g>
      );
    }

    if (shape.kind === "channel") {
      const x1 = projectX(shape.p1.time);
      const y1 = projectY(shape.p1.price);
      const x2 = projectX(shape.p2.time);
      const y2 = projectY(shape.p2.price);
      const y1Off = projectY(shape.p1.price + shape.offset);
      const y2Off = projectY(shape.p2.price + shape.offset);
      if (x1 === null || y1 === null || x2 === null || y2 === null || y1Off === null || y2Off === null) return null;
      const y1Mid = (y1 + y1Off) / 2;
      const y2Mid = (y2 + y2Off) / 2;
      return (
        <g key={shape.id} opacity={isPreview ? 0.65 : 0.95}>
          <polygon points={`${x1},${y1} ${x2},${y2} ${x2},${y2Off} ${x1},${y1Off}`} fill="rgba(56, 189, 248, 0.14)" />
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={shape.color} strokeWidth={1.5} />
          <line x1={x1} y1={y1Off} x2={x2} y2={y2Off} stroke={shape.color} strokeWidth={1.5} />
          <line x1={x1} y1={y1Mid} x2={x2} y2={y2Mid} stroke={shape.color} strokeWidth={1} strokeDasharray="3 3" opacity={0.7} />
          <circle cx={x1} cy={y1} r={3} fill="#07121B" stroke={shape.color} strokeWidth={1.5} />
          <circle cx={x2} cy={y2} r={3} fill="#07121B" stroke={shape.color} strokeWidth={1.5} />
          <circle cx={x1} cy={y1Off} r={3} fill="#07121B" stroke={shape.color} strokeWidth={1.5} />
        </g>
      );
    }

    if (shape.kind === "range") {
      const x1 = projectX(shape.p1.time);
      const y1 = projectY(shape.p1.price);
      const x2 = projectX(shape.p2.time);
      const y2 = projectY(shape.p2.price);
      if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.max(4, Math.abs(x2 - x1));
      const rh = Math.max(4, Math.abs(y2 - y1));
      return (
        <g key={shape.id} opacity={isPreview ? 0.65 : 0.95}>
          <rect x={rx} y={ry} width={rw} height={rh} fill="rgba(34, 211, 238, 0.12)" stroke={shape.color} strokeWidth={1.2} strokeDasharray={isPreview ? "3 3" : undefined} />
          <circle cx={rx} cy={ry} r={3} fill="#07121B" stroke={shape.color} strokeWidth={1.4} />
          <circle cx={rx + rw} cy={ry + rh} r={3} fill="#07121B" stroke={shape.color} strokeWidth={1.4} />
        </g>
      );
    }

    if (shape.kind === "fibonacci") {
      const x1 = projectX(shape.p1.time);
      const x2 = projectX(shape.p2.time);
      if (x1 === null || x2 === null) return null;
      const lx = Math.min(x1, x2);
      const rx = Math.max(x1, x2, lx + 90);
      return (
        <g key={shape.id} opacity={isPreview ? 0.7 : 0.95}>
          {FIB_LEVELS.map((lvl, idx) => {
            const p = shape.p1.price + (shape.p2.price - shape.p1.price) * lvl.ratio;
            const y = projectY(p);
            if (y === null) return null;
            const nextLvl = FIB_LEVELS[idx + 1];
            const nextY = nextLvl ? projectY(shape.p1.price + (shape.p2.price - shape.p1.price) * nextLvl.ratio) : null;
            return (
              <g key={lvl.label}>
                {nextY !== null ? (
                  <rect
                    x={lx}
                    y={Math.min(y, nextY)}
                    width={rx - lx}
                    height={Math.abs(nextY - y)}
                    fill={lvl.color}
                    fillOpacity={0.075}
                  />
                ) : null}
                <line x1={lx} x2={rx} y1={y} y2={y} stroke={lvl.color} strokeWidth={1} strokeDasharray={lvl.ratio === 0.5 || lvl.ratio === 0.618 ? undefined : "3 3"} />
                <text x={lx + 4} y={y - 3} fill={lvl.color} fontSize="9" fontWeight="600">
                  {lvl.label} ({p.toFixed(2)})
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    if (shape.kind === "annotation") {
      const x = projectX(shape.point.time);
      const y = projectY(shape.point.price);
      if (x === null || y === null) return null;
      const boxW = Math.min(190, Math.max(58, shape.text.length * 6.8 + 18));
      return (
        <g key={shape.id}>
          <circle cx={x} cy={y} r={3.5} fill={shape.color} />
          <line x1={x} y1={y} x2={x + 12} y2={y - 16} stroke={shape.color} strokeWidth={1.1} />
          <rect x={x + 12} y={y - 34} width={boxW} height={20} rx={5} fill="rgba(8, 22, 33, 0.92)" stroke={shape.color} strokeWidth={1} />
          <text x={x + 19} y={y - 20.5} fill="#E6F4FA" fontSize="10" fontWeight="600">{shape.text}</text>
        </g>
      );
    }

    if (shape.kind === "position_rr") {
      const x1 = projectX(shape.entry.time);
      const x2Raw = projectX(shape.endTime);
      const yEntry = projectY(shape.entry.price);
      const yStop = projectY(shape.stopPrice);
      const yTarget = projectY(shape.targetPrice);
      if (x1 === null || yEntry === null || yStop === null || yTarget === null) return null;
      const x2 = Math.max(x1 + 92, x2Raw ?? x1 + 128);
      const boxW = x2 - x1;
      const tpTop = Math.min(yEntry, yTarget);
      const tpH = Math.max(4, Math.abs(yTarget - yEntry));
      const slTop = Math.min(yEntry, yStop);
      const slH = Math.max(4, Math.abs(yStop - yEntry));
      const risk = Math.abs(shape.entry.price - shape.stopPrice);
      const reward = Math.abs(shape.targetPrice - shape.entry.price);
      const rr = risk > 0 ? reward / risk : 0;
      const tpPct = shape.entry.price !== 0 ? (reward / shape.entry.price) * 100 : 0;
      const slPct = shape.entry.price !== 0 ? (risk / shape.entry.price) * 100 : 0;

      return (
        <g key={shape.id} opacity={isPreview ? 0.78 : 0.96}>
          <rect x={x1} y={tpTop} width={boxW} height={tpH} fill="rgba(35, 214, 162, 0.20)" stroke="#2BD9A2" strokeWidth={1} strokeDasharray={isPreview ? "3 3" : undefined} />
          <rect x={x1} y={slTop} width={boxW} height={slH} fill="rgba(231, 101, 118, 0.21)" stroke="#E76576" strokeWidth={1} strokeDasharray={isPreview ? "3 3" : undefined} />
          <line x1={x1} x2={x2} y1={yEntry} y2={yEntry} stroke="#E9C879" strokeWidth={1.4} />
          <rect x={x1 + 6} y={yEntry - 10} width={Math.min(boxW - 12, 134)} height={19} rx={5} fill="rgba(7, 20, 30, 0.92)" stroke="#E9C879" strokeWidth={0.85} />
          <text x={x1 + 13} y={yEntry + 3} fill="#F7E2A4" fontSize="9.5" fontWeight="700">
            {shape.side === "long" ? "LONG" : "SHORT"} · R:R 1:{rr.toFixed(2)}
          </text>
          <text x={x1 + 6} y={shape.side === "long" ? tpTop + 12 : tpTop + tpH - 5} fill="#6DF0C2" fontSize="8.8" fontWeight="600">
            TP {shape.targetPrice.toFixed(2)} (+{tpPct.toFixed(2)}%)
          </text>
          <text x={x1 + 6} y={shape.side === "long" ? slTop + slH - 5 : slTop + 12} fill="#FCA5A5" fontSize="8.8" fontWeight="600">
            SL {shape.stopPrice.toFixed(2)} (-{slPct.toFixed(2)}%)
          </text>
        </g>
      );
    }
    return null;
  };

  return (
    <>
      <div className="chart-drawing-toolbar" role="toolbar" aria-label="TradingView drawing tools">
        <button type="button" title="Crosshair / select (Esc)" aria-label="Crosshair / select" className={drawingTool === "none" ? "is-active" : ""} onClick={() => setDrawingTool("none")}><TerminalIcon name="crosshair" size={17} /></button>
        <button type="button" title="Trend line (2 points)" aria-label="Trend line" className={drawingTool === "trendline" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "trendline" ? "none" : "trendline"))}><TerminalIcon name="trendline" size={17} /></button>
        <button type="button" title="Horizontal price line" aria-label="Horizontal line" className={drawingTool === "horizontal" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "horizontal" ? "none" : "horizontal"))}><TerminalIcon name="hline" size={17} /></button>
        <button type="button" title="Parallel channel (3 points)" aria-label="Parallel channel" className={drawingTool === "channel" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "channel" ? "none" : "channel"))}><TerminalIcon name="channels" size={17} /></button>
        <button type="button" title="Price range / rectangle" aria-label="Price range" className={drawingTool === "range" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "range" ? "none" : "range"))}><TerminalIcon name="rectangle" size={17} /></button>
        <button type="button" title="Fibonacci retracement (2 points)" aria-label="Fibonacci retracement" className={drawingTool === "fibonacci" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "fibonacci" ? "none" : "fibonacci"))}><TerminalIcon name="fib" size={17} /></button>
        <button type="button" title="Long Position Risk:Reward tool" aria-label="Long Position Risk Reward" className={drawingTool === "long-position" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "long-position" ? "none" : "long-position"))}><TerminalIcon name="long-pos" size={17} /></button>
        <button type="button" title="Short Position Risk:Reward tool" aria-label="Short Position Risk Reward" className={drawingTool === "short-position" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "short-position" ? "none" : "short-position"))}><TerminalIcon name="short-pos" size={17} /></button>
        <button type="button" title="Text callout note" aria-label="Text annotation" className={drawingTool === "annotation" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "annotation" ? "none" : "annotation"))}><TerminalIcon name="text" size={16} /></button>
        <button type="button" title="Measure price & bars" aria-label="Measure" className={drawingTool === "measure" ? "is-active" : ""} onClick={() => setDrawingTool((c) => (c === "measure" ? "none" : "measure"))}><TerminalIcon name="ruler" size={17} /></button>
        <span className="chart-drawing-separator" aria-hidden="true" />
        <button
          type="button"
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => {
            const scale = chartRef.current?.timeScale();
            const range = scale?.getVisibleLogicalRange();
            if (scale && range) {
              const center = (range.from + range.to) / 2;
              const span = Math.max(8, (range.to - range.from) * 0.72);
              scale.setVisibleLogicalRange({ from: center - span / 2, to: center + span / 2 });
            }
          }}
        ><TerminalIcon name="zoom-in" size={16} /></button>
        <button
          type="button"
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => {
            const scale = chartRef.current?.timeScale();
            const range = scale?.getVisibleLogicalRange();
            if (scale && range) {
              const center = (range.from + range.to) / 2;
              const span = Math.min(600, (range.to - range.from) * 1.38);
              scale.setVisibleLogicalRange({ from: center - span / 2, to: center + span / 2 });
            }
          }}
        ><TerminalIcon name="zoom-out" size={16} /></button>
        <button type="button" title="Fit chart history" aria-label="Fit chart" onClick={() => {
          const initialRange = computeInitialVisibleRange(displayBars.length, 76, 8);
          if (initialRange) chartRef.current?.timeScale().setVisibleLogicalRange(initialRange);
          else chartRef.current?.timeScale().fitContent();
          setAutoScaleEnabled(true);
        }}><TerminalIcon name="maximize" size={15} /></button>
        <span className="chart-drawing-separator" aria-hidden="true" />
        <button type="button" title="Magnet OHLC snap" aria-label="Magnet snap" aria-pressed={magnetEnabled} className={magnetEnabled ? "is-active" : ""} onClick={() => setMagnetEnabled((v) => !v)}><TerminalIcon name="magnet" size={16} /></button>
        <button type="button" title={drawingsLocked ? "Unlock drawings" : "Lock drawings"} aria-label="Lock drawings" aria-pressed={drawingsLocked} className={drawingsLocked ? "is-active" : ""} onClick={() => setDrawingsLocked((v) => !v)}><TerminalIcon name="lock" size={15} /></button>
        <button type="button" title={drawingsHidden ? "Show drawings" : "Hide drawings"} aria-label="Hide drawings" aria-pressed={drawingsHidden} className={drawingsHidden ? "is-active" : ""} onClick={() => setDrawingsHidden((v) => !v)}><TerminalIcon name="eye" size={15} /></button>
        <button type="button" title="Export PNG snapshot" aria-label="Save chart image" onClick={() => void captureScreenshot()}><TerminalIcon name="camera" size={15} /></button>
        <button type="button" title="Clear all drawings" aria-label="Clear drawings" onClick={handleClearDrawings}><TerminalIcon name="trash" size={15} /></button>
        <span className="chart-volume-source">{volumeSource === "real_volume" ? "Real Volume" : volumeSource === "tick_volume" ? "Tick Volume" : "Volume unavailable"}</span>
      </div>

      <div
        ref={surfaceRef}
        className={`chart-surface${drawingTool !== "none" ? " is-drawing-cursor" : ""}`}
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onKeyDown={onKeyDownChart}
      >
        <div ref={canvasMountRef} className="tv-canvas-mount" />

        {comparisonOverlay ? (
          <div className="tv-comparison-pill" aria-label="Comparison overlay active">
            <span style={{ background: comparisonOverlay.color || "#A78BFA" }} />
            <strong>Compare: {comparisonOverlay.label}</strong>
          </div>
        ) : null}

        {plotMetrics.width > 0 && plotMetrics.height > 0 ? (
          <svg ref={svgOverlayRef} className="tv-interactive-overlay" viewBox={`0 0 ${plotMetrics.width} ${plotMetrics.height}`} aria-hidden="true">
            <defs>
              <clipPath id="tv-plot-clip">
                <rect x={0} y={0} width={Math.max(1, plotW)} height={Math.max(1, plotH)} />
              </clipPath>
            </defs>

            {/* Live Coordinate-Synced Sessions, SMC, Volume Profile & Drawing Layers */}
            <g clipPath="url(#tv-plot-clip)">
              {showSessions && sessionBands.map((band) => {
                const x1 = projectX(toUtcTimestamp(band.startTimeUtc));
                const x2 = projectX(toUtcTimestamp(band.endTimeUtc));
                if (x1 === null || x2 === null) return null;
                const left = Math.min(x1, x2);
                const width = Math.max(8, Math.abs(x2 - x1));
                const palette =
                  band.session === "Asia" ? { fill: "rgba(56, 189, 248, 0.055)", text: "#7DD3FC" } :
                  band.session === "London" ? { fill: "rgba(35, 214, 162, 0.065)", text: "#5EEAD4" } :
                  band.session === "Overlap" ? { fill: "rgba(233, 200, 121, 0.09)", text: "#F6DC97" } :
                  { fill: "rgba(167, 139, 250, 0.06)", text: "#C4B5FD" };
                return (
                  <g key={band.id}>
                    <rect x={left} y={0} width={width} height={plotH} fill={palette.fill} />
                    <line x1={left} x2={left} y1={0} y2={plotH} stroke={palette.text} strokeOpacity={0.18} strokeDasharray="3 3" />
                    {width >= 26 ? (
                      <text x={left + 5} y={13} fill={palette.text} fillOpacity={0.78} fontSize="8.5" fontWeight="600">
                        {band.session}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              {activeLayerFlags?.ictZones && structureSnapshot?.zones.map((zone, idx) => {
                const x1 = projectX(toUtcTimestamp(zone.startTimeUtc));
                const x2 = projectX(toUtcTimestamp(zone.endTimeUtc));
                const y1 = projectY(zone.upper);
                const y2 = projectY(zone.lower);
                if (x1 === null || x2 === null || y1 === null || y2 === null) return null;
                const fill = zone.kind === "fvg"
                  ? (zone.direction === "bullish" ? "rgba(49, 188, 169, 0.16)" : "rgba(157, 138, 185, 0.22)")
                  : (zone.direction === "bullish" ? "rgba(21, 158, 129, 0.17)" : "rgba(217, 95, 104, 0.18)");
                const stroke = zone.kind === "fvg"
                  ? (zone.direction === "bullish" ? "rgba(49, 188, 169, 0.55)" : "rgba(157, 138, 185, 0.55)")
                  : (zone.direction === "bullish" ? "rgba(33, 184, 141, 0.55)" : "rgba(217, 95, 104, 0.55)");
                return (
                  <g key={`z-${idx}`}>
                    <rect
                      x={Math.min(x1, x2)}
                      y={Math.min(y1, y2)}
                      width={Math.max(14, Math.abs(x2 - x1))}
                      height={Math.max(4, Math.abs(y2 - y1))}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={0.7}
                    />
                  </g>
                );
              })}

              {activeLayerFlags?.marketStructure && structureSnapshot?.structures.map((st, idx) => {
                const x1 = projectX(toUtcTimestamp(st.startTimeUtc));
                const x2 = projectX(toUtcTimestamp(st.endTimeUtc));
                const y = projectY(st.price);
                if (x1 === null || x2 === null || y === null) return null;
                const color = st.label === "PDH" ? "#E0D3AE" : st.direction === "bullish" ? "#4DC9A9" : "#E77D84";
                return (
                  <g key={`st-${idx}`}>
                    <line x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeWidth={1} strokeDasharray="3 3" opacity={0.82} />
                    <text x={(x1 + x2) / 2} y={y - 4} fill={color} fontSize="9.5" fontWeight="650" textAnchor="middle">{st.label}</text>
                  </g>
                );
              })}

              {activeLayerFlags?.ictZones && structureSnapshot?.liquidity.map((liq, idx) => {
                const x1 = projectX(toUtcTimestamp(liq.startTimeUtc));
                const x2 = projectX(toUtcTimestamp(liq.endTimeUtc));
                const y = projectY(liq.price);
                if (x1 === null || x2 === null || y === null) return null;
                const color = liq.kind === "BSL" ? "#93C5FD" : "#F08C98";
                return (
                  <g key={`liq-${idx}`}>
                    <line x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeWidth={1} opacity={0.85} />
                    <text x={(x1 + x2) / 2} y={liq.kind === "SSL" ? y + 11 : y - 4} fill={color} fontSize="9" fontWeight="600" textAnchor="middle">{liq.kind}</text>
                  </g>
                );
              })}

              {/* Volume Profile aligned flush to the left of the price scale */}
              {vpSnapshot ? (
                <g>
                  <line x1={plotW - 1} x2={plotW - 1} y1={6} y2={plotH - 4} stroke="rgba(116, 174, 192, 0.22)" />
                  {vpSnapshot.bins.map((bin, idx) => {
                    const yTop = projectY(bin.upper);
                    const yBot = projectY(bin.lower);
                    if (yTop === null || yBot === null) return null;
                    const barW = Math.min(82, (bin.widthPercent / 100) * 78);
                    const barH = Math.max(2, Math.abs(yBot - yTop) - 1.2);
                    return (
                      <rect
                        key={`vp-${idx}`}
                        x={plotW - barW}
                        y={Math.min(yTop, yBot)}
                        width={barW}
                        height={barH}
                        rx={0.5}
                        fill={bin.isPoc || bin.inValueArea ? "#EBCB6D" : "#25C4D9"}
                        fillOpacity={bin.isPoc ? 0.92 : bin.inValueArea ? 0.68 : 0.62}
                      />
                    );
                  })}
                  {([
                    { label: `VAH ${vpSnapshot.vah.toFixed(2)}`, price: vpSnapshot.vah, bg: "#123D39", border: "#31C6B4", text: "#D6FFF7" },
                    { label: `POC ${vpSnapshot.poc.toFixed(2)}`, price: vpSnapshot.poc, bg: "#3C3219", border: "#E9C86F", text: "#FFF0B0" },
                    { label: `VAL ${vpSnapshot.val.toFixed(2)}`, price: vpSnapshot.val, bg: "#102C3B", border: "#45B7D3", text: "#D6F6FF" },
                  ] as const).map((tag) => {
                    const ty = projectY(tag.price);
                    if (ty === null || ty < 12 || ty > plotH - 12) return null;
                    return (
                      <g key={tag.label}>
                        <rect x={plotW - 88} y={ty - 8.5} width={84} height={17} rx={4} fill={tag.bg} stroke={tag.border} strokeWidth={0.9} />
                        <text x={plotW - 46} y={ty + 3} textAnchor="middle" fill={tag.text} fontSize="8.5" fontWeight="700">{tag.label}</text>
                      </g>
                    );
                  })}
                </g>
              ) : null}

              {/* Committed User Drawings */}
              {!drawingsHidden ? drawings.map((shape) => renderShape(shape, false)) : null}

              {/* Real-Time Rubber-Band Hover Preview */}
              {!drawingsHidden && hoverPoint && draftAnchors.length === 1 ? (() => {
                const first = draftAnchors[0];
                if (drawingTool === "trendline") return renderShape({ id: "prev", kind: "trendline", p1: first, p2: hoverPoint, color: "#F5C451" }, true);
                if (drawingTool === "range") return renderShape({ id: "prev", kind: "range", p1: first, p2: hoverPoint, color: "#22D3EE" }, true);
                if (drawingTool === "fibonacci") return renderShape({ id: "prev", kind: "fibonacci", p1: first, p2: hoverPoint, color: "#E9C879" }, true);
                if (drawingTool === "channel") return renderShape({ id: "prev", kind: "trendline", p1: first, p2: hoverPoint, color: "#38BDF8" }, true);
                if (drawingTool === "long-position") return renderShape(buildPositionShape("prev-long", "long", first, hoverPoint), true);
                if (drawingTool === "short-position") return renderShape(buildPositionShape("prev-short", "short", first, hoverPoint), true);
                return null;
              })() : null}

              {!drawingsHidden && hoverPoint && draftAnchors.length === 2 && drawingTool === "channel" ? (() => {
                const [startPoint, endPoint] = draftAnchors;
                const span = Number(endPoint.time) - Number(startPoint.time);
                const fraction = span === 0 ? 0 : (Number(hoverPoint.time) - Number(startPoint.time)) / span;
                const offset = hoverPoint.price - (startPoint.price + (endPoint.price - startPoint.price) * fraction);
                return renderShape({ id: "prev-ch", kind: "channel", p1: startPoint, p2: endPoint, offset, color: "#38BDF8" }, true);
              })() : null}

              {/* Live Interactive Measure Ruler Box */}
              {activeMeasure ? (() => {
                const x1 = projectX(activeMeasure.p1.time);
                const y1 = projectY(activeMeasure.p1.price);
                const x2 = projectX(activeMeasure.p2.time);
                const y2 = projectY(activeMeasure.p2.price);
                if (x1 === null || y1 === null || x2 === null || y2 === null) return null;
                const up = activeMeasure.p2.price >= activeMeasure.p1.price;
                const stroke = up ? "#38BDF8" : "#F43F5E";
                const fill = up ? "rgba(56, 189, 248, 0.16)" : "rgba(244, 63, 94, 0.16)";
                const rx = Math.min(x1, x2);
                const ry = Math.min(y1, y2);
                const rw = Math.max(4, Math.abs(x2 - x1));
                const rh = Math.max(4, Math.abs(y2 - y1));
                const dp = activeMeasure.p2.price - activeMeasure.p1.price;
                const pctChange = activeMeasure.p1.price !== 0 ? (dp / activeMeasure.p1.price) * 100 : 0;
                const barsDelta = Math.abs((timestampToIndex.get(Number(activeMeasure.p2.time)) ?? 0) - (timestampToIndex.get(Number(activeMeasure.p1.time)) ?? 0));
                const dur = formatDurationSeconds(Number(activeMeasure.p2.time) - Number(activeMeasure.p1.time));
                const label = `${dp >= 0 ? "+" : ""}${dp.toFixed(2)} (${pctChange >= 0 ? "+" : ""}${pctChange.toFixed(2)}%) · ${barsDelta} bars · ${dur}`;
                const tipW = Math.min(230, label.length * 6.1 + 18);
                const tipX = Math.max(6, Math.min(plotW - tipW - 6, rx + rw / 2 - tipW / 2));
                const tipY = up ? Math.max(8, ry - 26) : Math.min(plotH - 26, ry + rh + 6);
                return (
                  <g>
                    <rect x={rx} y={ry} width={rw} height={rh} fill={fill} stroke={stroke} strokeWidth={1} />
                    <line x1={x1} y1={(y1 + y2) / 2} x2={x2} y2={(y1 + y2) / 2} stroke={stroke} strokeWidth={1} strokeDasharray="3 2" />
                    <line x1={(x1 + x2) / 2} y1={y1} x2={(x1 + x2) / 2} y2={y2} stroke={stroke} strokeWidth={1} strokeDasharray="3 2" />
                    <rect x={tipX} y={tipY} width={tipW} height={20} rx={5} fill="#0B2230" stroke={stroke} strokeWidth={0.9} />
                    <text x={tipX + tipW / 2} y={tipY + 13} textAnchor="middle" fill="#EFF7FA" fontSize="9.5" fontWeight="600">{label}</text>
                  </g>
                );
              })() : null}
            </g>
          </svg>
        ) : null}

        {/* Inline Dark-Glass Note Popover (replaces window.prompt) */}
        {annotationDraft ? (
          <form
            className="tv-annotation-popover"
            style={{ left: Math.max(12, Math.min((plotW || 360) - 210, annotationDraft.x)), top: Math.max(12, Math.min((plotH || 240) - 70, annotationDraft.y - 44)) }}
            onSubmit={submitAnnotation}
          >
            <input
              type="text"
              autoFocus
              value={annotationInput}
              onChange={(e) => setAnnotationInput(e.target.value)}
              placeholder={`Note @ ${annotationDraft.point.price.toFixed(2)}...`}
            />
            <button type="submit">Pin</button>
            <button type="button" onClick={() => { setAnnotationDraft(null); setDrawingTool("none"); }}>×</button>
          </form>
        ) : null}

        {/* Status HUD + Bottom-Right TradingView Scale Bar */}
        <div className="tv-chart-hud-bottom">
          {measureLabel || drawings.length > 0 ? (
            <div className="tv-draw-status-pill" role="status">
              {measureLabel ? <span>{measureLabel}</span> : null}
              {drawings.length > 0 ? <b>{drawings.length} {drawings.length === 1 ? "drawing" : "drawings"}</b> : null}
            </div>
          ) : null}
          <div className="tv-scale-controls" role="group" aria-label="Price scale mode">
            <button type="button" className={scaleMode === "percent" ? "is-active" : ""} aria-pressed={scaleMode === "percent"} title="Percentage scale" onClick={() => setScaleMode((m) => (m === "percent" ? "normal" : "percent"))}>%</button>
            <button type="button" className={scaleMode === "log" ? "is-active" : ""} aria-pressed={scaleMode === "log"} title="Logarithmic scale" onClick={() => setScaleMode((m) => (m === "log" ? "normal" : "log"))}>log</button>
            <button type="button" className={autoScaleEnabled ? "is-active" : ""} aria-pressed={autoScaleEnabled} title="Auto price scale" onClick={() => setAutoScaleEnabled((v) => !v)}>auto</button>
          </div>
        </div>
      </div>

      <div
        className="chart-resize-handle"
        role="separator"
        aria-label="تغییر ارتفاع نمودار"
        aria-orientation="horizontal"
        aria-valuemin={320}
        aria-valuemax={1000}
        aria-valuenow={height}
        tabIndex={0}
        onPointerDown={(event) => onResizePointerDown(event, "height")}
        onPointerMove={onResizePointerMove}
        onPointerUp={onResizePointerUp}
        onPointerCancel={onResizePointerUp}
        onKeyDown={onResizeKeyDown}
        title="برای تغییر ارتفاع نمودار بکشید؛ کلیدهای بالا و پایین نیز قابل استفاده‌اند."
      >
        <span />
      </div>
      <div
        className="chart-resize-corner"
        role="separator"
        aria-label="تغییر هم‌زمان عرض و ارتفاع نمودار"
        aria-orientation="horizontal"
        aria-valuemin={55}
        aria-valuemax={100}
        aria-valuenow={Math.round(widthPercent)}
        tabIndex={0}
        onPointerDown={(event) => onResizePointerDown(event, "both")}
        onPointerMove={onResizePointerMove}
        onPointerUp={onResizePointerUp}
        onPointerCancel={onResizePointerUp}
        onKeyDown={onCornerKeyDown}
        title="با کشیدن گوشه اندازه افقی و عمودی را تغییر دهید؛ کلیدهای جهت‌دار نیز قابل استفاده‌اند."
      />
    </>
  );
}

export function EquityCurveChart({ points }: EquityChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      ...baseOptions,
      width: Math.max(container.clientWidth, 320),
      height: Math.max(container.clientHeight, 210),
      localization: {
        locale: "en-US",
        priceFormatter: (price: number) => price.toLocaleString("en-US", { maximumFractionDigits: 2 }),
      },
    });
    const series = chart.addSeries(LineSeries, {
      color: "#5dcdb2",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
    });
    series.setData(points.map((point) => ({ time: toUtcTimestamp(point.timestamp_utc), value: Number(point.equity) })));
    chart.timeScale().fitContent();

    const observer = new ResizeObserver(() => {
      if (!container.isConnected) return;
      chart.applyOptions({ width: Math.max(container.clientWidth, 320), height: Math.max(container.clientHeight, 210) });
    });
    observer.observe(container);
    return () => { observer.disconnect(); chart.remove(); };
  }, [points]);

  return <div ref={containerRef} className="equity-chart-surface" role="img" aria-label="نمودار Equity بر اساس نتیجه بک‌تست" />;
}
