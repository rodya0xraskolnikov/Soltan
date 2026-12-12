"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api";
import { MarketChart, type ChartLayerFlags, type ChartStyleKind } from "@/components/MarketChart";
import type { IndicatorConfig } from "@/lib/chart-tv-helpers";
import type { VolumeSourceKind } from "@/lib/terminal-analytics";
import {
  alignedReturns,
  atrSeries,
  calculateMarketAnalytics,
  calculateValueArea,
  closedAnalysisBars,
  correlationStrengthLabel,
  ema,
  normalizeMarketBars,
  observedPricePrecision,
  pearsonCorrelation,
  type CandlePoint,
} from "@/lib/market-analysis";
import {
  assessDataQualityAndProvenance,
  buildCapabilityMatrix,
  buildConceptAndLevelChartOverlay,
  buildKeyLevelsMap,
  buildMarketIntelligenceBrief,
  buildOverlayIndicatorSeries,
  buildStructureAndIctSummary,
  buildTPOProfile,
  buildVisualStripAnalytics,
  buildVolumeProfile,
  detectMarketRegime,
  type AnalysisConceptFlags,
  type KeyLevelEntry,
} from "@/lib/market-analysis-workstation";
import {
  BullHeadIcon,
  CardHeader,
  Donut,
  HalfGauge,
  MaIcon,
  MiniCandles,
  type MaIconName,
} from "@/components/terminal/market-analysis/MarketAnalysisPrimitives";
import {
  ChartOverlayBar,
  DataProvenancePanel,
  KeyLevelsPanel,
  MarketIntelligencePanel,
  MarketRegimeCard,
  MarketStructureIctPanel,
} from "@/components/terminal/market-analysis/MarketAnalysisSubpanels";
import {
  AnalysisJournalCard,
  ChartInspectorDock,
  VisualInsightsStrip,
  type AnalysisJournalNote,
} from "@/components/terminal/market-analysis/MarketAnalysisDockAndCards";
import type {
  BacktestRun,
  BacktestTrade,
  Dataset,
  EquityPoint,
  IndicatorSeries,
  MarketBar,
  MarketBarsResponse,
  Mt5SnapshotStatus,
  StrategySignalMarker,
  SystemStatus,
} from "@/lib/types";

const LAYOUT_STORAGE_KEY = "quantumtrade.market-analysis.layout.v2";
const JOURNAL_STORAGE_KEY = "quantumtrade.market-analysis.notes.v1";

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
    M1: "1M",
    M5: "5M",
    M15: "15M",
    M30: "30M",
    H1: "1H",
    H4: "4H",
    D1: "1D",
  };
  return labels[normalized] ?? value;
}

function normalizedBars(bars: MarketBar[], source: VolumeSourceKind): CandlePoint[] {
  const normalized = normalizeMarketBars(bars);
  if (source === null) {
    return normalized.map((bar) => ({ ...bar, volume: null, volumeSource: null }));
  }
  return normalized.map((bar) => (bar.volumeSource === source ? bar : { ...bar, volume: null, volumeSource: null }));
}

function Sparkline({
  values,
  tone = "green",
  fill = false,
  title,
}: {
  values: number[];
  tone?: "green" | "blue" | "red";
  fill?: boolean;
  title?: string;
}) {
  if (values.length < 2) {
    return (
      <span className="ma-sparkline ma-chart-unavailable" title={title}>
        —
      </span>
    );
  }
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const points = values
    .map((value, index) => `${(index / (values.length - 1)) * 96 + 2},${29 - ((value - low) / span) * 25}`)
    .join(" ");
  const color = tone === "red" ? "#F43F5E" : tone === "blue" ? "#22D3EE" : "#10B981";
  return (
    <svg className={`ma-sparkline is-${tone}`} viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      {title ? <title>{title}</title> : null}
      {fill ? <polygon points={`2,33 ${points} 98,33`} fill={color} opacity=".12" /> : null}
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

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

function strategyIcon(name: string): MaIconName {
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

type SavedLayoutConfig = {
  activeTab?: AnalysisTab;
  activeTf?: TimeframeKey;
  profileMode?: "profile" | "vp" | "tpo";
  orderFlowMode?: "delta" | "cvd" | "footprint" | "imbalance";
  showProvenance?: boolean;
  showDock?: boolean;
  chartHeight?: number;
  chartWidthPercent?: number;
  chartStyle?: ChartStyleKind;
  overlayIndicators?: string[];
  layerFlags?: Partial<ChartLayerFlags>;
  concepts?: Partial<AnalysisConceptFlags>;
  showSessionsOverlay?: boolean;
  showTradingMarkers?: boolean;
};

function readSavedNotes(): AnalysisJournalNote[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(JOURNAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AnalysisJournalNote[]) : [];
  } catch {
    return [];
  }
}

function readSavedLayout(): SavedLayoutConfig {
  if (typeof window === "undefined") return {};
  try {
    const raw =
      window.localStorage.getItem(LAYOUT_STORAGE_KEY) ??
      window.localStorage.getItem("quantumtrade.market-analysis.layout.v1");
    if (!raw) return {};
    return JSON.parse(raw) as SavedLayoutConfig;
  } catch {
    return {};
  }
}

export function MarketAnalysisPage({
  datasets,
  dataset,
  bars,
  volumeSource,
  isLoadingBars,
  hasMoreBars,
  isLoadingOlderBars,
  onLoadOlderHistory,
  indicators,
  indicatorConfigs,
  signalMarkers,
  trades,
  chartStyle,
  showSessions,
  backtests,
  latestRun,
  equity,
  onSelectDataset,
  onGoDashboard,
}: Props) {
  const [initialLayout] = useState<SavedLayoutConfig>(() => readSavedLayout());
  const [activeTab, setActiveTab] = useState<AnalysisTab>(() =>
    initialLayout.activeTab && ANALYSIS_TABS.includes(initialLayout.activeTab) ? initialLayout.activeTab : "Overview",
  );
  const [selectedTfOverride, setSelectedTfOverride] = useState<TimeframeKey | null>(() =>
    initialLayout.activeTf && TIMEFRAMES.some((item) => item.key === initialLayout.activeTf) ? initialLayout.activeTf : null,
  );
  const [profileMode, setProfileMode] = useState<"profile" | "vp" | "tpo">(() =>
    initialLayout.profileMode && ["profile", "vp", "tpo"].includes(initialLayout.profileMode)
      ? initialLayout.profileMode
      : "profile",
  );
  const [orderFlowMode, setOrderFlowMode] = useState<"delta" | "cvd" | "footprint" | "imbalance">(() =>
    initialLayout.orderFlowMode && ["delta", "cvd", "footprint", "imbalance"].includes(initialLayout.orderFlowMode)
      ? initialLayout.orderFlowMode
      : "delta",
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showAllStrategies, setShowAllStrategies] = useState(false);
  const [showProvenance, setShowProvenance] = useState(false);
  const [saved, setSaved] = useState(false);
  const [chartHeight, setChartHeight] = useState<number>(() =>
    typeof initialLayout.chartHeight === "number" && Number.isFinite(initialLayout.chartHeight)
      ? Math.max(320, Math.min(1000, initialLayout.chartHeight))
      : 492,
  );
  const [chartWidthPercent, setChartWidthPercent] = useState<number>(() =>
    typeof initialLayout.chartWidthPercent === "number" && Number.isFinite(initialLayout.chartWidthPercent)
      ? Math.max(55, Math.min(100, initialLayout.chartWidthPercent))
      : 100,
  );
  const [analysisChartStyle, setAnalysisChartStyle] = useState<ChartStyleKind>(() =>
    initialLayout.chartStyle && ["candles", "hollow", "heikin-ashi", "line", "area"].includes(initialLayout.chartStyle)
      ? initialLayout.chartStyle
      : chartStyle,
  );
  const [selectedOverlayKeys, setSelectedOverlayKeys] = useState<string[]>(() =>
    Array.isArray(initialLayout.overlayIndicators) ? initialLayout.overlayIndicators : ["EMA_9", "EMA_21"],
  );
  const [layerPreferences, setLayerPreferences] = useState<Omit<ChartLayerFlags, "volumeProfile">>(() => ({
    marketStructure: initialLayout.layerFlags?.marketStructure ?? true,
    ictZones: initialLayout.layerFlags?.ictZones ?? true,
    vwap: initialLayout.layerFlags?.vwap ?? false,
  }));
  const [volumeProfileLayerEnabled, setVolumeProfileLayerEnabled] = useState<boolean>(
    () => initialLayout.layerFlags?.volumeProfile ?? true,
  );
  const [showSessionsOverlay, setShowSessionsOverlay] = useState<boolean>(
    () => initialLayout.showSessionsOverlay ?? showSessions,
  );
  const [showTradingMarkers, setShowTradingMarkers] = useState<boolean>(
    () => initialLayout.showTradingMarkers ?? true,
  );
  const [showDock, setShowDock] = useState<boolean>(() => initialLayout.showDock ?? true);
  const [concepts, setConcepts] = useState<AnalysisConceptFlags>(() => ({
    marketStructure: initialLayout.concepts?.marketStructure ?? initialLayout.layerFlags?.marketStructure ?? true,
    fvg: initialLayout.concepts?.fvg ?? initialLayout.layerFlags?.ictZones ?? true,
    orderBlocks: initialLayout.concepts?.orderBlocks ?? initialLayout.layerFlags?.ictZones ?? true,
    liquiditySweep: initialLayout.concepts?.liquiditySweep ?? true,
    sessions: initialLayout.concepts?.sessions ?? initialLayout.showSessionsOverlay ?? showSessions,
    killZones: initialLayout.concepts?.killZones ?? true,
    premiumDiscount: initialLayout.concepts?.premiumDiscount ?? false,
  }));
  const [journalNotes, setJournalNotes] = useState<AnalysisJournalNote[]>(() => readSavedNotes());
  const [selectedLevel, setSelectedLevel] = useState<KeyLevelEntry | null>(null);
  const [crosshairState, setCrosshairState] = useState<{
    datasetId: string | null;
    bar: MarketBar;
    previousClose: number | null;
  } | null>(null);
  const [tfState, setTfState] = useState<{ key: string; data: Partial<Record<TimeframeKey, CandlePoint[]>> }>({
    key: "",
    data: {},
  });
  const [crossState, setCrossState] = useState<{
    key: string;
    data: Partial<Record<(typeof CORRELATION_ASSETS)[number]["key"], CandlePoint[]>>;
  }>({ key: "", data: {} });
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [mt5Status, setMt5Status] = useState<Mt5SnapshotStatus | null>(null);

  const activeDatasetId = dataset?.id ?? null;
  const activeDatasetSymbol = dataset?.symbol ?? null;
  const activeDatasetTimeframe = dataset?.timeframe?.toUpperCase() ?? null;
  const activeTf: TimeframeKey =
    activeDatasetTimeframe && TIMEFRAMES.some((item) => item.key === activeDatasetTimeframe)
      ? (activeDatasetTimeframe as TimeframeKey)
      : selectedTfOverride ?? "H1";

  const handleCrosshairBar = useCallback(
    (payload: { bar: MarketBar; previousClose: number | null } | null) => {
      if (!payload) {
        setCrosshairState(null);
        return;
      }
      setCrosshairState({ datasetId: activeDatasetId, bar: payload.bar, previousClose: payload.previousClose });
    },
    [activeDatasetId],
  );
  const setCrosshairBar = handleCrosshairBar;
  const crosshairBar = crosshairState && crosshairState.datasetId === activeDatasetId ? crosshairState : null;

  // Analysis strictly uses explicitly closed bars; unclosed or unknown-close bars are excluded.
  const confirmedBars = useMemo(() => bars.filter((bar) => bar.is_closed === true), [bars]);
  const currentCandles = useMemo(
    () => closedAnalysisBars(normalizedBars(confirmedBars, volumeSource)),
    [confirmedBars, volumeSource],
  );

  const marketChartLayers = useMemo<ChartLayerFlags>(
    () => ({
      marketStructure: layerPreferences.marketStructure,
      ictZones: layerPreferences.ictZones,
      volumeProfile: volumeSource !== null && volumeProfileLayerEnabled,
      vwap: layerPreferences.vwap || selectedOverlayKeys.includes("VWAP"),
    }),
    [layerPreferences, volumeSource, volumeProfileLayerEnabled, selectedOverlayKeys],
  );

  const symbol = activeDatasetSymbol ?? "—";

  const timeframeDatasets = useMemo(() => {
    const result: Partial<Record<TimeframeKey, Dataset>> = {};
    for (const timeframe of TIMEFRAMES) {
      const match = datasets.find(
        (item) => item.symbol === activeDatasetSymbol && item.timeframe.toUpperCase() === timeframe.key,
      );
      if (match) result[timeframe.key] = match;
    }
    return result;
  }, [datasets, activeDatasetSymbol]);

  const symbolDatasets = useMemo(() => {
    if (!activeDatasetSymbol) return [];
    const order = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];
    return datasets
      .filter((item) => item.symbol === activeDatasetSymbol)
      .slice()
      .sort((left, right) => order.indexOf(left.timeframe) - order.indexOf(right.timeframe));
  }, [datasets, activeDatasetSymbol]);

  // Fetch provider / MT5 health status cleanly with abort on unmount.
  useEffect(() => {
    const controller = new AbortController();
    void Promise.allSettled([
      apiFetch<SystemStatus>("/api/v1/status", { signal: controller.signal }),
      apiFetch<Mt5SnapshotStatus>("/api/v1/mt5/status", { signal: controller.signal }),
    ]).then(([sysRes, mt5Res]) => {
      if (controller.signal.aborted) return;
      if (sysRes.status === "fulfilled") setSystemStatus(sysRes.value);
      if (mt5Res.status === "fulfilled") setMt5Status(mt5Res.value);
    });
    return () => controller.abort();
  }, []);

  const tfRequestKey = useMemo(
    () =>
      `${activeDatasetId ?? "none"}:${TIMEFRAMES.map((t) => timeframeDatasets[t.key]?.id ?? "-").join(",")}:${currentCandles.length}`,
    [activeDatasetId, timeframeDatasets, currentCandles.length],
  );

  useEffect(() => {
    const controller = new AbortController();
    const next: Partial<Record<TimeframeKey, CandlePoint[]>> = {};
    const requests = TIMEFRAMES.map(async ({ key }) => {
      const match = timeframeDatasets[key];
      if (!match) return;
      if (match.id === activeDatasetId) {
        next[key] = currentCandles;
        return;
      }
      try {
        const query = new URLSearchParams({ dataset_id: match.id, limit: "220" });
        const response = await apiFetch<MarketBarsResponse>(`/api/v1/market/bars?${query.toString()}`, {
          signal: controller.signal,
        });
        next[key] = closedAnalysisBars(normalizedBars(response.bars, response.volume_source ?? null));
      } catch {
        next[key] = [];
      }
    });
    void Promise.all(requests).then(() => {
      if (!controller.signal.aborted) setTfState({ key: tfRequestKey, data: next });
    });
    return () => controller.abort();
  }, [timeframeDatasets, activeDatasetId, currentCandles, tfRequestKey]);

  const tfBars = useMemo(() => (tfState.key === tfRequestKey ? tfState.data : {}), [tfState, tfRequestKey]);

  const correlationDatasets = useMemo(() => {
    const result: Partial<Record<(typeof CORRELATION_ASSETS)[number]["key"], Dataset>> = {};
    if (!dataset) return result;
    const selectedTimeframe = dataset.timeframe.toUpperCase();
    for (const asset of CORRELATION_ASSETS) {
      const match = datasets.find(
        (item) =>
          (asset.aliases as readonly string[]).includes(item.symbol.toUpperCase().replace(/[^A-Z0-9]/g, "")) &&
          item.timeframe.toUpperCase() === selectedTimeframe,
      );
      if (match) result[asset.key] = match;
    }
    return result;
  }, [datasets, dataset]);

  const crossRequestKey = useMemo(
    () =>
      `${activeDatasetId ?? "none"}:${CORRELATION_ASSETS.map((a) => correlationDatasets[a.key]?.id ?? "-").join(",")}:${currentCandles.length}`,
    [activeDatasetId, correlationDatasets, currentCandles.length],
  );

  useEffect(() => {
    const controller = new AbortController();
    const next: Partial<Record<(typeof CORRELATION_ASSETS)[number]["key"], CandlePoint[]>> = {};
    const requests = CORRELATION_ASSETS.map(async ({ key }) => {
      const match = correlationDatasets[key];
      if (!match) return;
      if (match.id === activeDatasetId) {
        next[key] = currentCandles;
        return;
      }
      try {
        const query = new URLSearchParams({ dataset_id: match.id, limit: "700" });
        const response = await apiFetch<MarketBarsResponse>(`/api/v1/market/bars?${query.toString()}`, {
          signal: controller.signal,
        });
        next[key] = closedAnalysisBars(normalizedBars(response.bars, response.volume_source ?? null));
      } catch {
        next[key] = [];
      }
    });
    void Promise.all(requests).then(() => {
      if (!controller.signal.aborted) setCrossState({ key: crossRequestKey, data: next });
    });
    return () => controller.abort();
  }, [correlationDatasets, activeDatasetId, currentCandles, crossRequestKey]);

  const crossBars = useMemo(() => (crossState.key === crossRequestKey ? crossState.data : {}), [crossState, crossRequestKey]);
  const crossLoading = Boolean(dataset) && crossState.key !== crossRequestKey;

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

  // Core quantitative calculations via shared lib/market-analysis.ts engine (single source of truth).
  const analytics = useMemo(() => calculateMarketAnalytics(currentCandles), [currentCandles]);
  const structureIct = useMemo(() => buildStructureAndIctSummary(confirmedBars), [confirmedBars]);
  const vpEngineResult = useMemo(
    () => buildVolumeProfile(confirmedBars, { source: volumeSource, targetBins: 26, valueAreaPercentage: 70 }),
    [confirmedBars, volumeSource],
  );
  const tpoEngineResult = useMemo(
    () => buildTPOProfile(confirmedBars, { source: volumeSource, valueAreaPercentage: 70, bracketMinutes: 30 }),
    [confirmedBars, volumeSource],
  );
  const qualityReport = useMemo(
    () =>
      assessDataQualityAndProvenance({
        rawBars: bars,
        closedCandles: currentCandles,
        dataset,
        volumeSource,
        systemStatus,
        mt5Status,
      }),
    [bars, currentCandles, dataset, volumeSource, systemStatus, mt5Status],
  );
  const regime = useMemo(
    () =>
      detectMarketRegime({
        candles: currentCandles,
        analytics,
        swings: structureIct.swings,
        classification: qualityReport.classification,
      }),
    [currentCandles, analytics, structureIct.swings, qualityReport.classification],
  );
  const keyLevels = useMemo(
    () =>
      buildKeyLevelsMap({
        closedCandles: currentCandles,
        confirmedBars,
        dataset,
        volumeSource,
        atr: analytics?.currentAtr ?? null,
        structureIct,
        vpResult: vpEngineResult,
        tpoResult: tpoEngineResult,
      }),
    [currentCandles, confirmedBars, dataset, volumeSource, analytics?.currentAtr, structureIct, vpEngineResult, tpoEngineResult],
  );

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
        matrix[row.key][column.key] = pearsonCorrelation(paired.left, paired.right);
      }
    }
    return matrix;
  }, [crossBars]);

  const intelligenceBrief = useMemo(
    () =>
      buildMarketIntelligenceBrief({
        dataset,
        analytics,
        regime,
        structureIct,
        quality: qualityReport,
        dxyCorrelation: correlations.XAUUSD?.DXY ?? null,
        signalMarkers,
      }),
    [dataset, analytics, regime, structureIct, qualityReport, correlations.XAUUSD?.DXY, signalMarkers],
  );

  const chartIndicators = useMemo(
    () =>
      buildOverlayIndicatorSeries({
        confirmedBars,
        selectedOverlayKeys,
        existingIndicators: indicators,
      }),
    [confirmedBars, selectedOverlayKeys, indicators],
  );

  const useTpoProfile = profileMode === "tpo" || (profileMode === "profile" && !analytics?.volumesAvailable);
  const profileBins = analytics ? (useTpoProfile ? analytics.tpoBins : analytics.profileBins) : [];
  const profileHasData = profileMode === "vp" ? Boolean(analytics?.volumesAvailable) : profileBins.some((bin) => bin.volume > 0);
  const maxProfile = Math.max(...profileBins.map((bin) => bin.volume), 0);
  const levels = profileHasData ? calculateValueArea(profileBins) : null;

  const sortedBacktests = useMemo(
    () => [...backtests].sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at)),
    [backtests],
  );
  const selectedPerformanceRun =
    (latestRun?.dataset_id === dataset?.id ? latestRun : null) ??
    sortedBacktests.find((run) => run.dataset_id === dataset?.id) ??
    null;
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

  const capabilityMatrix = useMemo(
    () =>
      buildCapabilityMatrix({
        dataset,
        quality: qualityReport,
        hasIndicators: chartIndicators.length > 0 || indicators.length > 0,
        hasMtf: Object.values(tfBars).some((items) => (items?.length ?? 0) >= 2),
        hasCorrelation: Object.values(correlations.XAUUSD ?? {}).some((v, idx) => idx > 0 && v !== null),
        hasBacktest: Boolean(selectedPerformanceRun),
        systemStatus,
      }),
    [dataset, qualityReport, chartIndicators.length, indicators.length, tfBars, correlations.XAUUSD, selectedPerformanceRun, systemStatus],
  );

  const activeSelectedLevel =
    selectedLevel && (selectedLevel.id.startsWith("dock-") || keyLevels.some((lvl) => lvl.id === selectedLevel.id))
      ? selectedLevel
      : null;
  const selectedChartOverlay = useMemo(
    () =>
      buildConceptAndLevelChartOverlay({
        selectedLevel: activeSelectedLevel,
        latestClosedTimeUtc: currentCandles.at(-1)?.time ?? null,
        structureIct,
        concepts,
      }),
    [activeSelectedLevel, currentCandles, structureIct, concepts],
  );
  const visualStrip = useMemo(
    () =>
      buildVisualStripAnalytics({
        closedCandles: currentCandles,
        analytics,
        regime,
        structureIct,
        vpResult: vpEngineResult,
      }),
    [currentCandles, analytics, regime, structureIct, vpEngineResult],
  );

  const selectAnalysisTab = useCallback(
    (tab: AnalysisTab) => {
      if (tab === "Dashboard") {
        onGoDashboard();
        return;
      }
      setActiveTab(tab);
      const targetMap: Partial<Record<AnalysisTab, string>> = {
        "Trend Analysis": "ma-timeframes",
        Volatility: "ma-volatility-regime",
        Liquidity: "ma-kpi-liquidity",
        Correlation: "ma-correlation",
        "Key Levels": "ma-key-levels",
        "Market Structure": "ma-market-structure",
      };
      requestAnimationFrame(() => {
        const content = document.querySelector<HTMLElement>(".ma-content-scroll");
        if (tab === "Overview") {
          content?.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        const el = document.getElementById(targetMap[tab] ?? "market-analysis-top");
        el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    },
    [onGoDashboard],
  );

  function saveLayout() {
    try {
      window.localStorage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify({
          activeTab,
          activeTf,
          profileMode,
          orderFlowMode,
          showProvenance,
          showDock,
          chartHeight,
          chartWidthPercent,
          chartStyle: analysisChartStyle,
          overlayIndicators: selectedOverlayKeys,
          layerFlags: { ...layerPreferences, volumeProfile: volumeProfileLayerEnabled },
          concepts,
          showSessionsOverlay,
          showTradingMarkers,
          savedAt: new Date().toISOString(),
        }),
      );
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch {
      setShowSettings(true);
    }
  }

  function resetLayout() {
    try {
      window.localStorage.removeItem(LAYOUT_STORAGE_KEY);
    } catch {
      // Ignore storage access errors in restricted frames.
    }
    setActiveTab("Overview");
    setProfileMode("profile");
    setOrderFlowMode("delta");
    setShowProvenance(false);
    setShowDock(true);
    setChartHeight(492);
    setChartWidthPercent(100);
    setAnalysisChartStyle(chartStyle);
    setSelectedOverlayKeys(["EMA_9", "EMA_21"]);
    setLayerPreferences({ marketStructure: true, ictZones: true, vwap: false });
    setVolumeProfileLayerEnabled(true);
    setConcepts({
      marketStructure: true,
      fvg: true,
      orderBlocks: true,
      liquiditySweep: true,
      sessions: showSessions,
      killZones: true,
      premiumDiscount: false,
    });
    setShowSessionsOverlay(showSessions);
    setShowTradingMarkers(true);
    setSelectedLevel(null);
  }

  function switchTimeframe(key: TimeframeKey) {
    const target = timeframeDatasets[key];
    if (!target) return;
    setSelectedTfOverride(key);
    if (target.id !== dataset?.id) onSelectDataset(target.id);
  }

  function toggleOverlayIndicator(id: string) {
    setSelectedOverlayKeys((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function toggleLayerFlag(key: keyof ChartLayerFlags) {
    if (key === "volumeProfile") {
      setVolumeProfileLayerEnabled((prev) => !prev);
      return;
    }
    setLayerPreferences((prev) => {
      const nextVal = !prev[key];
      if (key === "marketStructure") {
        setConcepts((c) => ({ ...c, marketStructure: nextVal }));
      } else if (key === "ictZones") {
        setConcepts((c) => ({ ...c, fvg: nextVal, orderBlocks: nextVal }));
      }
      return { ...prev, [key]: nextVal };
    });
  }

  function toggleConcept(key: keyof AnalysisConceptFlags) {
    setConcepts((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (key === "marketStructure") {
        setLayerPreferences((lp) => ({ ...lp, marketStructure: next.marketStructure }));
      } else if (key === "fvg" || key === "orderBlocks") {
        setLayerPreferences((lp) => ({ ...lp, ictZones: next.fvg || next.orderBlocks }));
      } else if (key === "sessions") {
        setShowSessionsOverlay(next.sessions);
      }
      return next;
    });
  }

  function handleSaveJournalNote(note: AnalysisJournalNote) {
    setJournalNotes((prev) => {
      const next = [note, ...prev].slice(0, 30);
      try {
        window.localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions.
      }
      return next;
    });
  }

  function handleDeleteJournalNote(id: string) {
    setJournalNotes((prev) => {
      const next = prev.filter((item) => item.id !== id);
      try {
        window.localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions.
      }
      return next;
    });
  }

  const sentiment = analytics?.bullishShare ?? null;
  const sentimentTone =
    sentiment == null ? "unavailable" : sentiment >= 55 ? "bullish" : sentiment <= 45 ? "bearish" : "neutral";
  const lastClose = analytics?.latest.close ?? null;
  const priceDecimals = dataset?.symbol?.includes("JPY") ? 3 : dataset?.symbol?.includes("XAU") ? 2 : observedPricePrecision(bars);
  const closeVsPoc = lastClose != null && levels ? lastClose >= levels.poc : null;
  const insideValueArea = lastClose != null && levels ? lastClose >= levels.val && lastClose <= levels.vah : null;
  const dataBadge =
    dataset?.classification === "SYNTHETIC" ? "SYNTHETIC / QA" : dataset ? "USER DATASET" : "NO DATASET";
  const profileRange = analytics?.candles.length
    ? {
        min: Math.min(...analytics.candles.map((bar) => bar.low)),
        max: Math.max(...analytics.candles.map((bar) => bar.high)),
      }
    : null;
  const profileBinStep = profileRange ? (profileRange.max - profileRange.min) / 26 : 0;
  const profileTop = (price: number) =>
    profileRange
      ? `${Math.max(0, Math.min(100, 100 - ((price - profileRange.min) / (profileRange.max - profileRange.min || 1)) * 100))}%`
      : "50%";
  const volatilityRegime =
    analytics?.atrRatio == null
      ? "Unavailable"
      : analytics.atrRatio > 1.25
        ? "High"
        : analytics.atrRatio < 0.75
          ? "Low"
          : "Normal";
  const volatilityTone =
    volatilityRegime === "High" ? "is-gold" : volatilityRegime === "Low" ? "is-cyan" : "is-green";
  const biasIconTone =
    analytics?.bias === "Bearish" ? "is-red" : analytics?.bias === "Consolidation" ? "is-cyan" : analytics ? "" : "is-muted";
  const chartLastBar = bars.at(-1) ?? null;
  const chartPreviousBar = bars.at(-2) ?? null;
  const displayedChartBar = crosshairBar?.bar ?? chartLastBar;
  const chartLastClose = n(displayedChartBar?.close);
  const chartPreviousClose = crosshairBar ? crosshairBar.previousClose : n(chartPreviousBar?.close);
  const chartChange = chartLastClose != null && chartPreviousClose != null ? chartLastClose - chartPreviousClose : null;
  const chartChangePct = chartChange != null && chartPreviousClose ? (chartChange / chartPreviousClose) * 100 : null;
  const volumeSourceLabel =
    volumeSource === "real_volume" ? "REAL VOLUME" : volumeSource === "tick_volume" ? "TICK VOLUME" : "VOLUME UNAVAILABLE";
  const closedBarCount = currentCandles.length;
  const unknownCloseCount = bars.filter((bar) => bar.is_closed == null).length;
  const displayedBarTime = displayedChartBar?.timestamp_utc ? new Date(displayedChartBar.timestamp_utc) : null;

  return (
    <section className="market-analysis-page ma-institutional-v2" dir="rtl" id="market-analysis-top" aria-label="داشبورد تحلیل بازار">
      <div className="ma-page-header">
        <button className="ma-home-button" type="button" onClick={onGoDashboard} aria-label="بازگشت به داشبورد" title="داشبورد">
          <MaIcon name="home" size={18} />
        </button>
        <div className="ma-breadcrumb-tab">
          <strong>تحلیل بازار</strong>
          <button type="button" onClick={onGoDashboard} aria-label="Close Market Analysis tab">
            <MaIcon name="close" size={12} />
          </button>
        </div>
        <div className="ma-page-header-spacer" />
      </div>

      <nav className="ma-tabbar" aria-label="Market analysis sections">
        {ANALYSIS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            aria-current={activeTab === tab ? "page" : undefined}
            className={activeTab === tab ? "is-active" : ""}
            onClick={() => selectAnalysisTab(tab)}
          >
            {ANALYSIS_TAB_LABELS[tab]}
          </button>
        ))}
        <span className="ma-tabbar-spacer" />
        <div className="ma-layout-actions">
          <select
            className="maq-quick-dataset-select"
            aria-label="انتخاب سریع نماد و دیتاست"
            value={dataset?.id ?? ""}
            onChange={(event) => onSelectDataset(event.target.value)}
          >
            {datasets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.symbol} · {displayTimeframe(item.timeframe)}
              </option>
            ))}
          </select>
          <div className="maq-quick-tf-group" role="group" aria-label="تایم‌فریم سریع">
            {TIMEFRAMES.map((item) => (
              <button
                key={item.key}
                type="button"
                className={activeTf === item.key ? "is-active" : ""}
                aria-pressed={activeTf === item.key}
                disabled={!timeframeDatasets[item.key]}
                onClick={() => switchTimeframe(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`ma-settings-button${showDock ? " is-active" : ""}`}
            aria-pressed={showDock}
            onClick={() => setShowDock((prev) => !prev)}
            title={showDock ? "بستن پنل بازرس کناری" : "نمایش پنل بازرس کناری"}
            aria-label="نمایش یا پنهان کردن پنل بازرس کناری"
          >
            <MaIcon name="layers" size={14} />
          </button>
          <button type="button" className="ma-save-button" onClick={saveLayout}>
            <MaIcon name="save" size={13} />
            {saved ? "ذخیره شد" : "Save Layout"}
          </button>
          <button
            type="button"
            className="ma-settings-button"
            onClick={resetLayout}
            title="بازگردانی چیدمان پیش‌فرض"
            aria-label="بازگردانی چیدمان پیش‌فرض"
          >
            <MaIcon name="reset" size={15} />
          </button>
          <div className="ma-settings-wrap">
            <button
              type="button"
              className={`ma-settings-button${showSettings ? " is-active" : ""}`}
              onClick={() => setShowSettings((value) => !value)}
              aria-expanded={showSettings}
              aria-label="Market analysis settings"
            >
              <MaIcon name="settings" size={17} />
            </button>
            {showSettings ? (
              <div className="ma-settings-popover" role="dialog" aria-label="تنظیمات محیط کار">
                <strong>تنظیمات محیط کار</strong>
                <label className="ma-settings-field-label" htmlFor="ma-dataset-select">
                  مجموعه‌داده فعال بازار
                </label>
                <select
                  id="ma-dataset-select"
                  className="ma-dataset-select"
                  aria-label="Select market dataset"
                  value={dataset?.id ?? ""}
                  onChange={(event) => {
                    onSelectDataset(event.target.value);
                  }}
                >
                  <option value="" disabled>
                    انتخاب مجموعه‌داده
                  </option>
                  {datasets.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.symbol} · {displayTimeframe(item.timeframe)} · {item.name}
                    </option>
                  ))}
                </select>
                <div className="ma-settings-source">
                  <span>طبقه‌بندی داده</span>
                  <b className={dataset?.classification === "SYNTHETIC" ? "is-synthetic" : ""}>{dataBadge}</b>
                </div>
                <label className="ma-settings-check">
                  <input
                    type="checkbox"
                    checked={showProvenance}
                    onChange={(event) => setShowProvenance(event.target.checked)}
                  />{" "}
                  نمایش منشأ داده
                </label>
                <p>ترجیحات چیدمان به‌صورت محلی در این مرورگر ذخیره می‌شوند.</p>
              </div>
            ) : null}
          </div>
        </div>
      </nav>

      <div className="ma-content-scroll maq-workspace">
        <header className="maq-overview-heading">
          <div className="maq-title-block">
            <span className="maq-eyebrow" data-no-fa-translate>QUANTUMTRADE / MARKET INTELLIGENCE WORKSTATION</span>
            <h1>تحلیل چندبعدی بازار و ساختار نقدینگی</h1>
            <p>ارزیابی ساختار قیمت، رژیم نوسان، پروفایل حجم/TPO و شواهد چندتایم‌فریم صرفاً بر پایهٔ کندل‌های بسته‌شده</p>
          </div>
          <div className="maq-dataset-meta">
            <strong>
              <bdi dir="ltr">{symbol}</bdi>
            </strong>
            <span>{dataset ? displayTimeframe(dataset.timeframe) : "بدون دیتاست"}</span>
            <span className={`maq-source-badge${dataset?.classification === "SYNTHETIC" ? " is-synthetic" : ""}`}>
              {dataBadge}
            </span>
            <span className="maq-source-badge">
              <bdi dir="ltr">{closedBarCount.toLocaleString("en-US")}</bdi> کندل بسته
            </span>
            <span className="maq-source-badge">{qualityReport.isStale ? "تاریخی / غیرزنده" : "هم‌گام با منبع"}</span>
          </div>
        </header>

        <div className={`maq-hero-cockpit${showDock ? "" : " is-dock-collapsed"}`}>
        <section className="maq-chart-panel" aria-labelledby="maq-chart-title">
          <div className="maq-chart-panel-header">
            <div className="maq-chart-title-group">
              <div className="maq-chart-title-line">
                <span
                  className={`maq-live-indicator${isLoadingBars ? " is-loading" : bars.length ? " is-connected" : " is-offline"}`}
                  aria-hidden="true"
                />
                <h2 id="maq-chart-title">نمودار اصلی بازار</h2>
                <bdi className="maq-symbol-chip" dir="ltr">
                  {symbol} · {displayTimeframe(dataset?.timeframe)}
                </bdi>
                <span className={`maq-source-badge${dataset?.classification === "SYNTHETIC" ? " is-synthetic" : ""}`}>
                  {dataBadge}
                </span>
              </div>
              <p>نمودار OHLC تعاملی · ساختار تاییدشده، نواحی ICT، پروفایل حجم و سطوح کلیدی انتخابی</p>
            </div>
            <div className="maq-chart-actions">
              <label className="maq-chart-style-control">
                <span>نوع نمودار</span>
                <select
                  aria-label="نوع نمایش نمودار"
                  value={analysisChartStyle}
                  onChange={(event) => setAnalysisChartStyle(event.target.value as ChartStyleKind)}
                >
                  <option value="candles">Candles</option>
                  <option value="hollow">Hollow</option>
                  <option value="heikin-ashi">Heikin-Ashi</option>
                  <option value="line">Line</option>
                  <option value="area">Area</option>
                </select>
              </label>
              {hasMoreBars ? (
                <button
                  type="button"
                  className="maq-secondary-action"
                  onClick={onLoadOlderHistory}
                  disabled={isLoadingOlderBars || isLoadingBars}
                >
                  {isLoadingOlderBars ? "در حال دریافت…" : "دریافت تاریخچهٔ قدیمی‌تر"}
                </button>
              ) : null}
              <button
                type="button"
                className="maq-secondary-action"
                onClick={() => {
                  setChartHeight(492);
                  setChartWidthPercent(100);
                }}
                title="بازگردانی ابعاد پیش‌فرض نمودار"
              >
                بازنشانی اندازه
              </button>
              <span className="maq-chart-size-label" dir="ltr">
                {Math.round(chartWidthPercent)}% · {Math.round(chartHeight)}px
              </span>
            </div>
          </div>

          <div className="maq-price-strip" aria-label="آخرین اطلاعات قیمت">
            <div className="maq-last-price">
              <span>{crosshairBar ? "قیمت نشانگر" : "آخرین قیمت"}</span>
              <strong dir="ltr">{fmt(chartLastClose, priceDecimals)}</strong>
              <b className={chartChange == null ? "is-muted" : chartChange >= 0 ? "is-green" : "is-red"} dir="ltr">
                {chartChange == null
                  ? "—"
                  : `${chartChange >= 0 ? "+" : ""}${fmt(chartChange, priceDecimals)} (${chartChangePct == null ? "—" : `${chartChangePct >= 0 ? "+" : ""}${fmt(chartChangePct, 2)}%`})`}
              </b>
            </div>
            <div className="maq-ohlc-strip" aria-label="Open high low close">
              <span>
                O <bdi dir="ltr">{fmt(n(displayedChartBar?.open), priceDecimals)}</bdi>
              </span>
              <span>
                H <bdi dir="ltr">{fmt(n(displayedChartBar?.high), priceDecimals)}</bdi>
              </span>
              <span>
                L <bdi dir="ltr">{fmt(n(displayedChartBar?.low), priceDecimals)}</bdi>
              </span>
              <span>
                C <bdi dir="ltr">{fmt(n(displayedChartBar?.close), priceDecimals)}</bdi>
              </span>
            </div>
            <div className="maq-chart-provenance">
              <span>{volumeSourceLabel}</span>
              <span>
                {closedBarCount.toLocaleString("en-US")} closed / {bars.length.toLocaleString("en-US")} loaded
              </span>
              <span>
                {displayedBarTime && Number.isFinite(displayedBarTime.getTime())
                  ? `${displayedBarTime.toISOString().replace("T", " ").slice(0, 19)} UTC`
                  : "زمان کندل نامشخص"}
              </span>
            </div>
          </div>

          <ChartOverlayBar
            selectedOverlayKeys={selectedOverlayKeys}
            onToggleIndicator={toggleOverlayIndicator}
            layerFlags={marketChartLayers}
            onToggleLayer={toggleLayerFlag}
            showSessionsOverlay={showSessionsOverlay}
            onToggleSessionsOverlay={() => setShowSessionsOverlay((prev) => !prev)}
            showTradingMarkers={showTradingMarkers}
            onToggleTradingMarkers={() => setShowTradingMarkers((prev) => !prev)}
            volumeAvailable={volumeSource !== null}
            selectedLevel={activeSelectedLevel}
            onClearSelectedLevel={() => setSelectedLevel(null)}
            priceDecimals={priceDecimals}
          />

          {isLoadingBars && bars.length === 0 ? (
            <div className="maq-chart-state" role="status">
              <span className="maq-loading-ring" />
              <strong>در حال دریافت داده‌های نمودار</strong>
              <small>در انتظار پاسخ سرویس Market Data…</small>
            </div>
          ) : bars.length > 0 ? (
            <div className="maq-chart-width-container">
              <div
                className="chart-shell maq-chart-shell"
                style={{ height: `${chartHeight}px`, width: `${chartWidthPercent}%`, minWidth: 0, maxWidth: "100%", marginInline: "auto" }}
              >
                <MarketChart
                  bars={bars}
                  structureBars={confirmedBars}
                  volumeSource={volumeSource}
                  ariaLabel={`${symbol} ${displayTimeframe(dataset?.timeframe)} interactive OHLC chart with volume and market structure overlays`}
                  hasMoreHistory={hasMoreBars}
                  isLoadingOlderHistory={isLoadingOlderBars}
                  onLoadOlderHistory={onLoadOlderHistory}
                  indicators={chartIndicators}
                  indicatorConfigs={indicatorConfigs}
                  signalMarkers={showTradingMarkers ? signalMarkers : []}
                  trades={showTradingMarkers ? trades : []}
                  eventMarkers={selectedChartOverlay.eventMarkers}
                  priceAlerts={selectedChartOverlay.alerts}
                  height={chartHeight}
                  widthPercent={chartWidthPercent}
                  onHeightChange={setChartHeight}
                  onWidthChange={setChartWidthPercent}
                  chartStyle={analysisChartStyle}
                  activeLayerFlags={marketChartLayers}
                  showSessions={showSessionsOverlay}
                  onCrosshairBar={setCrosshairBar}
                />
              </div>
            </div>
          ) : (
            <div className="maq-chart-state" role="status">
              <MaIcon name="chart" size={28} />
              <strong>داده‌ای برای رسم نمودار وجود ندارد</strong>
              <small>از تنظیمات صفحه یک Dataset معتبر انتخاب کنید یا ابتدا داده‌های بازار را بارگذاری کنید. هیچ کندل نمونه‌ای به‌جای دادهٔ واقعی ساخته نمی‌شود.</small>
            </div>
          )}

          <div className="maq-chart-footnote">
            <span>
              <b>منبع حجم:</b> {volumeSourceLabel}
            </span>
            <span>
              <b>وضعیت کندل:</b>{" "}
              {unknownCloseCount
                ? `${unknownCloseCount.toLocaleString("en-US")} کندل با وضعیت بسته‌شدن نامشخص؛ در محاسبات تحلیل وارد نشده‌اند.`
                : "محاسبات فقط بر اساس کندل‌های تأییدشده انجام می‌شود."}
            </span>
            <span>
              <b>لایه‌ها:</b> Market Structure · ICT Zones · Volume Profile · Key Levels
            </span>
          </div>
        </section>

        {showDock ? (
          <ChartInspectorDock
            structureIct={structureIct}
            regime={regime}
            keyLevels={keyLevels}
            selectedLevelId={activeSelectedLevel?.id ?? null}
            onSelectLevel={setSelectedLevel}
            concepts={concepts}
            onToggleConcept={toggleConcept}
            priceDecimals={priceDecimals}
            chartStyle={analysisChartStyle}
            onChartStyleChange={setAnalysisChartStyle}
            chartHeight={chartHeight}
            onChartHeightChange={setChartHeight}
            showProvenance={showProvenance}
            onToggleProvenance={() => setShowProvenance((prev) => !prev)}
          />
        ) : null}
        </div>

        <VisualInsightsStrip
          candles={currentCandles}
          structureIct={structureIct}
          visual={visualStrip}
          priceDecimals={priceDecimals}
          onFocusSection={(tab) => selectAnalysisTab(tab)}
        />

        <div className="ma-kpi-grid" aria-label="Market overview metrics">
          <article className="ma-card ma-bias-card" id="ma-kpi-bias">
            <div className="ma-card-label">
              <span className="ma-label-icon is-gold">
                <MaIcon name="shield" size={13} />
              </span>
              سوگیری بازار
            </div>
            <div className="ma-bias-content">
              <div className={`ma-bull-icon ${biasIconTone}`}>
                {analytics?.bias === "Bullish" ? (
                  <BullHeadIcon />
                ) : (
                  <MaIcon
                    name={analytics?.bias === "Bearish" ? "arrow-down" : analytics?.bias === "Consolidation" ? "wave" : "chart"}
                    size={32}
                  />
                )}
              </div>
              <div className="ma-bias-copy">
                <strong className={analytics?.bias === "Bearish" ? "is-red" : analytics?.bias === "Consolidation" ? "is-cyan" : "is-green"}>
                  {analytics?.bias ?? "Unavailable"}
                </strong>
                <small title="Normalized EMA spread divided by ATR. This is an indicator-strength proxy, not a calibrated probability.">
                  {analytics ? `Strength: ${analytics.strength == null ? "—" : `${fmt(analytics.strength, 0)}%`}` : "Select a dataset to calculate bias"}
                </small>
              </div>
              <Sparkline values={analytics?.trendSpark ?? []} tone={analytics?.bias === "Bearish" ? "red" : "green"} fill />
            </div>
          </article>

          <article className="ma-card ma-trend-card">
            <div className="ma-card-label">
              <span className="ma-label-icon">
                <MaIcon name="trend" size={13} />
              </span>
              قدرت روند
            </div>
            <div className="ma-trend-content">
              <Donut value={analytics?.strength ?? null} size={78} />
              <div className="ma-trend-legend">
                <span>
                  <i className="is-green" />
                  روند <b>{analytics?.strength == null ? "—" : `${fmt(analytics.strength, 0)}%`}</b>
                </span>
                <span>
                  <i className="is-blue" />
                  شتاب <b>{analytics?.momentumShare == null ? "—" : `${fmt(analytics.momentumShare, 0)}%`}</b>
                </span>
                <span>
                  <i className="is-gold" />
                  حجم <b>{analytics?.relativeVolume == null ? "—" : `${fmt(analytics.relativeVolume, 0)}%`}</b>
                </span>
              </div>
            </div>
            {showProvenance ? (
              <small className="ma-source-note">Trend = EMA spread / ATR; momentum = rising-bar share; volume = latest / median bar volume.</small>
            ) : null}
          </article>

          <article className="ma-card ma-volatility-card" id="ma-kpi-volatility">
            <div className="ma-card-label">
              <span className="ma-label-icon">
                <MaIcon name="wave" size={13} />
              </span>
              رژیم نوسان
            </div>
            <div className="ma-kpi-icon-row">
              <span className="ma-metric-orb is-blue">
                <MaIcon name="wave" size={31} />
              </span>
              <div className="ma-kpi-main">
                <strong className={volatilityTone}>{volatilityRegime}</strong>
                <small title="14-period Average True Range">
                  ATR ({displayTimeframe(dataset?.timeframe)}): <b>{fmt(analytics?.currentAtr, priceDecimals)}</b>
                </small>
              </div>
            </div>
            {showProvenance ? <small className="ma-source-note">Relative to median ATR over the latest 80 bars.</small> : null}
          </article>

          <article className="ma-card ma-liquidity-card" id="ma-kpi-liquidity">
            <div className="ma-card-label">
              <span className="ma-label-icon">
                <MaIcon name="drop" size={13} />
              </span>
              وضعیت نقدینگی
            </div>
            <div className="ma-kpi-icon-row">
              <span className="ma-metric-orb is-blue">
                <MaIcon name="drop" size={31} />
              </span>
              <div className="ma-kpi-main">
                <strong className={analytics?.volumesAvailable ? "is-green" : "is-muted"}>
                  {analytics?.volumesAvailable ? "فقط حجم کندلی" : "ناموجود"}
                </strong>
                <small>
                  عمق: <b>متصل نیست</b>
                </small>
              </div>
              <Sparkline values={analytics?.volumeSpark ?? []} />
            </div>
            {showProvenance ? <small className="ma-source-note">Bar volume is not Level‑2 order-book depth.</small> : null}
          </article>

          <article className="ma-card ma-correlation-card" id="ma-kpi-correlation">
            <div className="ma-card-label">
              <span className="ma-label-icon is-cyan">
                <MaIcon name="link" size={13} />
              </span>
              همبستگی (DXY)
            </div>
            <div className="ma-corr-kpi">
              <MaIcon name="link" size={31} />
              <strong>{correlations.XAUUSD?.DXY == null ? "—" : fmt(correlations.XAUUSD.DXY, 2)}</strong>
              <Sparkline values={(crossBars.DXY ?? []).slice(-24).map((bar) => bar.close)} tone="blue" />
            </div>
            <small className="ma-kpi-subtitle">
              {correlations.XAUUSD?.DXY == null
                ? crossLoading
                  ? "در حال محاسبه از دیتاست‌های موجود…"
                  : "دیتاست هم‌بازه DXY در دسترس نیست"
                : correlationStrengthLabel(correlations.XAUUSD.DXY)}
            </small>
          </article>
        </div>

        <div className="ma-main-grid">
          <article className="ma-card ma-timeframe-card" id="ma-timeframes">
            <CardHeader title="Multi-Timeframe Analysis" action={undefined} />
            <div className="ma-card-header-controls">
              <div className="ma-timeframe-pills" role="group" aria-label="Select market timeframe">
                {TIMEFRAMES.map((item) => (
                  <button
                    type="button"
                    key={item.key}
                    aria-pressed={activeTf === item.key}
                    className={activeTf === item.key ? "is-active" : ""}
                    onClick={() => switchTimeframe(item.key)}
                    disabled={!timeframeDatasets[item.key]}
                    title={timeframeDatasets[item.key] ? `Open ${item.label} dataset` : `${item.label} dataset unavailable`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button className="ma-icon-action" type="button" onClick={() => selectAnalysisTab("Trend Analysis")} aria-label="Focus multi-timeframe analysis">
                <MaIcon name="expand" size={14} />
              </button>
            </div>
            <div className="ma-timeframe-columns">
              {TIMEFRAMES.map((timeframe) => {
                const candles = timeframeDatasets[timeframe.key]?.id === dataset?.id ? currentCandles : tfBars[timeframe.key] ?? [];
                const last = candles[candles.length - 1];
                const fast = ema(candles.map((bar) => bar.close), 9);
                const slow = ema(candles.map((bar) => bar.close), 21);
                const atr = candles.length ? atrSeries(candles).at(-1) : null;
                const direction =
                  fast == null || slow == null
                    ? "Unavailable"
                    : Math.abs(fast - slow) < (atr ?? 0) * 0.08
                      ? "Consolidation"
                      : fast > slow
                        ? "Uptrend"
                        : "Short-term Bearish";
                const directionClass =
                  direction === "Uptrend"
                    ? "is-green"
                    : direction === "Consolidation"
                      ? "is-cyan"
                      : direction === "Short-term Bearish"
                        ? "is-red"
                        : "is-muted";
                const keyLevel = last?.close;
                return (
                  <section className={`ma-timeframe-column${activeTf === timeframe.key ? " is-selected" : ""}`} key={timeframe.key}>
                    <h3>{timeframe.title}</h3>
                    <strong className={`ma-structure-state ${directionClass}`}>
                      <MaIcon
                        name={
                          direction === "Uptrend"
                            ? "arrow-up"
                            : direction === "Consolidation"
                              ? "arrows"
                              : direction === "Short-term Bearish"
                                ? "arrow-down"
                                : "chart"
                        }
                        size={17}
                      />
                      {direction}
                    </strong>
                    <p>
                      {timeframe.key === "M15"
                        ? `Range: ${
                            candles.length
                              ? `${fmt(Math.min(...candles.slice(-24).map((bar) => bar.low)), priceDecimals)} – ${fmt(
                                  Math.max(...candles.slice(-24).map((bar) => bar.high)),
                                  priceDecimals,
                                )}`
                              : "—"
                          }`
                        : `Key Level: ${fmt(keyLevel, priceDecimals)}`}
                    </p>
                    <MiniCandles candles={candles} label={timeframe.label} />
                    {showProvenance ? (
                      <small className="ma-timeframe-source">
                        {timeframeDatasets[timeframe.key]
                          ? `${timeframeDatasets[timeframe.key]?.symbol} · ${displayTimeframe(timeframeDatasets[timeframe.key]?.timeframe)}`
                          : "No matching timeframe dataset"}
                      </small>
                    ) : null}
                  </section>
                );
              })}
            </div>
          </article>

          <article className="ma-card ma-profile-card" id="ma-profile">
            <CardHeader title="Market Profile & Volume Profile" />
            <button className="ma-icon-action ma-profile-expand" type="button" onClick={() => selectAnalysisTab("Key Levels")} aria-label="Focus Market Profile">
              <MaIcon name="expand" size={14} />
            </button>
            <div className="ma-profile-tabs" role="group" aria-label="Profile calculation mode">
              {[
                { id: "profile", label: "Profile" },
                { id: "vp", label: "VP" },
                { id: "tpo", label: "TPO" },
              ].map((item) => (
                <button
                  type="button"
                  aria-pressed={profileMode === item.id}
                  className={profileMode === item.id ? "is-active" : ""}
                  key={item.id}
                  onClick={() => setProfileMode(item.id as typeof profileMode)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="ma-profile-visual">
              <div className="ma-profile-bars">
                {profileHasData ? (
                  [...profileBins].reverse().map((bin, index) => {
                    const width = maxProfile > 0 ? (bin.volume / maxProfile) * 100 : 0;
                    const isPoc = levels && profileBinStep > 0 && Math.abs(bin.price - levels.poc) <= profileBinStep / 2;
                    return (
                      <i
                        key={`${bin.index}-${index}`}
                        className={isPoc ? "is-poc" : ""}
                        style={{ width: `${Math.max(2, width)}%` }}
                        title={`${fmt(bin.price, priceDecimals)} · ${fmtCompact(bin.volume)}`}
                      />
                    );
                  })
                ) : (
                  <div className="ma-profile-empty">{profileMode === "vp" ? "Volume-at-price data unavailable" : "Profile data unavailable"}</div>
                )}
              </div>
              <div className="ma-profile-axis">
                {Array.from({ length: 7 }, (_, index) => {
                  const value = profileRange ? profileRange.max - ((profileRange.max - profileRange.min) * index) / 6 : null;
                  return <span key={index}>{fmt(value, priceDecimals)}</span>;
                })}
              </div>
              {levels ? (
                <>
                  <div className="ma-profile-level is-vah" style={{ top: profileTop(levels.vah) }}>
                    <span>VAH: {fmt(levels.vah, priceDecimals)}</span>
                  </div>
                  <div className="ma-profile-level is-poc" style={{ top: profileTop(levels.poc) }}>
                    <span>POC: {fmt(levels.poc, priceDecimals)}</span>
                  </div>
                  <div className="ma-profile-level is-val" style={{ top: profileTop(levels.val) }}>
                    <span>VAL: {fmt(levels.val, priceDecimals)}</span>
                  </div>
                </>
              ) : null}
            </div>
            <div className="ma-profile-footer">
              <span>{useTpoProfile ? "TPO · OHLC range allocation" : `Volume-at-price · ${analytics?.volumeSource ?? "UNAVAILABLE"} · OHLC allocation proxy`}</span>
              <span>
                {levels ? `${profileMode.toUpperCase()} · ${fmtCompact(levels.total)} units · ${vpEngineResult.shapeLabel}` : "No profile levels"}
              </span>
            </div>
          </article>

          <article className="ma-card ma-insights-card" id="ma-insights">
            <CardHeader title="Key Insights" icon="lightbulb" action="View Details" onAction={() => selectAnalysisTab("Key Levels")} />
            <div className="ma-insight-list">
              <div className="ma-insight-item">
                <span className={`ma-insight-icon ${closeVsPoc == null ? "is-blue" : closeVsPoc ? "is-green" : "is-orange"}`}>
                  <MaIcon name={closeVsPoc == null ? "info" : closeVsPoc ? "check" : "warning"} size={18} />
                </span>
                <div>
                  <strong>
                    {closeVsPoc == null
                      ? "POC level unavailable"
                      : closeVsPoc
                        ? `Price above ${useTpoProfile ? "TPO POC" : "Volume POC proxy"}`
                        : `Price below ${useTpoProfile ? "TPO POC" : "Volume POC proxy"}`}
                  </strong>
                  <small>{levels ? `Last close ${fmt(lastClose, priceDecimals)} · POC ${fmt(levels.poc, priceDecimals)}` : "A valid profile is required to evaluate POC."}</small>
                </div>
              </div>
              <div className="ma-insight-item">
                <span className={`ma-insight-icon ${insideValueArea == null ? "is-blue" : insideValueArea ? "is-green" : "is-orange"}`}>
                  <MaIcon name={insideValueArea == null ? "info" : insideValueArea ? "check" : "warning"} size={18} />
                </span>
                <div>
                  <strong>
                    {insideValueArea == null
                      ? "Value Area unavailable"
                      : insideValueArea
                        ? "Price inside Value Area"
                        : lastClose != null && levels && lastClose > levels.vah
                          ? "Price above Value Area"
                          : "Price below Value Area"}
                  </strong>
                  <small>{levels ? `VAL ${fmt(levels.val, priceDecimals)} · VAH ${fmt(levels.vah, priceDecimals)}` : "A valid profile is required to calculate VAH / VAL."}</small>
                </div>
              </div>
              <div className="ma-insight-item">
                <span className="ma-insight-icon is-blue">
                  <MaIcon name="info" size={18} />
                </span>
                <div>
                  <strong
                    title={
                      analytics?.fvg
                        ? `Detected ${new Date(analytics.fvg.time).toISOString().replace("T", " ").slice(0, 16)} UTC`
                        : "No unmitigated three-candle gap found in the recent data window"
                    }
                  >
                    {analytics?.fvg ? `${analytics.fvg.mitigation === "partial" ? "Partially mitigated" : "Unmitigated"} FVG` : "No active FVG detected"}
                  </strong>
                  <small>
                    {analytics?.fvg
                      ? `${analytics.fvg.direction === "bullish" ? "Bullish" : "Bearish"} · ${fmt(analytics.fvg.lower, priceDecimals)} – ${fmt(
                          analytics.fvg.upper,
                          priceDecimals,
                        )}`
                      : "Three-candle gap check · latest 40 closed bars; fully mitigated zones excluded."}
                  </small>
                </div>
              </div>
              <div className="ma-insight-item">
                <span className="ma-insight-icon is-purple">
                  <MaIcon name="star" size={18} />
                </span>
                <div>
                  <strong>{sentimentTone === "unavailable" ? "Market sentiment unavailable" : `Market sentiment ${sentimentTone}`}</strong>
                  <small>
                    {sentiment == null
                      ? "Volume/candle data is not available."
                      : `${fmt(sentiment, 0)}% bullish · ${analytics?.volumesAvailable ? "volume-weighted proxy" : "equal-weight count proxy"}`}
                  </small>
                </div>
              </div>
              <div className="ma-insight-item">
                <span className="ma-insight-icon is-blue">
                  <MaIcon name="chart" size={18} />
                </span>
                <div>
                  <strong>{signalMarkers.length ? `${signalMarkers.length} strategy signal markers loaded` : "No strategy signal markers"}</strong>
                  <small>
                    {signalMarkers.length
                      ? "Markers are linked to the active dataset and current strategy version."
                      : "No matching signal calculation is loaded for this dataset and strategy. This is not a NO_SIGNAL engine decision."}
                  </small>
                </div>
              </div>
            </div>
          </article>
        </div>

        <div className="maq-deep-grid">
          <MarketRegimeCard regime={regime} priceDecimals={priceDecimals} />
          <MarketIntelligencePanel brief={intelligenceBrief} />
        </div>

        <KeyLevelsPanel
          levels={keyLevels}
          selectedLevelId={activeSelectedLevel?.id ?? null}
          onSelectLevel={setSelectedLevel}
          priceDecimals={priceDecimals}
          focusHighlight={activeTab === "Key Levels"}
        />

        <MarketStructureIctPanel
          structureIct={structureIct}
          priceDecimals={priceDecimals}
          focusHighlight={activeTab === "Market Structure"}
        />

        <div className="ma-secondary-grid">
          <article className="ma-card ma-orderflow-card" id="ma-orderflow">
            <CardHeader title="Order Flow Analysis" />
            <div className="ma-card-header-controls ma-orderflow-controls">
              <div className="ma-segment-tabs" role="group" aria-label="Order flow view">
                {[
                  { id: "delta", label: "Delta" },
                  { id: "cvd", label: "CVD" },
                  { id: "footprint", label: "Footprint" },
                  { id: "imbalance", label: "Imbalance" },
                ].map((item) => (
                  <button
                    type="button"
                    aria-pressed={orderFlowMode === item.id}
                    className={orderFlowMode === item.id ? "is-active" : ""}
                    key={item.id}
                    onClick={() => setOrderFlowMode(item.id as typeof orderFlowMode)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <select
                className="ma-select-like"
                aria-label="Order flow timeframe"
                value={dataset?.id ?? ""}
                disabled={symbolDatasets.length < 2}
                onChange={(event) => onSelectDataset(event.target.value)}
              >
                {symbolDatasets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {displayTimeframe(item.timeframe)}
                  </option>
                ))}
              </select>
            </div>
            {orderFlowMode === "footprint" || orderFlowMode === "imbalance" ? (
              <div className="ma-orderflow-unavailable">
                <MaIcon name="layers" size={23} />
                <strong>{orderFlowMode === "footprint" ? "Footprint data unavailable" : "Bid/Ask imbalance unavailable"}</strong>
                <span>این Dataset فقط OHLC و حجم تجمیعی دارد؛ Tick Bid/Ask یا Level‑2 برای محاسبه‌ی Footprint و Imbalance متصل نیست.</span>
              </div>
            ) : (
              <div className="ma-orderflow-metrics">
                <div className="ma-flow-metric">
                  <span>{orderFlowMode === "delta" ? "Signed Delta Proxy · 14 Bars" : "Cumulative Delta Proxy · Full Window"}</span>
                  <strong className={((orderFlowMode === "delta" ? analytics?.deltaWindow : analytics?.cumulativeDelta) ?? 0) >= 0 ? "is-green" : "is-red"}>
                    {fmtCompact(orderFlowMode === "delta" ? analytics?.deltaWindow : analytics?.cumulativeDelta)}
                  </strong>
                  <small>{analytics?.volumesAvailable ? `${fmt(analytics.deltaWindowShare, 0)}% net directional share` : "Equal-weight candle-count proxy"}</small>
                  <Sparkline values={orderFlowMode === "delta" ? analytics?.directionalFlow.slice(-14) ?? [] : analytics?.cumulativeDeltaSeries ?? []} fill />
                </div>
                <div className="ma-flow-metric">
                  <span>{orderFlowMode === "delta" ? "Cumulative Delta Proxy · Full Window" : "14-bar CVD Change"}</span>
                  <strong className={((orderFlowMode === "delta" ? analytics?.cumulativeDelta : analytics?.deltaWindow) ?? 0) >= 0 ? "is-green" : "is-red"}>
                    {fmtCompact(orderFlowMode === "delta" ? analytics?.cumulativeDelta : analytics?.deltaWindow)}
                  </strong>
                  <small>Last {Math.min(80, currentCandles.length)} closed bars · signed candle proxy</small>
                  <Sparkline values={analytics?.cumulativeDeltaSeries.slice(-28) ?? []} fill />
                </div>
                <div className="ma-flow-metric ma-flow-donut">
                  <span>Up / Down Volume Proxy*</span>
                  <Donut value={analytics?.buySellShare ?? null} size={69} color="#10B981" label="buy volume proxy" />
                  <small>
                    {analytics?.buySellShare == null
                      ? "Unavailable"
                      : `${fmt(analytics.buySellShare, 0)}% up · ${fmt(100 - analytics.buySellShare, 0)}% down · ${analytics.volumesAvailable ? "bar volume" : "bar count"}`}
                  </small>
                </div>
              </div>
            )}
            <div className="ma-method-note">
              ESTIMATED · جهت کندل و حجم تجمیعی، Delta/CVD واقعی مبتنی بر Bid/Ask نیستند. Footprint و Imbalance تا زمان اتصال Tick Bid/Ask یا Level‑2 غیرفعال می‌مانند.
            </div>
          </article>

          <article className="ma-card ma-correlation-matrix-card" id="ma-correlation">
            <CardHeader title="Correlation Matrix" action="See All" onAction={() => selectAnalysisTab("Correlation")} />
            <div className="ma-correlation-table-wrap">
              <table className="ma-correlation-table">
                <thead>
                  <tr>
                    <th />
                    {CORRELATION_ASSETS.map((asset) => (
                      <th key={asset.key}>{asset.key === "SP500" ? "S&P 500" : asset.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CORRELATION_ASSETS.map((row) => (
                    <tr key={row.key}>
                      <th>{row.key === "SP500" ? "S&P 500" : row.label}</th>
                      {CORRELATION_ASSETS.map((column) => {
                        const value = correlations[row.key]?.[column.key] ?? null;
                        const tone = value == null ? "is-empty" : value > 0.2 ? "is-positive" : value < -0.2 ? "is-negative" : "is-neutral";
                        return (
                          <td key={column.key} className={tone}>
                            {value == null ? "—" : fmt(value, 2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {showProvenance ? (
              <small className="ma-source-note">
                Pearson correlation of aligned close-to-close returns · {crossLoading ? "loading" : displayTimeframe(dataset?.timeframe)}
              </small>
            ) : null}
          </article>

          <article className="ma-card ma-sentiment-card" id="ma-sentiment">
            <CardHeader title="Sentiment Analysis" />
            <HalfGauge value={sentiment} label={analytics?.volumesAvailable ? "Volume-weighted candle proxy" : "Equal-weight candle-count proxy"} />
            <div className="ma-sentiment-legend">
              <span>
                <i className="is-green" />
                صعودی <b>{analytics?.bullishShare == null ? "—" : `${fmt(analytics.bullishShare, 0)}%`}</b>
              </span>
              <span>
                <i className="is-neutral" />
                خنثی <b>{analytics?.neutralShare == null ? "—" : `${fmt(analytics.neutralShare, 0)}%`}</b>
              </span>
              <span>
                <i className="is-red" />
                نزولی <b>{analytics?.bearishShare == null ? "—" : `${fmt(analytics.bearishShare, 0)}%`}</b>
              </span>
              <Sparkline values={analytics?.trendSpark ?? []} />
            </div>
            {showProvenance ? <small className="ma-method-note">Candle-direction volume share; not an exchange-wide sentiment feed.</small> : null}
          </article>

          <article className="ma-card ma-calendar-card" id="ma-calendar">
            <CardHeader
              title="تقویم اقتصادی"
              action="See All"
              onAction={() => window.open("https://www.forexfactory.com/calendar", "_blank", "noopener,noreferrer")}
            />
            <div className="ma-calendar-empty">
              <span className="ma-calendar-icon">
                <MaIcon name="calendar" size={20} />
              </span>
              <strong>خوراک رویدادهای دارای مجوز متصل نیست</strong>
              <p>رویدادهای نمونه یا زمان‌بندی تأییدنشده نمایش داده نمی‌شود. تقویم منبع رسمی را باز کنید.</p>
              <a href="https://www.forexfactory.com/calendar" target="_blank" rel="noreferrer">
                باز کردن Forex Factory <MaIcon name="external" size={12} />
              </a>
            </div>
            {showProvenance ? <small className="ma-source-note">External calendar is not scraped or republished by this application.</small> : null}
          </article>
        </div>

        <div className="ma-performance-grid">
          <article className="ma-card ma-performance-card" id="ma-performance">
            <div className="ma-performance-heading">
              <CardHeader title="عملکرد استراتژی" />
              <span className="ma-performance-scope">مجموعه‌داده انتخاب‌شده · آخرین اجرای ذخیره‌شده</span>
            </div>
            <div className="ma-performance-columns">
              <div className="ma-performance-total">
                <span>سود و زیان کل</span>
                <strong className={totalReturn == null ? "is-muted" : totalReturn >= 0 ? "is-green" : "is-red"}>
                  {totalReturn == null ? "—" : `${totalReturn >= 0 ? "+" : ""}${fmt(totalReturn, 2)}%`}
                </strong>
                <b className={netPnl == null ? "is-muted" : netPnl >= 0 ? "is-green" : "is-red"}>
                  {netPnl == null ? "No saved run" : `${netPnl >= 0 ? "+" : ""}${fmt(netPnl, 2)} ${String(performanceMetrics?.quote_currency ?? "")}`}
                </b>
                <Sparkline values={performanceEquity.map((point) => Number(point.equity))} fill />
              </div>
              <div className="ma-performance-metric">
                <span>نرخ برد</span>
                <Donut value={winRate} size={65} />
              </div>
              <div className="ma-performance-metric">
                <span>ضریب سود</span>
                <strong>{fmt(profitFactor, 2)}</strong>
              </div>
              <div className="ma-performance-metric">
                <span>حداکثر افت سرمایه</span>
                <strong className="is-red">{maxDrawdown == null ? "—" : `-${fmt(Math.abs(maxDrawdown), 2)}%`}</strong>
              </div>
              <div className="ma-performance-metric">
                <span>تعداد معاملات</span>
                <strong>{tradeCount == null ? "—" : tradeCount.toLocaleString("en-US")}</strong>
              </div>
            </div>
            {showProvenance ? (
              <small className="ma-source-note">
                {selectedPerformanceRun ? `Saved run: ${selectedPerformanceRun.strategy_name} · ${selectedPerformanceRun.engine_version}` : "No saved backtest run for this Dataset."}
              </small>
            ) : null}
          </article>

          <article className="ma-card ma-top-strategies-card" id="ma-top-strategies">
            <CardHeader title="Top Strategies" action="See All" onAction={() => setShowAllStrategies(true)} />
            <div className="ma-top-strategy-list">
              {topStrategies.length ? (
                topStrategies.slice(0, 3).map((run, index) => {
                  const value = n(run.metrics.total_return_pct as string | number | null | undefined);
                  const strategyEquity = sortedBacktests
                    .filter((item) => item.dataset_id === dataset?.id && item.strategy_name === run.strategy_name)
                    .slice(0, 12)
                    .reverse()
                    .map((item) => n(item.metrics.total_return_pct as string | number | null | undefined))
                    .filter((point): point is number => point != null);
                  return (
                    <div className="ma-top-strategy" key={run.id}>
                      <span className={`ma-strategy-icon is-${index}`}>
                        <MaIcon name={strategyIcon(run.strategy_name)} size={12} />
                      </span>
                      <strong>{run.strategy_name}</strong>
                      <b className={value == null ? "is-muted" : value >= 0 ? "is-green" : "is-red"}>
                        {value == null ? "—" : `${value >= 0 ? "+" : ""}${fmt(value, 2)}%`}
                      </b>
                      <Sparkline values={strategyEquity} title="Recorded backtest return history for this strategy on the selected dataset" />
                    </div>
                  );
                })
              ) : (
                <div className="ma-strategies-empty">
                  {dataset ? "هیچ اجرای بک‌تست ذخیره‌شده‌ای برای این مجموعه‌داده وجود ندارد." : "برای مقایسه استراتژی‌های ذخیره‌شده یک مجموعه‌داده انتخاب کنید."}
                </div>
              )}
            </div>
          </article>
        </div>

        <div className="maq-bottom-workbench-grid">
          <article className="ma-card maq-runs-table-card" id="ma-strategy-runs" aria-labelledby="maq-runs-title">
            <div className="ma-card-header">
              <h2 id="maq-runs-title">
                <span className="ma-card-icon">
                  <MaIcon name="chart" size={14} />
                </span>
                جدول عملکرد اجراهای استراتژی (Strategy Setup &amp; Runs)
              </h2>
              <button type="button" onClick={() => setShowAllStrategies(true)}>
                مشاهده همه ({topStrategies.length})
              </button>
            </div>
            {topStrategies.length ? (
              <div className="maq-table-scroll">
                <table className="maq-levels-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>نماد</th>
                      <th>استراتژی / ستاپ</th>
                      <th>بازه</th>
                      <th>بازده کل</th>
                      <th>حداکثر افت</th>
                      <th>ضریب سود</th>
                      <th>معاملات</th>
                      <th>نسخه موتور</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topStrategies.slice(0, 6).map((run, idx) => {
                      const runMetrics = run.metrics as Record<string, unknown> | undefined;
                      const ret = n(runMetrics?.total_return_pct as string | number | null | undefined);
                      const dd = n(runMetrics?.max_drawdown_pct as string | number | null | undefined);
                      const pf = n(runMetrics?.profit_factor_net as string | number | null | undefined);
                      return (
                        <tr key={run.id}>
                          <td className="is-num">{idx + 1}</td>
                          <td dir="ltr">{symbol}</td>
                          <td>
                            <strong>{run.strategy_name}</strong>
                          </td>
                          <td dir="ltr">{displayTimeframe(dataset?.timeframe)}</td>
                          <td className={`is-num ${ret == null ? "is-muted" : ret >= 0 ? "is-green" : "is-red"}`}>
                            <bdi dir="ltr">{ret == null ? "—" : `${ret >= 0 ? "+" : ""}${fmt(ret, 2)}%`}</bdi>
                          </td>
                          <td className="is-num is-red">
                            <bdi dir="ltr">{dd == null ? "—" : `-${fmt(Math.abs(dd), 2)}%`}</bdi>
                          </td>
                          <td className="is-num">
                            <bdi dir="ltr">{fmt(pf, 2)}</bdi>
                          </td>
                          <td className="is-num">
                            <bdi dir="ltr">{run.trade_count.toLocaleString("en-US")}</bdi>
                          </td>
                          <td>
                            <span className="maq-cap-status is-working" dir="ltr">{run.engine_version}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="maq-empty-block">
                هیچ اجرای بک‌تست ذخیره‌شده‌ای برای این مجموعه‌داده ثبت نشده است؛ ردیف نمونه‌ای ساخته نمی‌شود.
              </div>
            )}
          </article>

          <AnalysisJournalCard
            notes={journalNotes}
            symbol={symbol}
            timeframe={displayTimeframe(dataset?.timeframe)}
            currentPriceLabel={fmt(chartLastClose, priceDecimals)}
            regimeLabel={regime.titleEn}
            biasLabel={analytics?.bias ?? "Unavailable"}
            pocLabel={levels ? fmt(levels.poc, priceDecimals) : null}
            onSaveNote={handleSaveJournalNote}
            onDeleteNote={handleDeleteJournalNote}
          />
        </div>

        <DataProvenancePanel quality={qualityReport} capabilities={capabilityMatrix} />

        {!dataset ? (
          <div className="ma-no-dataset">
            <MaIcon name="chart" size={22} />
            <strong>مجموعه‌داده بازاری انتخاب نشده است</strong>
            <span>Import or select a valid Dataset to populate Market Analysis with measured values.</span>
          </div>
        ) : null}
      </div>

      {showAllStrategies ? (
        <>
          <button type="button" className="ma-dialog-backdrop" aria-label="Close all strategies" onClick={() => setShowAllStrategies(false)} />
          <section className="ma-strategy-dialog" role="dialog" aria-modal="true" aria-labelledby="ma-strategy-dialog-title">
            <header>
              <div>
                <h2 id="ma-strategy-dialog-title">عملکرد استراتژی‌های ذخیره‌شده</h2>
                <p>Sorted by recorded return · values from saved backtest runs</p>
              </div>
              <button type="button" onClick={() => setShowAllStrategies(false)} aria-label="Close strategy list">
                <MaIcon name="close" size={17} />
              </button>
            </header>
            <div className="ma-strategy-dialog-list">
              {topStrategies.length ? (
                topStrategies.map((run) => {
                  const value = n(run.metrics.total_return_pct as string | number | null | undefined);
                  const sourceDataset = datasets.find((item) => item.id === run.dataset_id);
                  return (
                    <div className="ma-strategy-dialog-row" key={run.id}>
                      <span>
                        <strong>{run.strategy_name}</strong>
                        <small>
                          {sourceDataset ? `${sourceDataset.symbol} · ${displayTimeframe(sourceDataset.timeframe)}` : "Dataset not available"} ·{" "}
                          {new Date(run.created_at).toLocaleDateString("en-US")}
                        </small>
                      </span>
                      <b className={value == null ? "is-muted" : value >= 0 ? "is-green" : "is-red"}>
                        {value == null ? "—" : `${value >= 0 ? "+" : ""}${fmt(value, 2)}%`}
                      </b>
                    </div>
                  );
                })
              ) : (
                <p className="ma-strategies-empty">
                  {dataset ? "هیچ اجرای بک‌تست ذخیره‌شده‌ای برای این مجموعه‌داده وجود ندارد." : "برای مقایسه استراتژی‌های ذخیره‌شده یک مجموعه‌داده انتخاب کنید."}
                </p>
              )}
            </div>
          </section>
        </>
      ) : null}
    </section>
  );
}
