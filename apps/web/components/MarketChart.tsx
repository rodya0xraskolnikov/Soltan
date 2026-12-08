"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  CandlestickSeries,
  HistogramSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { EquityPoint, IndicatorSeries, MarketBar, StrategySignalMarker, BacktestTrade } from "@/lib/types";
import { TerminalIcon } from "@/components/terminal/TerminalIcon";
import { computeInitialVisibleRange } from "@/lib/terminal-analytics";

export type ChartDrawingAction = "select" | "horizontal" | "trendline" | "measure" | "clear" | "fit" | "undo" | "redo" | "range" | "fibonacci" | "annotation" | "channel" | "zoom-in" | "zoom-out";
type DrawingTool = "none" | "horizontal" | "trendline" | "measure" | "range" | "fibonacci" | "annotation" | "channel";
type DrawingPoint = { time: UTCTimestamp; price: number };
type PriceLineHandle = ReturnType<ISeriesApi<"Candlestick">["createPriceLine"]>;
type DrawingDefinition =
  | { kind: "price"; price: number; title: string; color: string }
  | { kind: "trend"; points: DrawingPoint[]; title: string; color: string };
type DrawingEntry =
  | { kind: "price"; price: number; title: string; color: string; handle: PriceLineHandle }
  | { kind: "trend"; points: DrawingPoint[]; title: string; color: string; handle: ISeriesApi<"Line"> };

export type ChartEventMarker = {
  time_utc: string;
  position: "aboveBar" | "belowBar";
  color: string;
  shape: "circle" | "square" | "arrowUp" | "arrowDown";
  text: string;
};

type ChartProps = {
  bars: MarketBar[];
  volumeSource: "real_volume" | "tick_volume" | null;
  liveBar?: MarketBar | null;
  ariaLabel: string;
  hasMoreHistory: boolean;
  isLoadingOlderHistory: boolean;
  onLoadOlderHistory: () => void;
  indicators: IndicatorSeries[];
  signalMarkers: StrategySignalMarker[];
  trades: BacktestTrade[];
  eventMarkers?: ChartEventMarker[];
  height: number;
  widthPercent: number;
  onHeightChange: (height: number) => void;
  onWidthChange: (widthPercent: number) => void;
  drawingCommand?: { action: ChartDrawingAction; sequence: number } | null;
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
    attributionLogo: true,
    background: { type: ColorType.Solid, color: "#070E14" },
    textColor: "#94A3B8",
    fontFamily: 'Inter, "SF Pro Display", "Segoe UI", sans-serif',
    fontSize: 12,
    panes: {
      separatorColor: "rgba(148, 163, 184, 0.14)",
      separatorHoverColor: "rgba(245, 196, 81, 0.50)",
      enableResize: true,
    },
  },
  grid: {
    vertLines: { color: "rgba(148, 163, 184, 0.05)" },
    horzLines: { color: "rgba(148, 163, 184, 0.065)" },
  },
  rightPriceScale: {
    borderColor: "rgba(255, 255, 255, 0.08)",
    minimumWidth: 88,
    scaleMargins: { top: 0.12, bottom: 0.16 },
  },
  timeScale: {
    borderColor: "rgba(255, 255, 255, 0.08)",
    timeVisible: true,
    secondsVisible: false,
    rightOffset: 3,
    barSpacing: 7,
  },
  crosshair: {
    vertLine: { color: "rgba(245, 196, 81, 0.55)", width: 1 as const, style: 2 },
    horzLine: { color: "rgba(245, 196, 81, 0.48)", width: 1 as const, style: 2 },
  },
};

const HISTORY_PREFETCH_THRESHOLD = 50;
const INDICATOR_COLORS: Record<string, string> = {
  EMA_9: "#F5C451",
  EMA_21: "#38BDF8",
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

export function MarketChart({
  bars,
  volumeSource,
  liveBar = null,
  ariaLabel,
  hasMoreHistory,
  isLoadingOlderHistory,
  onLoadOlderHistory,
  indicators,
  signalMarkers,
  trades,
  eventMarkers = [],
  height,
  widthPercent,
  onHeightChange,
  onWidthChange,
  drawingCommand = null,
}: ChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const volumeSourceRef = useRef<"real_volume" | "tick_volume" | null>(null);
  const previousBarsRef = useRef<MarketBar[]>([]);
  const userInteractedRef = useRef(false);
  const indicatorSeriesRef = useRef(new Map<string, ISeriesApi<"Line">>());
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const dragStartRef = useRef<DragStart | null>(null);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>("none");
  const [drawingCount, setDrawingCount] = useState(0);
  const [measureLabel, setMeasureLabel] = useState("");
  const [magnetEnabled, setMagnetEnabled] = useState(false);
  const drawingToolRef = useRef(drawingTool);
  const magnetEnabledRef = useRef(false);
  const firstDrawingPointRef = useRef<{ time: UTCTimestamp; price: number } | null>(null);
  const channelPointsRef = useRef<DrawingPoint[]>([]);
  const priceLinesRef = useRef<Array<ReturnType<ISeriesApi<"Candlestick">["createPriceLine"]>>>([]);
  const drawingSeriesRef = useRef<ISeriesApi<"Line">[]>([]);
  const drawingHistoryRef = useRef<DrawingEntry[]>([]);
  const drawingRedoRef = useRef<DrawingDefinition[]>([]);
  const historyStateRef = useRef<{
    hasMoreHistory: boolean;
    isLoadingOlderHistory: boolean;
    onLoadOlderHistory: () => void;
  }>({
    hasMoreHistory: false,
    isLoadingOlderHistory: false,
    onLoadOlderHistory: () => {},
  });

  useEffect(() => {
    historyStateRef.current = { hasMoreHistory, isLoadingOlderHistory, onLoadOlderHistory };
  }, [hasMoreHistory, isLoadingOlderHistory, onLoadOlderHistory]);

  useEffect(() => {
    drawingToolRef.current = drawingTool;
    firstDrawingPointRef.current = null;
    channelPointsRef.current = [];
    queueMicrotask(() => {
      if (containerRef.current) setMeasureLabel("");
    });
  }, [drawingTool]);

  useEffect(() => {
    magnetEnabledRef.current = magnetEnabled;
  }, [magnetEnabled]);

  useEffect(() => {
    if (!drawingCommand) return;
    const { action } = drawingCommand;
    if (action === "select") { queueMicrotask(() => { if (containerRef.current) setDrawingTool("none"); }); return; }
    if (["horizontal", "trendline", "measure", "range", "fibonacci", "annotation", "channel"].includes(action)) {
      queueMicrotask(() => { if (containerRef.current) setDrawingTool(action as DrawingTool); });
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
    if (action === "clear") {
      const series = seriesRef.current;
      const chart = chartRef.current;
      if (series) for (const line of priceLinesRef.current) series.removePriceLine(line);
      if (chart) for (const drawing of drawingSeriesRef.current) chart.removeSeries(drawing);
      priceLinesRef.current = [];
      drawingSeriesRef.current = [];
      drawingHistoryRef.current = [];
      drawingRedoRef.current = [];
      firstDrawingPointRef.current = null;
      channelPointsRef.current = [];
      queueMicrotask(() => {
        if (!containerRef.current) return;
        setDrawingCount(0);
        setMeasureLabel("");
        setDrawingTool("none");
      });
      return;
    }
    if (action === "undo") {
      const entry = drawingHistoryRef.current.pop();
      if (!entry) { queueMicrotask(() => { if (containerRef.current) setMeasureLabel("No drawing to undo."); }); return; }
      if (entry.kind === "price") {
        seriesRef.current?.removePriceLine(entry.handle);
        priceLinesRef.current = priceLinesRef.current.filter((line) => line !== entry.handle);
        drawingRedoRef.current.push({ kind: "price", price: entry.price, title: entry.title, color: entry.color });
      } else {
        chartRef.current?.removeSeries(entry.handle);
        drawingSeriesRef.current = drawingSeriesRef.current.filter((line) => line !== entry.handle);
        drawingRedoRef.current.push({ kind: "trend", points: entry.points, title: entry.title, color: entry.color });
      }
      queueMicrotask(() => {
        if (!containerRef.current) return;
        setDrawingCount((count) => Math.max(0, count - 1));
        setMeasureLabel("Last drawing removed. Redo is available.");
      });
      return;
    }
    if (action === "redo") {
      const entry = drawingRedoRef.current.pop();
      const series = seriesRef.current;
      const chart = chartRef.current;
      if (!entry || !series || !chart) { queueMicrotask(() => { if (containerRef.current) setMeasureLabel("No drawing to redo."); }); return; }
      if (entry.kind === "price") {
        const handle = series.createPriceLine({ price: entry.price, color: entry.color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: entry.title });
        priceLinesRef.current.push(handle);
        drawingHistoryRef.current.push({ kind: "price", price: entry.price, title: entry.title, color: entry.color, handle });
      } else {
        const handle = chart.addSeries(LineSeries, { color: entry.color, lineWidth: 2, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, title: entry.title }, 0);
        handle.setData(entry.points.map((point) => ({ time: point.time, value: point.price })));
        drawingSeriesRef.current.push(handle);
        drawingHistoryRef.current.push({ kind: "trend", points: entry.points, title: entry.title, color: entry.color, handle });
      }
      queueMicrotask(() => {
        if (!containerRef.current) return;
        setDrawingCount((count) => count + 1);
        setMeasureLabel("Last drawing restored.");
      });
    }
  }, [drawingCommand]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const indicatorSeries = indicatorSeriesRef.current;

    const chart = createChart(container, {
      ...baseOptions,
      width: Math.max(container.clientWidth, 320),
      height: Math.max(container.clientHeight, 200),
      localization: {
        locale: "en-US",
        priceFormatter: (price: number) => price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 }),
      },
    });
    const applyChartTheme = () => {
      const isLight = document.documentElement.dataset.theme === "light";
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: isLight ? "#F8FAFD" : "#080D16" },
          textColor: isLight ? "#334155" : "#A4ADB8",
        },
        grid: {
          vertLines: { color: isLight ? "rgba(15, 23, 42, 0.055)" : "rgba(41, 55, 70, 0.32)" },
          horzLines: { color: isLight ? "rgba(15, 23, 42, 0.065)" : "rgba(41, 55, 70, 0.36)" },
        },
        rightPriceScale: { borderColor: isLight ? "rgba(15, 23, 42, 0.12)" : "rgba(53, 68, 81, 0.55)" },
        timeScale: { borderColor: isLight ? "rgba(15, 23, 42, 0.12)" : "rgba(53, 68, 81, 0.55)" },
      });
    };
    applyChartTheme();
    const themeObserver = new MutationObserver(applyChartTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#36D49B",
      downColor: "#E65F70",
      borderUpColor: "#36D49B",
      borderDownColor: "#E65F70",
      wickUpColor: "#36D49B",
      wickDownColor: "#E65F70",
      priceLineVisible: true,
      lastValueVisible: true,
    });
    chartRef.current = chart;
    seriesRef.current = series;
    markersPluginRef.current = createSeriesMarkers(series, []);

    const addPriceLine = (price: number, title: string, color = "#F5C451") => {
      const handle = series.createPriceLine({ price, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title });
      priceLinesRef.current.push(handle);
      drawingHistoryRef.current.push({ kind: "price", price, title, color, handle });
      drawingRedoRef.current = [];
    };

    const addTrendLine = (points: DrawingPoint[], title: string, color = "#F5C451") => {
      const ordered = [...points].sort((left, right) => Number(left.time) - Number(right.time));
      const handle = chart.addSeries(LineSeries, {
        color, lineWidth: 2, lineStyle: 2, priceLineVisible: false,
        lastValueVisible: false, crosshairMarkerVisible: false, title,
      }, 0);
      handle.setData(ordered.map((item) => ({ time: item.time, value: item.price })));
      drawingSeriesRef.current.push(handle);
      drawingHistoryRef.current.push({ kind: "trend", points: ordered, title, color, handle });
      drawingRedoRef.current = [];
    };

    const handleChartClick = (param: Parameters<typeof chart.subscribeClick>[0] extends (event: infer T) => void ? T : never) => {
      const tool = drawingToolRef.current;
      if (tool === "none" || !param.point || typeof param.time !== "number") return;
      const rawPrice = series.coordinateToPrice(param.point.y);
      if (rawPrice === null || !Number.isFinite(rawPrice)) return;
      let price = Number(rawPrice);
      const pointTime = param.time as UTCTimestamp;

      if (magnetEnabledRef.current) {
        const candle = previousBarsRef.current.find((bar) => Number(toUtcTimestamp(bar.timestamp_utc)) === Number(pointTime));
        if (candle) {
          const levels = [Number(candle.open), Number(candle.high), Number(candle.low), Number(candle.close)].filter(Number.isFinite);
          if (levels.length) price = levels.reduce((nearest, candidate) => Math.abs(candidate - price) < Math.abs(nearest - price) ? candidate : nearest, levels[0]);
        }
      }
      const point = { time: pointTime, price };

      if (tool === "horizontal") {
        addPriceLine(point.price, "Manual level");
        setDrawingCount((count) => count + 1);
        setMeasureLabel(`Horizontal level · ${point.price.toFixed(2)}`);
        return;
      }

      if (tool === "annotation") {
        const annotation = window.prompt("Annotation text for this price level:")?.trim();
        if (annotation) {
          addPriceLine(point.price, annotation.slice(0, 80), "#58A2FF");
          setDrawingCount((count) => count + 1);
          setMeasureLabel(`Annotation added · ${point.price.toFixed(2)}`);
        } else {
          setMeasureLabel("Annotation cancelled.");
        }
        setDrawingTool("none");
        return;
      }

      if (tool === "channel") {
        const points = channelPointsRef.current;
        points.push(point);
        if (points.length < 3) {
          setMeasureLabel(`Parallel channel · point ${points.length} of 3`);
          return;
        }
        const [startPoint, endPoint, offsetPoint] = points;
        const span = Number(endPoint.time) - Number(startPoint.time);
        const fraction = span === 0 ? 0 : (Number(offsetPoint.time) - Number(startPoint.time)) / span;
        const expectedAtOffset = startPoint.price + (endPoint.price - startPoint.price) * fraction;
        const offset = offsetPoint.price - expectedAtOffset;
        addTrendLine([startPoint, endPoint], "Channel base");
        addTrendLine([
          { ...startPoint, price: startPoint.price + offset },
          { ...endPoint, price: endPoint.price + offset },
        ], "Channel parallel", "#58A2FF");
        channelPointsRef.current = [];
        setDrawingCount((count) => count + 2);
        setMeasureLabel("Parallel channel drawn.");
        return;
      }

      const first = firstDrawingPointRef.current;
      if (!first) {
        firstDrawingPointRef.current = point;
        setMeasureLabel(tool === "measure" ? "First point selected; choose the second point." : "First anchor selected; choose the second point.");
        return;
      }
      if (first.time === point.time) {
        setMeasureLabel("Choose a different candle to complete this tool.");
        return;
      }

      if (tool === "trendline") {
        addTrendLine([first, point], "Manual trendline");
        setDrawingCount((count) => count + 1);
        setMeasureLabel("Trendline drawn.");
      } else if (tool === "range") {
        const upper = Math.max(first.price, point.price);
        const lower = Math.min(first.price, point.price);
        addPriceLine(upper, "Range high", "#2688FF");
        addPriceLine(lower, "Range low", "#2688FF");
        setDrawingCount((count) => count + 2);
        setMeasureLabel(`Price range · ${lower.toFixed(2)}–${upper.toFixed(2)}`);
      } else if (tool === "fibonacci") {
        const levels = [
          { ratio: 0, label: "Fib 0.0%" },
          { ratio: 0.382, label: "Fib 38.2%" },
          { ratio: 0.5, label: "Fib 50.0%" },
          { ratio: 0.618, label: "Fib 61.8%" },
          { ratio: 1, label: "Fib 100%" },
        ];
        for (const level of levels) addPriceLine(first.price + (point.price - first.price) * level.ratio, level.label, "#A855F7");
        setDrawingCount((count) => count + levels.length);
        setMeasureLabel("Fibonacci retracement drawn · 0 / 38.2 / 50 / 61.8 / 100.");
      } else {
        const deltaPrice = point.price - first.price;
        const deltaSeconds = Number(point.time) - Number(first.time);
        setMeasureLabel(`Δ price: ${deltaPrice >= 0 ? "+" : ""}${deltaPrice.toFixed(2)} · Δ time: ${Math.round(Math.abs(deltaSeconds) / 60)} minutes`);
      }
      firstDrawingPointRef.current = null;
    };
    chart.subscribeClick(handleChartClick);

    const markUserInteraction = () => { userInteractedRef.current = true; };
    const maybeLoadOlderHistory = () => {
      if (!userInteractedRef.current) return;
      const range = chart.timeScale().getVisibleLogicalRange();
      if (!range) return;
      const historyState = historyStateRef.current;
      if (!historyState.hasMoreHistory || historyState.isLoadingOlderHistory) return;
      const rangeInfo = series.barsInLogicalRange(range);
      if (rangeInfo && rangeInfo.barsBefore < HISTORY_PREFETCH_THRESHOLD) historyState.onLoadOlderHistory();
    };
    const observer = new ResizeObserver(() => {
      if (!container.isConnected) return;
      chart.applyOptions({ width: Math.max(container.clientWidth, 280), height: Math.max(container.clientHeight, 200) });
    });
    container.addEventListener("pointerdown", markUserInteraction, { passive: true });
    container.addEventListener("wheel", markUserInteraction, { passive: true });
    chart.timeScale().subscribeVisibleLogicalRangeChange(maybeLoadOlderHistory);
    observer.observe(container);
    return () => {
      observer.disconnect();
      themeObserver.disconnect();
      container.removeEventListener("pointerdown", markUserInteraction);
      container.removeEventListener("wheel", markUserInteraction);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(maybeLoadOlderHistory);
      for (const line of indicatorSeries.values()) chart.removeSeries(line);
      indicatorSeries.clear();
      if (volumeSeriesRef.current) chart.removeSeries(volumeSeriesRef.current);
      volumeSeriesRef.current = null;
      volumeSourceRef.current = null;
      markersPluginRef.current = null;
      for (const line of priceLinesRef.current) series.removePriceLine(line);
      priceLinesRef.current = [];
      for (const drawing of drawingSeriesRef.current) chart.removeSeries(drawing);
      drawingSeriesRef.current = [];
      chart.unsubscribeClick(handleChartClick);
      previousBarsRef.current = [];
      userInteractedRef.current = false;
      seriesRef.current = null;
      chartRef.current = null;
      chart.remove();
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;

    const previousBars = previousBarsRef.current;
    const isOlderHistoryPrepend =
      previousBars.length > 0 &&
      bars.length > previousBars.length &&
      bars[bars.length - 1]?.timestamp_utc === previousBars[previousBars.length - 1]?.timestamp_utc &&
      Date.parse(bars[0]?.timestamp_utc ?? "") < Date.parse(previousBars[0]?.timestamp_utc ?? "");
    const previousRange = isOlderHistoryPrepend ? chart.timeScale().getVisibleLogicalRange() : null;
    const addedOlderBars = isOlderHistoryPrepend ? bars.length - previousBars.length : 0;

    series.setData(bars.map((bar) => ({
      time: toUtcTimestamp(bar.timestamp_utc),
      open: Number(bar.open),
      high: Number(bar.high),
      low: Number(bar.low),
      close: Number(bar.close),
    })));

    if (!previousBars.length && bars.length > 0) {
      const initialRange = computeInitialVisibleRange(bars.length, 86, 4);
      if (initialRange) chart.timeScale().setVisibleLogicalRange(initialRange);
      else chart.timeScale().fitContent();
    } else if (previousRange && addedOlderBars > 0) {
      chart.timeScale().setVisibleLogicalRange({ from: previousRange.from + addedOlderBars, to: previousRange.to + addedOlderBars });
    }
    previousBarsRef.current = bars;
  }, [bars]);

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
    volumeSeries.priceScale().applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
    volumeSeries.setData(bars.map((bar) => ({
      time: toUtcTimestamp(bar.timestamp_utc),
      value: Number(bar[volumeSource]),
      color: Number(bar.close) >= Number(bar.open) ? "rgba(16, 185, 129, .45)" : "rgba(244, 63, 94, .42)",
    })));
    volumeSeriesRef.current = volumeSeries;
    volumeSourceRef.current = volumeSource;
  }, [bars, volumeSource]);

  useEffect(() => {
    const volumeSeries = volumeSeriesRef.current;
    const source = volumeSourceRef.current;
    if (!volumeSeries || !source || !liveBar || liveBar[source] === null || liveBar[source] === undefined) return;
    try {
      volumeSeries.update({
        time: toUtcTimestamp(liveBar.timestamp_utc),
        value: Number(liveBar[source]),
        color: Number(liveBar.close) >= Number(liveBar.open) ? "rgba(16, 185, 129, .45)" : "rgba(244, 63, 94, .42)",
      });
    } catch {
      // Ignore an out-of-order forming-bar update; closed volume history remains untouched.
    }
  }, [liveBar]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series || !liveBar) return;
    const liveTime = toUtcTimestamp(liveBar.timestamp_utc);
    const lastClosed = previousBarsRef.current[previousBarsRef.current.length - 1];
    if (lastClosed && Number(liveTime) < Number(toUtcTimestamp(lastClosed.timestamp_utc))) return;
    try {
      series.update({
        time: liveTime,
        open: Number(liveBar.open),
        high: Number(liveBar.high),
        low: Number(liveBar.low),
        close: Number(liveBar.close),
      });
    } catch {
      // A stale/out-of-order forming candle must never overwrite the chart's closed history.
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
      const line = chart.addSeries(LineSeries, {
        color: INDICATOR_COLORS[indicator.name] ?? "#a5b9ca",
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      }, paneIndex);
      line.setData(indicator.values.flatMap((point) => point.value === null ? [] : [{
        time: toUtcTimestamp(point.timestamp_utc),
        value: Number(point.value),
      }]));
      indicatorSeriesRef.current.set(indicator.name, line);
    }
    for (const group of oscillatorGroups) {
      const paneIndex = paneIndexes.get(group);
      if (paneIndex !== undefined) chart.panes()[paneIndex]?.setHeight(group === "macd" ? 110 : 95);
    }
  }, [indicators]);

  useEffect(() => {
    const markerPlugin = markersPluginRef.current;
    if (!markerPlugin) return;
    // Prefer actual fills recorded by a historical backtest; otherwise show strategy signals,
    // which are explicitly theoretical next-bar-open markers and not simulated trades.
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

  const onResizePointerDown = useCallback((event: PointerEvent<HTMLDivElement>, mode: DragStart["mode"]) => {
    if (event.button !== 0) return;
    const shell = event.currentTarget.closest(".chart-shell");
    const availableWidth = shell?.parentElement?.clientWidth ?? containerRef.current?.clientWidth ?? 0;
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
    if (event.key === "Home") {
      onHeightChange(320);
      onWidthChange(100);
    } else if (event.key === "End") {
      onHeightChange(1000);
      onWidthChange(55);
    } else if (event.key === "ArrowUp") onHeightChange(Math.max(320, height - 24));
    else if (event.key === "ArrowDown") onHeightChange(Math.min(1000, height + 24));
    else onWidthChange(Math.max(55, Math.min(100, widthPercent + (event.key === "ArrowRight" ? 2.5 : -2.5))));
  }, [height, widthPercent, onHeightChange, onWidthChange]);

  return (
    <>
      <div className="chart-drawing-toolbar" role="toolbar" aria-label="Chart drawing tools">
        <button type="button" title="Crosshair / select" aria-label="Crosshair / select" className={drawingTool === "none" ? "is-active" : ""} onClick={() => setDrawingTool("none")}><TerminalIcon name="crosshair" size={21}/></button>
        <button type="button" title="Trend line · select two points" aria-label="Trend line" className={drawingTool === "trendline" ? "is-active" : ""} onClick={() => setDrawingTool((current) => current === "trendline" ? "none" : "trendline")}><TerminalIcon name="trendline" size={21}/></button>
        <button type="button" title="Parallel channel · select two base points and one offset point" aria-label="Parallel channel" className={drawingTool === "channel" ? "is-active" : ""} onClick={() => setDrawingTool((current) => current === "channel" ? "none" : "channel")}><TerminalIcon name="channels" size={21}/></button>
        <button type="button" title="Horizontal price level" aria-label="Horizontal line" className={drawingTool === "horizontal" ? "is-active" : ""} onClick={() => setDrawingTool((current) => current === "horizontal" ? "none" : "horizontal")}><TerminalIcon name="pitchfork" size={21}/></button>
        <button type="button" title="Price range · select two prices" aria-label="Price range" className={drawingTool === "range" ? "is-active" : ""} onClick={() => setDrawingTool((current) => current === "range" ? "none" : "range")}><TerminalIcon name="rectangle" size={21}/></button>
        <button type="button" title="Fibonacci retracement · select two points" aria-label="Fibonacci retracement" className={drawingTool === "fibonacci" ? "is-active" : ""} onClick={() => setDrawingTool((current) => current === "fibonacci" ? "none" : "fibonacci")}><TerminalIcon name="measure" size={21}/></button>
        <button type="button" title="Add a text annotation at a price" aria-label="Text annotation" className={drawingTool === "annotation" ? "is-active" : ""} onClick={() => setDrawingTool((current) => current === "annotation" ? "none" : "annotation")}><TerminalIcon name="text" size={20}/></button>
        <button type="button" title="Add a price level" aria-label="Add a price level" onClick={() => { setDrawingTool("horizontal"); setMeasureLabel("Click a chart price to add a horizontal level."); }}><TerminalIcon name="plus-circle" size={21}/></button>
        <span className="chart-drawing-separator" aria-hidden="true" />
        <button type="button" title="Measure price and elapsed time" aria-label="Measure" className={drawingTool === "measure" ? "is-active" : ""} onClick={() => setDrawingTool((current) => current === "measure" ? "none" : "measure")}><TerminalIcon name="ruler" size={21}/></button>
        <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => {
          const scale = chartRef.current?.timeScale(); const range = scale?.getVisibleLogicalRange();
          if (scale && range) { const center = (range.from + range.to) / 2; const span = Math.max(8, (range.to - range.from) * 0.72); scale.setVisibleLogicalRange({ from: center - span / 2, to: center + span / 2 }); }
        }}><TerminalIcon name="zoom-in" size={21}/></button>
        <span className="chart-drawing-separator" aria-hidden="true" />
        <button type="button" title="Fit all loaded history" aria-label="Fit chart" onClick={() => chartRef.current?.timeScale().fitContent()}><TerminalIcon name="star" size={20}/></button>
        <button type="button" title="Snap clicks to the nearest candle OHLC price" aria-label="Magnet snap" aria-pressed={magnetEnabled} className={magnetEnabled ? "is-active" : ""} onClick={() => setMagnetEnabled((enabled) => !enabled)}><TerminalIcon name="magnet" size={21}/></button>
        <button className="chart-drawing-overflow-clear" type="button" title="Clear manual drawings" aria-label="Clear drawings" onClick={() => {
          const series = seriesRef.current;
          const chart = chartRef.current;
          if (series) for (const line of priceLinesRef.current) series.removePriceLine(line);
          if (chart) for (const drawing of drawingSeriesRef.current) chart.removeSeries(drawing);
          priceLinesRef.current = [];
          drawingSeriesRef.current = [];
          drawingHistoryRef.current = [];
          drawingRedoRef.current = [];
          firstDrawingPointRef.current = null;
          channelPointsRef.current = [];
          setDrawingCount(0);
          setMeasureLabel("");
          setDrawingTool("none");
        }}><TerminalIcon name="star" size={16}/></button>
        <span className="chart-volume-source">{volumeSource === "real_volume" ? "Real Volume" : volumeSource === "tick_volume" ? "Tick Volume" : "Volume unavailable"}</span>
        {measureLabel ? <span className="chart-drawing-feedback" role="status">{measureLabel}</span> : null}
        {drawingCount > 0 ? <span className="chart-drawing-feedback" role="status">{drawingCount} drawing items</span> : null}
      </div>
      <div ref={containerRef} className="chart-surface" role="img" aria-label={ariaLabel} />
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
        title="با کشیدن گوشه اندازه افقی و عمودی را تغییر دهید؛ کلیدهای جهت‌دار نیز قابل استفاده‌اند. Home برای بازکردن عرض کامل و End برای کوچک‌کردن به‌کار می‌روند."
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
