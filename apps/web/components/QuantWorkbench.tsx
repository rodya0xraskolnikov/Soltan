"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { apiFetch, apiUrl, ApiError } from "@/lib/api";
import type {
  BacktestRun,
  BacktestRunListResponse,
  BacktestTrade,
  Dataset,
  DatasetListResponse,
  EquityCurveResponse,
  EquityPoint,
  MarketBar,
  MarketBarsResponse,
  MarketIndicators,
  Mt5SnapshotStatus,
  StrategySignalMarker,
  StrategySignals,
  LiveForwardSession,
  LiveForwardSessionList,
  LiveForwardTradeList,
  LiveQuote,
  InstrumentStatus,
  StrategySpec,
  StrategySpecOutput,
  StrategyValidation,
  SavedStrategyDefinition,
  SavedStrategyListResponse,
  SavedStrategyVersion,
  SavedStrategyVersionListResponse,
  SystemStatus,
  TradeListResponse,
} from "@/lib/types";
import { EquityCurveChart, MarketChart, type ChartDrawingAction, type ChartPriceAlert, type ChartStyleKind } from "@/components/MarketChart";
import { ForexFactoryCalendar } from "@/components/ForexFactoryCalendar";
import { TradingViewAdvancedChart } from "@/components/TradingViewAdvancedChart";
import { useAuthUser } from "@/components/AppAuthGate";
import { toLiveMarketBar } from "@/lib/market-data";
import { ExecutiveDashboard } from "@/components/terminal/ExecutiveDashboard";
import { TerminalSidebar } from "@/components/terminal/TerminalSidebar";
import { TerminalMarketHeader } from "@/components/terminal/TerminalMarketHeader";
import { TerminalIntelligenceRail } from "@/components/terminal/TerminalIntelligenceRail";
import { TerminalDataPanels } from "@/components/terminal/TerminalDataPanels";
import { ReferenceChartToolbar } from "@/components/terminal/ReferenceChartToolbar";
import {
  buildComparisonSeries,
  buildPreviewBars,
  computeLocalIndicators,
  DEFAULT_INDICATOR_CONFIGS,
  type ComparisonOverlaySeries,
  type IndicatorConfig,
} from "@/lib/chart-tv-helpers";
import { LiveTradingWorkspace } from "@/components/terminal/LiveTradingWorkspace";
import { MarketAnalysisPage } from "@/components/terminal/MarketAnalysisPage";
import { ICTAnalysisPage } from "@/components/terminal/ICTAnalysisPage";
import { PriceActionPage } from "@/components/terminal/PriceActionPage";
import { VolumeProfilePage } from "@/components/terminal/VolumeProfilePage";
import { FootprintPage } from "@/components/terminal/FootprintPage";
import { LiquidityHeatmapPage } from "@/components/terminal/LiquidityHeatmapPage";
import { NewsIntelligencePage } from "@/components/terminal/NewsIntelligencePage";

type Notice = { kind: "success" | "error" | "info"; text: string };

const numberEn = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const CHART_PAGE_SIZE = 3000;
const STRATEGY_OPTIONS = [
  ["EMA_CROSSOVER", "EMA Crossover"],
  ["PRICE_ACTION", "Price Action"],
  ["TREND_PULLBACK", "Trend / Pullback"],
  ["VWAP_MEAN_REVERSION", "VWAP Mean Reversion"],
  ["ORB_BREAKOUT", "Opening Range Breakout (ORB)"],
  ["MOMENTUM", "Momentum"],
  ["LIQUIDITY_SWEEP", "Liquidity Sweep"],
  ["ICT_FVG_MSS", "ICT · FVG / MSS"],
  ["ICT_EQUAL_HIGHS_LOWS", "ICT · Equal Highs / Lows Sweep"],
  ["ICT_ORDER_BLOCK", "ICT · Order Block Mitigation"],
  ["ICT_PREMIUM_DISCOUNT", "ICT · Premium / Discount"],
  ["PREVIOUS_PERIOD_BREAKOUT", "Previous Day / Week Breakout"],
  ["STRATEGY_MIX", "Strategy Mix / Ensemble"],
] as const;
const LEAF_STRATEGIES = STRATEGY_OPTIONS.filter(([value]) => value !== "STRATEGY_MIX");
const INDICATOR_OPTIONS = [
  ["EMA_9", "EMA 9"], ["EMA_21", "EMA 21"], ["SMA_20", "SMA 20"], ["SMA_50", "SMA 50"],
  ["RSI_14", "RSI 14"], ["ATR_14", "ATR 14"], ["VWAP", "Session VWAP"], ["MACD", "MACD"],
  ["MACD_SIGNAL", "MACD Signal"], ["BBANDS_20_2", "Bollinger Bands (20,2)"], ["EMA_50", "EMA 50"], ["SMA_100", "SMA 100"],
] as const;

function defaultMixComponentParameters(strategyType: string): Record<string, string> {
  switch (strategyType) {
    case "EMA_CROSSOVER":
    case "TREND_PULLBACK": return { fast_period: "9", slow_period: "21" };
    case "PRICE_ACTION": return { price_action_pattern: "BOTH" };
    case "VWAP_MEAN_REVERSION": return { atr_period: "14", vwap_deviation_atr: "1.0", vwap_reset: "SESSION", vwap_session_start: "00:00", session_timezone: "America/New_York" };
    case "ORB_BREAKOUT": return { orb_session_start: "09:30", orb_duration_minutes: "15", session_timezone: "America/New_York" };
    case "MOMENTUM": return { lookback_period: "20", momentum_threshold_bps: "10" };
    case "ICT_EQUAL_HIGHS_LOWS": return { lookback_period: "20", equality_tolerance_atr: "0.25" };
    case "PREVIOUS_PERIOD_BREAKOUT": return { previous_period: "DAY", session_timezone: "America/New_York" };
    default: return { lookback_period: "20" };
  }
}

const NUMERIC_COMPONENT_PARAMETERS = new Set(["fast_period", "slow_period", "atr_period", "vwap_deviation_atr", "orb_duration_minutes", "lookback_period", "momentum_threshold_bps", "equality_tolerance_atr"]);
function normalizeMixComponentParameters(parameters: Record<string, string>): Record<string, string | number> {
  return Object.fromEntries(Object.entries(parameters).map(([key, value]) => [key, NUMERIC_COMPONENT_PARAMETERS.has(key) ? Number(value) : value]));
}

const FILTER_OPTIONS = [
  ["EMA_TREND", "تأیید روند EMA"], ["RSI_RANGE", "فیلتر محدوده RSI"], ["VWAP_SIDE", "سمت مجاز نسبت به VWAP"],
  ["SESSION", "فیلتر ساعت سشن"], ["KILL_ZONE", "Kill Zone لندن / نیویورک"], ["ATR_MIN", "حداقل نوسان ATR"], ["ATR_MAX", "حداکثر نوسان ATR"], ["REGIME", "رژیم روند / رنج"],
] as const;

function formatNumber(value: unknown, maximumFractionDigits = 2): string {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("fa-IR", { maximumFractionDigits }).format(number);
}

function inferPriceDigits(values: Array<string | number>): number {
  let precision = 0;
  for (const value of values.slice(-1000)) {
    const text = String(value).trim().toLowerCase();
    if (!text || text.includes("e")) continue;
    const fraction = text.split(".")[1] ?? "";
    precision = Math.max(precision, fraction.length);
  }
  return Math.min(10, precision);
}

function formatUtc(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "UTC",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date) + " UTC";
}

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    return error.requestId ? `${error.message} (Request ID: ${error.requestId})` : error.message;
  }
  return error instanceof Error ? error.message : "خطای ناشناخته رخ داد.";
}

function Icon({ name }: { name: "grid" | "chart" | "database" | "strategy" | "backtest" | "settings" | "shield" | "pulse" | "upload" | "play" | "check" | "refresh" | "clock" | "file" | "chevron" | "alert" | "server" | "download" }) {
  const paths: Record<typeof name, string> = {
    grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    chart: "M3 3v18h18 M7 14l4-4 4 3 6-8",
    database: "M12 3c5 0 9 1.3 9 3s-4 3-9 3-9-1.3-9-3 4-3 9-3z M3 6v12c0 1.7 4 3 9 3s9-1.3 9-3V6 M3 12c0 1.7 4 3 9 3s9-1.3 9-3",
    strategy: "M4 5h16 M4 12h10 M4 19h16 M17 9l3 3-3 3",
    backtest: "M4 19V5 M4 19h17 M8 16l3-5 3 2 5-7",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
    shield: "M12 3l8 3v5c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6z M9 12l2 2 4-5",
    pulse: "M3 12h4l3-7 4 14 3-7h4",
    upload: "M12 16V4 M7 9l5-5 5 5 M4 16v4h16v-4",
    play: "M7 4v16l13-8z",
    check: "M5 12l4 4L19 6",
    refresh: "M20 7v5h-5 M4 17v-5h5 M5.5 9a7 7 0 0 1 11.6-2L20 12 M4 12l2.9 5A7 7 0 0 0 18.5 15",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
    file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h8",
    chevron: "M9 18l6-6-6-6",
    alert: "M12 3L2 21h20L12 3z M12 9v4 M12 17h.01",
    server: "M4 4h16v6H4z M4 14h16v6H4z M8 7h.01 M8 17h.01 M12 7h4 M12 17h4",
    download: "M12 4v12 M7 11l5 5 5-5 M4 20h16",
  };
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

function StatusPill({ kind, children }: { kind: "good" | "warning" | "bad" | "muted"; children: ReactNode }) {
  return <span className={`status-pill status-${kind}`}><span className="status-dot" />{children}</span>;
}

function SectionHeading({ eyebrow, title, detail, icon }: { eyebrow: string; title: string; detail: string; icon: Parameters<typeof Icon>[0]["name"] }) {
  return (
    <div className="section-heading">
      <div className="section-icon"><Icon name={icon} /></div>
      <div className="section-title-wrap">
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
    </div>
  );
}

export default function QuantWorkbench() {
  const authenticatedUser = useAuthUser();
  const isReadOnly = authenticatedUser?.role === "viewer";
  const [activePage, setActivePage] = useState<"dashboard" | "live-trading" | "market-analysis" | "ict-analysis" | "price-action" | "volume-profile" | "footprint" | "liquidity-heatmap" | "news-intelligence">("dashboard");
  // Synthetic QA datasets open in the clearly labeled reference snapshot by default.
  // Real user-supplied datasets stay in source-backed operational mode. The URL can
  // explicitly override either behavior with uiPreview=reference|operational.
  const [referencePreviewOverride, setReferencePreviewOverride] = useState<boolean | null>(null);
  const showLegacyResearchWorkspace = process.env.NEXT_PUBLIC_ENABLE_RESEARCH_WORKSPACE === "true";
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedMode = params.get("uiPreview");
    queueMicrotask(() => {
      setReferencePreviewOverride(requestedMode === "reference" ? true : requestedMode === "operational" ? false : null);
    });
  }, []);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [mt5SnapshotStatus, setMt5SnapshotStatus] = useState<Mt5SnapshotStatus | null>(null);
  const [instrumentStatus, setInstrumentStatus] = useState<InstrumentStatus | null>(null);
  const [liveQuote, setLiveQuote] = useState<LiveQuote | null>(null);
  const [liveQuoteDatasetId, setLiveQuoteDatasetId] = useState<string | null>(null);
  const [liveFeedConnection, setLiveFeedConnection] = useState<"DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR">("DISCONNECTED");
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [backtests, setBacktests] = useState<BacktestRun[]>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState("");
  const [bars, setBars] = useState<MarketBar[]>([]);
  const [barsTotal, setBarsTotal] = useState(0);
  const [datasetVolumeSource, setDatasetVolumeSource] = useState<"real_volume" | "tick_volume" | null>(null);
  const [hasMoreBars, setHasMoreBars] = useState(false);
  const [olderBarsCursor, setOlderBarsCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingBars, setIsLoadingBars] = useState(false);
  const [isLoadingOlderBars, setIsLoadingOlderBars] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [isRunningBacktest, setIsRunningBacktest] = useState(false);
  const [isStartingForward, setIsStartingForward] = useState(false);
  const [isCalculatingSignals, setIsCalculatingSignals] = useState(false);
  const [isSavingStrategy, setIsSavingStrategy] = useState(false);
  const [strategyType, setStrategyType] = useState<StrategySpec["strategy_type"]>("EMA_CROSSOVER");
  const [lookbackPeriod, setLookbackPeriod] = useState("20");
  const [momentumThresholdBps, setMomentumThresholdBps] = useState("10");
  const [atrPeriod, setAtrPeriod] = useState("14");
  const [vwapDeviationAtr, setVwapDeviationAtr] = useState("1.0");
  const [vwapReset, setVwapReset] = useState<"SESSION" | "UTC_DAY">("SESSION");
  const [vwapSessionStart, setVwapSessionStart] = useState("00:00");
  const [customIndicatorKind, setCustomIndicatorKind] = useState<"EMA" | "SMA" | "RSI" | "ATR">("EMA");
  const [customIndicatorPeriod, setCustomIndicatorPeriod] = useState("34");
  const [filterFastPeriod, setFilterFastPeriod] = useState("20");
  const [filterSlowPeriod, setFilterSlowPeriod] = useState("50");
  const [filterRsiMin, setFilterRsiMin] = useState("40");
  const [filterRsiMax, setFilterRsiMax] = useState("70");
  const [filterAtrThreshold, setFilterAtrThreshold] = useState("0.50");
  const [filterSessionStart, setFilterSessionStart] = useState("08:00");
  const [filterSessionEnd, setFilterSessionEnd] = useState("17:00");
  const [filterKillZone, setFilterKillZone] = useState<"LONDON" | "NEW_YORK" | "LONDON_NEW_YORK_OVERLAP">("LONDON");
  const [filterRegimeMode, setFilterRegimeMode] = useState<"TRENDING" | "RANGING">("TRENDING");
  const [filterRegimeThresholdAtr, setFilterRegimeThresholdAtr] = useState("0.25");
  const [filterCombinationMode, setFilterCombinationMode] = useState<"ALL" | "ANY" | "N_OF_M">("ALL");
  const [filterMinConfirmations, setFilterMinConfirmations] = useState("1");
  const [priceActionPattern, setPriceActionPattern] = useState<"ENGULFING" | "PIN_BAR" | "BOTH">("BOTH");
  const [orbSessionStart, setOrbSessionStart] = useState("09:30");
  const [orbDurationMinutes, setOrbDurationMinutes] = useState("15");
  const [sessionTimezone, setSessionTimezone] = useState("America/New_York");
  const [previousPeriod, setPreviousPeriod] = useState<"DAY" | "WEEK">("DAY");
  const [equalityToleranceAtr, setEqualityToleranceAtr] = useState("0.25");
  const [stopLossAtrMultiple, setStopLossAtrMultiple] = useState("");
  const [takeProfitAtrMultiple, setTakeProfitAtrMultiple] = useState("");
  const [enabledFilters, setEnabledFilters] = useState<string[]>([]);
  const [enabledMixComponents, setEnabledMixComponents] = useState<string[]>(["EMA_CROSSOVER", "MOMENTUM"]);
  const [mixComponentParameters, setMixComponentParameters] = useState<Record<string, Record<string, string>>>(() => ({ EMA_CROSSOVER: defaultMixComponentParameters("EMA_CROSSOVER"), MOMENTUM: defaultMixComponentParameters("MOMENTUM") }));
  const [combinationMode, setCombinationMode] = useState<"ALL" | "ANY" | "N_OF_M">("ALL");
  const [minConfirmations, setMinConfirmations] = useState("2");
  const [selectedIndicators, setSelectedIndicators] = useState<string[]>(["EMA_9", "EMA_21", "VWAP"]);
  const [indicatorData, setIndicatorData] = useState<MarketIndicators | null>(null);
  const [signalMarkers, setSignalMarkers] = useState<StrategySignalMarker[]>([]);
  const [signalMarkersStrategySignature, setSignalMarkersStrategySignature] = useState("");
  const [signalMarkersDatasetId, setSignalMarkersDatasetId] = useState("");
  const [chartHeight, setChartHeight] = useState(302);
  const [liveChartHeight, setLiveChartHeight] = useState(520);
  const [chartEngine, setChartEngine] = useState<"LIGHTWEIGHT" | "TRADINGVIEW_ADVANCED">("LIGHTWEIGHT");
  const [chartWidthPercent, setChartWidthPercent] = useState(100);
  const [replayIndex, setReplayIndex] = useState<number | null>(null);
  const [isReplayPlaying, setIsReplayPlaying] = useState(false);
  const [previewTimeframe, setPreviewTimeframe] = useState("H1");
  const [chartStyle, setChartStyle] = useState<ChartStyleKind>("candles");
  const [chartAlerts, setChartAlerts] = useState<ChartPriceAlert[]>([]);
  const [drawingCommand, setDrawingCommand] = useState<{ action: ChartDrawingAction; sequence: number } | null>(null);
  const [indicatorConfigs, setIndicatorConfigs] = useState<Record<string, Partial<IndicatorConfig>>>(() => ({ ...DEFAULT_INDICATOR_CONFIGS }));
  const [showSessions, setShowSessions] = useState(false);
  const [comparisonTarget, setComparisonTarget] = useState("");
  const [comparisonDatasetBars, setComparisonDatasetBars] = useState<MarketBar[]>([]);
  const [screenshotTrigger, setScreenshotTrigger] = useState(0);
  const [showIntelligenceRail, setShowIntelligenceRail] = useState(true);
  const [showMicrostructure, setShowMicrostructure] = useState(true);
  const [latestRunStrategySignature, setLatestRunStrategySignature] = useState("");
  const [liveSessions, setLiveSessions] = useState<LiveForwardSession[]>([]);
  const [selectedLiveSessionId, setSelectedLiveSessionId] = useState("");
  const [liveChartTrades, setLiveChartTrades] = useState<BacktestTrade[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [classification, setClassification] = useState<"USER_SUPPLIED" | "SYNTHETIC">("USER_SUPPLIED");
  const [sourceTimezone, setSourceTimezone] = useState("UTC");
  const [uploadTimeframe, setUploadTimeframe] = useState("M1");
  const [sourceLabel, setSourceLabel] = useState("User-supplied CSV; source not independently verified");
  const [allClosedConfirmed, setAllClosedConfirmed] = useState(false);
  const [datasetName, setDatasetName] = useState("XAUUSD CSV import");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [systemError, setSystemError] = useState("");
  const [validation, setValidation] = useState<StrategyValidation | null>(null);
  const [latestRun, setLatestRun] = useState<BacktestRun | null>(null);
  const [trades, setTrades] = useState<BacktestTrade[]>([]);
  const [equity, setEquity] = useState<EquityPoint[]>([]);
  const [strategyName, setStrategyName] = useState("EMA Crossover — Research");
  const [savedStrategies, setSavedStrategies] = useState<SavedStrategyDefinition[]>([]);
  const [selectedSavedStrategyId, setSelectedSavedStrategyId] = useState("");
  const [savedStrategyVersions, setSavedStrategyVersions] = useState<SavedStrategyVersion[]>([]);
  const [selectedSavedStrategyVersionId, setSelectedSavedStrategyVersionId] = useState("");
  const [fastPeriod, setFastPeriod] = useState("9");
  const [slowPeriod, setSlowPeriod] = useState("21");
  const [directionMode, setDirectionMode] = useState<"LONG_ONLY" | "LONG_SHORT">("LONG_ONLY");
  const [startingCapital, setStartingCapital] = useState("10000");
  const [quantityLots, setQuantityLots] = useState("1");
  const [contractSize, setContractSize] = useState("");
  const [spread, setSpread] = useState("");
  const [slippage, setSlippage] = useState("");
  const [commission, setCommission] = useState("");
  const barsRequestId = useRef(0);
  const olderBarsRequestId = useRef<number | null>(null);

  const selectedDataset = useMemo(
    () => datasets.find((dataset) => dataset.id === selectedDatasetId) ?? null,
    [datasets, selectedDatasetId],
  );
  const selectedLiveSession = useMemo(
    () => liveSessions.find((session) => session.id === selectedLiveSessionId) ?? null,
    [liveSessions, selectedLiveSessionId],
  );
  // Keep a single derived replay flag for every chart and intelligence surface.
  // `replayIndex` is null in the normal live/historical view and numeric in replay mode.
  const isReplay = replayIndex !== null;
  const latestClosedBar = [...bars].reverse().find((bar) => bar.is_closed === true) ?? null;
  const chartBars = isReplay ? bars.slice(0, Math.max(1, replayIndex + 1)) : bars;
  const showReferencePreview = activePage === "dashboard" && (referencePreviewOverride ?? selectedDataset?.classification === "SYNTHETIC");
  const toggleReferencePreview = () => {
    const next = !showReferencePreview;
    setReferencePreviewOverride(next);
    const params = new URLSearchParams(window.location.search);
    params.set("uiPreview", next ? "reference" : "operational");
    const query = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  };

  const replayBarLimit = showReferencePreview ? 120 : bars.length;

  useEffect(() => {
    if (!isReplayPlaying || replayIndex === null || replayBarLimit === 0) return;
    const timer = window.setInterval(() => {
      setReplayIndex((current) => {
        if (current === null) return null;
        if (current >= replayBarLimit - 1) {
          setIsReplayPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [isReplayPlaying, replayIndex, replayBarLimit]);

  function selectChartTimeframe(timeframe: string) {
    if (showReferencePreview) {
      setPreviewTimeframe(timeframe.toUpperCase());
      setReplayIndex(null);
      setIsReplayPlaying(false);
      return;
    }
    const symbol = selectedDataset?.symbol ?? "XAUUSD";
    const match = datasets.find((dataset) => dataset.symbol === symbol && dataset.timeframe.toUpperCase() === timeframe.toUpperCase());
    if (!match) {
      setNotice({ kind: "info", text: `No ${symbol} Dataset is available for ${timeframe}. Import or connect a matching timeframe before switching.` });
      return;
    }
    clearCurrentResult();
    setReplayIndex(null);
    setIsReplayPlaying(false);
    setSelectedDatasetId(match.id);
  }

  function toggleChartIndicator(indicator: string, enabled: boolean) {
    setSelectedIndicators((current) => {
      if (!enabled) return current.filter((item) => item !== indicator);
      if (current.includes(indicator)) return current;
      if (current.length >= 10) {
        setNotice({ kind: "info", text: "A maximum of 10 indicators can be calculated at once." });
        return current;
      }
      return [...current, indicator];
    });
  }

  function toggleReplay() {
    if (replayIndex !== null) {
      setReplayIndex(null);
      setIsReplayPlaying(false);
      setNotice({ kind: "info", text: "بازپخش متوقف شد و نمای نمودار بازیابی گردید." });
      return;
    }
    const availableCount = showReferencePreview ? 120 : bars.length;
    if (availableCount < 2) {
      setNotice({ kind: "info", text: "پیش از شروع بازپخش، حداقل دو کندل باید بارگذاری شود." });
      return;
    }
    setReplayIndex(Math.max(12, availableCount - Math.min(40, availableCount)));
    setIsReplayPlaying(false);
    setNotice({ kind: "success", text: "حالت بازپخش فعال شد؛ از دکمه Play، گام ۱+ کندل یا نوار زمان استفاده کنید." });
  }

  function requestChartDrawing(action: ChartDrawingAction) {
    setDrawingCommand((current) => ({ action, sequence: (current?.sequence ?? 0) + 1 }));
  }

  function publishChartLayout() {
    const layout = { selectedDatasetId, selectedIndicators, chartHeight, chartWidthPercent, savedAt: new Date().toISOString() };
    try {
      window.localStorage.setItem("quantumtrade-chart-layout-v1", JSON.stringify(layout));
      setNotice({ kind: "success", text: "Chart workspace layout saved in this browser." });
    } catch {
      setNotice({ kind: "error", text: "Browser storage is unavailable; the chart layout could not be saved." });
    }
  }

  function toggleChartFullscreen() {
    const targetId = activePage === "dashboard" ? "qt-exec-market-chart" : activePage === "live-trading" ? "live-trading-chart" : activePage === "ict-analysis" ? "ict-main-chart" : "reference-main-chart";
    const target = document.getElementById(targetId);
    if (!target) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (target.requestFullscreen) void target.requestFullscreen();
  }

  useEffect(() => {
    if (!comparisonTarget.startsWith("DS:")) {
      let active = true;
      queueMicrotask(() => { if (active) setComparisonDatasetBars([]); });
      return () => { active = false; };
    }
    const datasetId = comparisonTarget.slice(3);
    if (!datasetId) return;
    let active = true;
    void apiFetch<MarketBarsResponse>(`/api/v1/market/bars?${new URLSearchParams({ dataset_id: datasetId, limit: "500" }).toString()}`)
      .then((res) => { if (active) setComparisonDatasetBars(res.bars); })
      .catch(() => { if (active) setComparisonDatasetBars([]); });
    return () => { active = false; };
  }, [comparisonTarget]);

  const dashboardComparisonOverlay: ComparisonOverlaySeries | null = useMemo(() => {
    if (!comparisonTarget) return null;
    const baseBars = showReferencePreview ? buildPreviewBars(previewTimeframe) : chartBars;
    if (baseBars.length < 4) return null;
    if (comparisonTarget.startsWith("DS:")) {
      const targetId = comparisonTarget.slice(3);
      const targetDs = datasets.find((item) => item.id === targetId);
      if (!comparisonDatasetBars.length) return null;
      return buildComparisonSeries(
        baseBars,
        targetDs ? `${targetDs.symbol} · ${targetDs.timeframe}` : "Overlay",
        comparisonDatasetBars,
        "#A78BFA",
      );
    }
    const tf = comparisonTarget.replace("MTF:", "");
    return buildComparisonSeries(baseBars, `MTF · ${tf}`, null, "#A78BFA");
  }, [comparisonTarget, comparisonDatasetBars, datasets, showReferencePreview, previewTimeframe, chartBars]);

  const effectiveDashboardIndicators = useMemo(() => {
    const backendSeries = indicatorData?.dataset_id === selectedDatasetId ? indicatorData.series : [];
    if (showReferencePreview || chartBars.length === 0) return backendSeries;
    const customKeys = selectedIndicators.filter((key) => {
      const def = DEFAULT_INDICATOR_CONFIGS[key];
      const cfg = indicatorConfigs[key];
      if (!cfg) return false;
      const periodChanged = def && cfg.period !== undefined && cfg.period !== def.period;
      const stdDevChanged = def?.stdDev !== undefined && cfg.stdDev !== undefined && cfg.stdDev !== def.stdDev;
      return Boolean(periodChanged || stdDevChanged);
    });
    if (customKeys.length === 0) return backendSeries;
    const customComputed = computeLocalIndicators(chartBars, customKeys, indicatorConfigs);
    const customNames = new Set(customComputed.map((s) => s.name));
    return [...backendSeries.filter((s) => !customNames.has(s.name)), ...customComputed];
  }, [indicatorData, selectedDatasetId, showReferencePreview, chartBars, selectedIndicators, indicatorConfigs]);

  const activeLiveQuote = liveQuoteDatasetId === selectedDataset?.id ? liveQuote : null;
  const dataIsSynthetic = selectedDataset?.classification === "SYNTHETIC";
  const dataIsMt5Snapshot = selectedDataset?.source_label.startsWith("MetaTrader 5 read-only agent;") ?? false;
  const chartPriceDigits = dataIsMt5Snapshot && Number.isInteger(mt5SnapshotStatus?.instrument_spec?.digits)
    ? Math.max(0, Math.min(10, Number(mt5SnapshotStatus?.instrument_spec?.digits)))
    : inferPriceDigits(bars.map((bar) => bar.close));

  useEffect(() => {
    let active = true;
    if (!selectedDataset || !dataIsMt5Snapshot) {
      queueMicrotask(() => { if (active) setLiveFeedConnection("DISCONNECTED"); });
      return () => { active = false; };
    }

    queueMicrotask(() => { if (active) setLiveFeedConnection("CONNECTING"); });
    const datasetId = selectedDataset.id;
    const query = new URLSearchParams({ symbol: selectedDataset.symbol, timeframe: selectedDataset.timeframe });
    const source = new EventSource(apiUrl(`/api/v1/mt5/quotes/stream?${query.toString()}`), { withCredentials: true });
    source.addEventListener("open", () => {
      if (active) setLiveFeedConnection("CONNECTED");
    });
    source.addEventListener("quote", (event) => {
      if (!active) return;
      try {
        const nextQuote = JSON.parse((event as MessageEvent<string>).data) as LiveQuote;
        setLiveQuote(nextQuote);
        setLiveQuoteDatasetId(datasetId);
        setLiveFeedConnection("CONNECTED");
      } catch {
        setLiveFeedConnection("ERROR");
      }
    });
    source.addEventListener("snapshot", (event) => {
      void (async () => {
        try {
          const payload = JSON.parse((event as MessageEvent<string>).data) as { dataset_id: string };
          if (!active || !payload.dataset_id || payload.dataset_id === datasetId) return;
          const [freshDataset, freshStatus] = await Promise.all([
            apiFetch<Dataset>(`/api/v1/datasets/${encodeURIComponent(payload.dataset_id)}`),
            apiFetch<Mt5SnapshotStatus>("/api/v1/mt5/status"),
          ]);
          if (!active) return;
          setDatasets((current) => [freshDataset, ...current.filter((item) => item.id !== freshDataset.id)]);
          setMt5SnapshotStatus(freshStatus);
          setSelectedDatasetId((current) => current === datasetId ? freshDataset.id : current);
          setLatestRun(null);
          setTrades([]);
          setEquity([]);
          setSignalMarkers([]);
          setSignalMarkersStrategySignature("");
          setSignalMarkersDatasetId("");
          setNotice({ kind: "info", text: "Snapshot جدید MT5 دریافت شد؛ کندل بسته‌شده به تاریخچه اضافه شد و نمودار به آخرین Dataset منتقل شد." });
        } catch (error) {
          if (active) setNotice({ kind: "error", text: `دریافت Snapshot جدید MT5 ناموفق بود: ${errorText(error)}` });
        }
      })();
    });
    source.addEventListener("error", () => {
      if (active) setLiveFeedConnection(source.readyState === EventSource.CLOSED ? "ERROR" : "CONNECTING");
    });
    return () => {
      active = false;
      source.close();
    };
  }, [selectedDataset, dataIsMt5Snapshot]);

  const refreshSystem = useCallback(async () => {
    const [statusPayload, datasetPayload, backtestPayload, mt5Payload, instrumentPayload] = await Promise.all([
      apiFetch<SystemStatus>("/api/v1/status"),
      apiFetch<DatasetListResponse>("/api/v1/datasets?limit=50"),
      apiFetch<BacktestRunListResponse>("/api/v1/backtests?limit=10"),
      apiFetch<Mt5SnapshotStatus>("/api/v1/mt5/status"),
      apiFetch<InstrumentStatus[]>("/api/v1/instruments").catch(() => []),
    ]);
    let availableDatasets = datasetPayload.items;
    if (mt5Payload.dataset_id && !availableDatasets.some((item) => item.id === mt5Payload.dataset_id)) {
      try {
        const snapshotDataset = await apiFetch<Dataset>(`/api/v1/datasets/${encodeURIComponent(mt5Payload.dataset_id)}`);
        availableDatasets = [snapshotDataset, ...availableDatasets];
      } catch {
        // Keep the usable dataset list if the snapshot's detail endpoint is temporarily unavailable.
      }
    }

    setSystemStatus(statusPayload);
    setMt5SnapshotStatus(mt5Payload);
    setInstrumentStatus(instrumentPayload.find((item) => item.symbol === (mt5Payload.symbol ?? "XAUUSD")) ?? instrumentPayload[0] ?? null);
    setDatasets(availableDatasets);
    setBacktests(backtestPayload.items);
    setSelectedDatasetId((current) => {
      if (current && availableDatasets.some((item) => item.id === current)) return current;
      if (mt5Payload.dataset_id && availableDatasets.some((item) => item.id === mt5Payload.dataset_id)) {
        return mt5Payload.dataset_id;
      }
      return availableDatasets[0]?.id ?? "";
    });
    setSystemError("");
  }, []);

  const refreshSavedStrategies = useCallback(async () => {
    try {
      const payload = await apiFetch<SavedStrategyListResponse>("/api/v1/strategies?limit=50");
      setSavedStrategies(payload.items);
      setSelectedSavedStrategyId((current) => current && payload.items.some((item) => item.id === current) ? current : "");
    } catch {
      // Saved presets are helpful but should not prevent read-only chart inspection if migration is pending.
      setSavedStrategies([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void refreshSavedStrategies(); });
    return () => { active = false; };
  }, [refreshSavedStrategies]);

  const refreshSavedStrategyVersions = useCallback(async (strategyId: string, preferredVersionId?: string) => {
    if (!strategyId) {
      setSavedStrategyVersions([]);
      setSelectedSavedStrategyVersionId("");
      return;
    }
    try {
      const payload = await apiFetch<SavedStrategyVersionListResponse>(
        `/api/v1/strategies/${encodeURIComponent(strategyId)}/versions?limit=100`,
      );
      setSavedStrategyVersions(payload.items);
      setSelectedSavedStrategyVersionId((current) => {
        if (preferredVersionId && payload.items.some((item) => item.id === preferredVersionId)) return preferredVersionId;
        return current && payload.items.some((item) => item.id === current) ? current : payload.items[0]?.id ?? "";
      });
    } catch {
      setSavedStrategyVersions([]);
      setSelectedSavedStrategyVersionId("");
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!selectedSavedStrategyId) {
      queueMicrotask(() => {
        if (!active) return;
        setSavedStrategyVersions([]);
        setSelectedSavedStrategyVersionId("");
      });
      return () => { active = false; };
    }
    void apiFetch<SavedStrategyVersionListResponse>(
      `/api/v1/strategies/${encodeURIComponent(selectedSavedStrategyId)}/versions?limit=100`,
    ).then((payload) => {
      if (!active) return;
      setSavedStrategyVersions(payload.items);
      setSelectedSavedStrategyVersionId((current) => current && payload.items.some((item) => item.id === current)
        ? current
        : payload.items[0]?.id ?? "");
    }).catch(() => {
      if (!active) return;
      setSavedStrategyVersions([]);
      setSelectedSavedStrategyVersionId("");
    });
    return () => { active = false; };
  }, [selectedSavedStrategyId]);

  const refreshLiveSessions = useCallback(async () => {
    try {
      const payload = await apiFetch<LiveForwardSessionList>("/api/v1/live-backtests?limit=10");
      setLiveSessions(payload.items);
      setSelectedLiveSessionId((current) => current && payload.items.some((item) => item.id === current)
        ? current
        : payload.items.find((item) => item.status === "RUNNING")?.id ?? payload.items[0]?.id ?? "");
    } catch {
      // The core workbench remains usable when the forward-test endpoint is unavailable (e.g. pending migration).
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void refreshLiveSessions(); });
    const interval = window.setInterval(() => { void refreshLiveSessions(); }, 15000);
    return () => { active = false; window.clearInterval(interval); };
  }, [refreshLiveSessions]);

  useEffect(() => {
    let active = true;
    void (async () => {
      setIsLoading(true);
      try {
        await refreshSystem();
      } catch (error) {
        if (active) setSystemError(errorText(error));
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => { active = false; };
  }, [refreshSystem]);

  const loadBars = useCallback(async (datasetId: string) => {
    const requestId = ++barsRequestId.current;
    olderBarsRequestId.current = null;
    setBars([]);
    setBarsTotal(0);
    setDatasetVolumeSource(null);
    setHasMoreBars(false);
    setOlderBarsCursor(null);
    setIsLoadingOlderBars(false);
    if (!datasetId) {
      setIsLoadingBars(false);
      return;
    }
    setIsLoadingBars(true);
    try {
      const query = new URLSearchParams({ dataset_id: datasetId, limit: String(CHART_PAGE_SIZE) });
      const response = await apiFetch<MarketBarsResponse>(`/api/v1/market/bars?${query.toString()}`);
      if (requestId !== barsRequestId.current) return;
      setBars(response.bars);
      setBarsTotal(response.total_bars);
      setDatasetVolumeSource(response.volume_source ?? null);
      setHasMoreBars(response.has_more);
      setOlderBarsCursor(response.next_before_utc);
    } catch (error) {
      if (requestId !== barsRequestId.current) return;
      setBars([]);
      setBarsTotal(0);
      setHasMoreBars(false);
      setOlderBarsCursor(null);
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      if (requestId === barsRequestId.current) setIsLoadingBars(false);
    }
  }, []);

  const loadOlderBars = useCallback(async (datasetId: string) => {
    if (!datasetId || !hasMoreBars || !olderBarsCursor || isLoadingOlderBars) return;
    const requestId = barsRequestId.current;
    if (olderBarsRequestId.current === requestId) return;
    olderBarsRequestId.current = requestId;
    const query = new URLSearchParams({
      dataset_id: datasetId,
      limit: String(CHART_PAGE_SIZE),
      before: olderBarsCursor,
    });
    setIsLoadingOlderBars(true);
    try {
      const response = await apiFetch<MarketBarsResponse>(`/api/v1/market/bars?${query.toString()}`);
      if (requestId !== barsRequestId.current) return;
      setBars((current) => {
        const byTimestamp = new Map(current.map((bar) => [bar.timestamp_utc, bar]));
        for (const bar of response.bars) byTimestamp.set(bar.timestamp_utc, bar);
        return [...byTimestamp.values()].sort(
          (left, right) => Date.parse(left.timestamp_utc) - Date.parse(right.timestamp_utc),
        );
      });
      setBarsTotal(response.total_bars);
      setHasMoreBars(response.has_more);
      setOlderBarsCursor(response.next_before_utc);
    } catch (error) {
      if (requestId !== barsRequestId.current) return;
      setNotice({ kind: "error", text: `بارگذاری تاریخچه قدیمی‌تر ناموفق بود: ${errorText(error)}` });
    } finally {
      if (olderBarsRequestId.current === requestId) {
        olderBarsRequestId.current = null;
        if (requestId === barsRequestId.current) setIsLoadingOlderBars(false);
      }
    }
  }, [hasMoreBars, isLoadingOlderBars, olderBarsCursor]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void loadBars(selectedDatasetId); });
    return () => { active = false; barsRequestId.current += 1; };
  }, [selectedDatasetId, loadBars]);

  useEffect(() => {
    if (!selectedDatasetId || selectedIndicators.length === 0 || bars.length === 0) {
      let active = true;
      queueMicrotask(() => { if (active) setIndicatorData(null); });
      return () => { active = false; };
    }
    let active = true;
    const query = new URLSearchParams({
      dataset_id: selectedDatasetId,
      indicators: selectedIndicators.join(","),
      limit: String(Math.min(10000, Math.max(1, bars.length))),
      timezone: sessionTimezone || "UTC",
      vwap_session_start: vwapSessionStart,
      vwap_reset: vwapReset,
    });
    void apiFetch<MarketIndicators>(`/api/v1/market/indicators?${query.toString()}`)
      .then((payload) => { if (active) setIndicatorData(payload); })
      .catch((error) => { if (active) { setIndicatorData(null); setNotice({ kind: "error", text: `محاسبه اندیکاتورها ناموفق بود: ${errorText(error)}` }); } });
    return () => { active = false; };
  }, [selectedDatasetId, selectedIndicators, bars.length, sessionTimezone, vwapSessionStart, vwapReset]);


  useEffect(() => {
    if (!selectedLiveSessionId) {
      let active = true;
      queueMicrotask(() => { if (active) setLiveChartTrades([]); });
      return () => { active = false; };
    }
    let active = true;
    void apiFetch<LiveForwardTradeList>(`/api/v1/live-backtests/${selectedLiveSessionId}/trades?limit=100`)
      .then((payload) => { if (active) setLiveChartTrades(payload.items); })
      .catch(() => { if (active) setLiveChartTrades([]); });
    return () => { active = false; };
  }, [selectedLiveSessionId, selectedLiveSession?.latest_dataset_id, selectedLiveSession?.trade_count]);

  function clearCurrentResult() {
    setValidation(null);
    setLatestRun(null);
    setTrades([]);
    setEquity([]);
    setSignalMarkers([]);
    setSignalMarkersStrategySignature("");
    setSignalMarkersDatasetId("");
    setLatestRunStrategySignature("");
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await refreshSystem();
      setNotice({ kind: "success", text: "وضعیت سرویس‌ها و فهرست Datasetها به‌روزرسانی شد." });
    } catch (error) {
      setSystemError(errorText(error));
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setIsRefreshing(false);
    }
  }

  async function handleDemoFixture() {
    setIsLoadingDemo(true);
    try {
      const dataset = await apiFetch<Dataset>("/api/v1/datasets/demo", { method: "POST" });
      let refreshed = true;
      try {
        await refreshSystem();
      } catch (error) {
        refreshed = false;
        setSystemError(errorText(error));
        setDatasets((current) => [dataset, ...current.filter((item) => item.id !== dataset.id)]);
      }
      clearCurrentResult();
      setSelectedDatasetId(dataset.id);
      setNotice({ kind: refreshed ? "success" : "info", text: refreshed ? "Fixture مصنوعی و برچسب‌خورده بارگذاری شد؛ این داده قیمت واقعی بازار نیست." : "Fixture ذخیره شد، اما بازخوانی فهرست/وضعیت سرویس ناموفق بود. نتیجهٔ داده از سرور دریافت شده است." });
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setIsLoadingDemo(false);
    }
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedFile) {
      setNotice({ kind: "error", text: "ابتدا فایل CSV را انتخاب کنید." });
      return;
    }
    const form = new FormData();
    form.append("file", selectedFile);
    form.append("name", datasetName);
    form.append("symbol", "XAUUSD");
    form.append("timeframe", uploadTimeframe);
    form.append("source_timezone", sourceTimezone);
    form.append("classification", classification);
    form.append("source_label", sourceLabel);
    form.append("assume_all_closed", String(allClosedConfirmed));

    setIsUploading(true);
    try {
      const dataset = await apiFetch<Dataset>("/api/v1/datasets/import", { method: "POST", body: form });
      let refreshed = true;
      try {
        await refreshSystem();
      } catch (error) {
        refreshed = false;
        setSystemError(errorText(error));
        setDatasets((current) => [dataset, ...current.filter((item) => item.id !== dataset.id)]);
      }
      clearCurrentResult();
      setUploadTimeframe(dataset.timeframe);
      setSelectedDatasetId(dataset.id);
      setSelectedFile(null);
      const fileInput = document.getElementById("csv-file") as HTMLInputElement | null;
      if (fileInput) fileInput.value = "";
      setNotice({
        kind: !refreshed || dataset.quality_status === "WARNING" ? "info" : "success",
        text: `Dataset «${dataset.name}» با ${formatNumber(dataset.bar_count)} کندل ذخیره شد؛ وضعیت کیفیت: ${dataset.quality_status}.${refreshed ? "" : " بازخوانی فهرست/وضعیت سرویس ناموفق بود."}`,
      });
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setIsUploading(false);
    }
  }

  function toggleMixComponent(strategyType: string, enabled: boolean) {
    setEnabledMixComponents((current) => enabled ? [...new Set([...current, strategyType])] : current.filter((item) => item !== strategyType));
    if (enabled) setMixComponentParameters((current) => current[strategyType] ? current : { ...current, [strategyType]: defaultMixComponentParameters(strategyType) });
  }

  function updateMixComponentParameter(strategyType: string, key: string, value: string) {
    setMixComponentParameters((current) => ({ ...current, [strategyType]: { ...(current[strategyType] ?? defaultMixComponentParameters(strategyType)), [key]: value } }));
  }

  function renderMixComponentParameters(strategyType: string, label: string) {
    const values = mixComponentParameters[strategyType] ?? defaultMixComponentParameters(strategyType);
    const field = (key: string, caption: string, type: "number" | "time" = "number", min?: string, max?: string, step?: string) => (
      <label className="field-label" key={key}>{caption}<input className="text-input numeric-input" type={type} min={min} max={max} step={step} value={values[key] ?? ""} onChange={(event) => updateMixComponentParameter(strategyType, key, event.target.value)} required /></label>
    );
    const timezone = <label className="field-label" key="session_timezone">منطقه زمانی<select className="text-input" value={values.session_timezone ?? "America/New_York"} onChange={(event) => updateMixComponentParameter(strategyType, "session_timezone", event.target.value)}><option value="America/New_York">نیویورک</option><option value="Europe/London">لندن</option><option value="Europe/Berlin">برلین</option><option value="UTC">UTC</option></select></label>;
    let fields: ReactNode[];
    switch (strategyType) {
      case "EMA_CROSSOVER": case "TREND_PULLBACK": fields = [field("fast_period", "EMA سریع", "number", "2", "500"), field("slow_period", "EMA آهسته", "number", "3", "1000")]; break;
      case "PRICE_ACTION": fields = [<label className="field-label" key="price_action_pattern">الگوی Price Action<select className="text-input" value={values.price_action_pattern ?? "BOTH"} onChange={(event) => updateMixComponentParameter(strategyType, "price_action_pattern", event.target.value)}><option value="BOTH">هر دو</option><option value="ENGULFING">Engulfing</option><option value="PIN_BAR">Pin Bar</option></select></label>]; break;
      case "VWAP_MEAN_REVERSION": fields = [field("atr_period", "ATR period", "number", "2", "200"), field("vwap_deviation_atr", "انحراف VWAP (ATR ×)", "number", "0.01", "10", "0.05"), <label className="field-label" key="vwap_reset">VWAP Reset<select className="text-input" value={values.vwap_reset ?? "SESSION"} onChange={(event) => updateMixComponentParameter(strategyType, "vwap_reset", event.target.value)}><option value="SESSION">Session</option><option value="UTC_DAY">روز UTC</option></select></label>, field("vwap_session_start", "شروع VWAP", "time"), timezone]; break;
      case "ORB_BREAKOUT": fields = [field("orb_session_start", "شروع ORB", "time"), field("orb_duration_minutes", "مدت ORB (دقیقه)", "number", "5", "240", "5"), timezone]; break;
      case "MOMENTUM": fields = [field("lookback_period", "Lookback (کندل)", "number", "2", "1000"), field("momentum_threshold_bps", "آستانه Momentum (bps)", "number", "0.01", "5000", "0.1")]; break;
      case "ICT_EQUAL_HIGHS_LOWS": fields = [field("lookback_period", "Lookback (کندل)", "number", "2", "1000"), field("equality_tolerance_atr", "تلورانس (ATR ×)", "number", "0.01", "5", "0.01")]; break;
      case "PREVIOUS_PERIOD_BREAKOUT": fields = [<label className="field-label" key="previous_period">سطح دوره قبل<select className="text-input" value={values.previous_period ?? "DAY"} onChange={(event) => updateMixComponentParameter(strategyType, "previous_period", event.target.value)}><option value="DAY">روز قبل</option><option value="WEEK">هفته قبل</option></select></label>, timezone]; break;
      default: fields = [field("lookback_period", "Lookback (کندل)", "number", "2", "1000")];
    }
    return <div className="mix-component-card" key={strategyType}><strong>{label}</strong><div className="form-row mix-component-fields">{fields}</div></div>;
  }

  function buildStrategy(): StrategySpec {
    const strategy = {
      schema_version: "1.0.0" as const,
      name: strategyName,
      instrument_symbol: selectedDataset?.symbol ?? "XAUUSD",
      timeframe: selectedDataset?.timeframe ?? "M1",
      strategy_type: strategyType,
      fast_period: Number(fastPeriod),
      slow_period: Number(slowPeriod),
      direction_mode: directionMode,
      lookback_period: Number(lookbackPeriod),
      momentum_threshold_bps: momentumThresholdBps,
      atr_period: Number(atrPeriod),
      rsi_period: 14,
      rsi_oversold: "30",
      rsi_overbought: "70",
      vwap_deviation_atr: vwapDeviationAtr,
      vwap_reset: vwapReset,
      vwap_session_start: vwapSessionStart,
      price_action_pattern: priceActionPattern,
      orb_session_start: orbSessionStart,
      orb_duration_minutes: Number(orbDurationMinutes),
      session_timezone: sessionTimezone,
      previous_period: previousPeriod,
      equality_tolerance_atr: equalityToleranceAtr,
      stop_loss_atr_multiple: stopLossAtrMultiple.trim() || null,
      take_profit_atr_multiple: takeProfitAtrMultiple.trim() || null,
      filters: enabledFilters.map((kind) => ({
        kind,
        fast_period: Number(filterFastPeriod),
        slow_period: Number(filterSlowPeriod),
        rsi_period: 14,
        rsi_min: filterRsiMin,
        rsi_max: filterRsiMax,
        atr_period: Number(atrPeriod),
        atr_threshold: filterAtrThreshold,
        session_start: filterSessionStart,
        session_end: filterSessionEnd,
        session_timezone: sessionTimezone,
        kill_zone: filterKillZone,
        regime_mode: filterRegimeMode,
        regime_threshold_atr: filterRegimeThresholdAtr,
      })),
      filter_combination_mode: filterCombinationMode,
      filter_min_confirmations: Number(filterMinConfirmations),
      components: strategyType === "STRATEGY_MIX" ? enabledMixComponents.map((type) => ({
        strategy_type: type,
        parameters: normalizeMixComponentParameters(mixComponentParameters[type] ?? defaultMixComponentParameters(type)),
      })) : [],
      combination_mode: combinationMode,
      min_confirmations: Number(minConfirmations),
    };
    return strategy as StrategySpec;
  }

  function buildExecutionModel() {
    return {
      starting_capital: startingCapital,
      quantity_lots: quantityLots,
      contract_size_units_per_lot: contractSize,
      spread_price: spread,
      slippage_price_per_side: slippage,
      commission_per_lot_per_side: commission,
      quote_currency: "USD" as const,
    };
  }

  function validateExecutionInputs(): boolean {
    const numericValues = [startingCapital, quantityLots, contractSize, spread, slippage, commission];
    if (numericValues.some((value) => value.trim() === "" || !Number.isFinite(Number(value)))) {
      setNotice({ kind: "error", text: "تمام پارامترهای سرمایه، حجم، اندازه قرارداد و هزینه‌ها باید صریحاً وارد شوند." });
      return false;
    }
    if ([startingCapital, quantityLots, contractSize].some((value) => Number(value) <= 0) || [spread, slippage, commission].some((value) => Number(value) < 0)) {
      setNotice({ kind: "error", text: "سرمایه، حجم و اندازه قرارداد باید مثبت و هزینه‌ها نامنفی باشند." });
      return false;
    }
    return true;
  }

  function applyStrategySpec(spec: StrategySpecOutput) {
    setStrategyName(spec.name);
    setStrategyType(spec.strategy_type);
    setFastPeriod(String(spec.fast_period));
    setSlowPeriod(String(spec.slow_period));
    setDirectionMode(spec.direction_mode);
    setLookbackPeriod(String(spec.lookback_period));
    setMomentumThresholdBps(String(spec.momentum_threshold_bps));
    setAtrPeriod(String(spec.atr_period));
    setVwapDeviationAtr(String(spec.vwap_deviation_atr));
    setVwapReset(spec.vwap_reset);
    setVwapSessionStart(spec.vwap_session_start);
    setPriceActionPattern(spec.price_action_pattern);
    setOrbSessionStart(spec.orb_session_start);
    setOrbDurationMinutes(String(spec.orb_duration_minutes));
    setSessionTimezone(spec.session_timezone);
    setPreviousPeriod(spec.previous_period);
    setEqualityToleranceAtr(String(spec.equality_tolerance_atr));
    setStopLossAtrMultiple(spec.stop_loss_atr_multiple == null ? "" : String(spec.stop_loss_atr_multiple));
    setTakeProfitAtrMultiple(spec.take_profit_atr_multiple == null ? "" : String(spec.take_profit_atr_multiple));
    setEnabledFilters(spec.filters.map((filter) => filter.kind));
    setFilterCombinationMode(spec.filter_combination_mode);
    setFilterMinConfirmations(String(spec.filter_min_confirmations));
    const emaFilter = spec.filters.find((filter) => filter.kind === "EMA_TREND" || filter.kind === "REGIME");
    if (emaFilter) { setFilterFastPeriod(String(emaFilter.fast_period)); setFilterSlowPeriod(String(emaFilter.slow_period)); }
    const rsiFilter = spec.filters.find((filter) => filter.kind === "RSI_RANGE");
    if (rsiFilter) { setFilterRsiMin(String(rsiFilter.rsi_min)); setFilterRsiMax(String(rsiFilter.rsi_max)); }
    const atrFilter = spec.filters.find((filter) => filter.kind === "ATR_MIN" || filter.kind === "ATR_MAX");
    if (atrFilter) setFilterAtrThreshold(String(atrFilter.atr_threshold));
    const sessionFilter = spec.filters.find((filter) => filter.kind === "SESSION");
    if (sessionFilter) { setFilterSessionStart(sessionFilter.session_start); setFilterSessionEnd(sessionFilter.session_end); }
    const killZoneFilter = spec.filters.find((filter) => filter.kind === "KILL_ZONE");
    if (killZoneFilter) setFilterKillZone(killZoneFilter.kill_zone);
    const regimeFilter = spec.filters.find((filter) => filter.kind === "REGIME");
    if (regimeFilter) { setFilterRegimeMode(regimeFilter.regime_mode); setFilterRegimeThresholdAtr(String(regimeFilter.regime_threshold_atr)); }
    setEnabledMixComponents(spec.components.map((component) => component.strategy_type));
    setMixComponentParameters(Object.fromEntries(spec.components.map((component) => [
      component.strategy_type,
      Object.fromEntries(Object.entries(component.parameters ?? {}).map(([key, value]) => [key, String(value)])),
    ])));
    setCombinationMode(spec.combination_mode);
    setMinConfirmations(String(spec.min_confirmations));
    const momentumComponent = spec.components.find((item) => item.strategy_type === "MOMENTUM");
    const momentumParameters = momentumComponent?.parameters;
    if (momentumParameters?.lookback_period != null) setLookbackPeriod(String(momentumParameters.lookback_period));
    if (momentumParameters?.momentum_threshold_bps != null) setMomentumThresholdBps(String(momentumParameters.momentum_threshold_bps));
    const priceActionComponent = spec.components.find((item) => item.strategy_type === "PRICE_ACTION");
    const priceActionParameters = priceActionComponent?.parameters;
    if (priceActionParameters?.price_action_pattern) setPriceActionPattern(priceActionParameters.price_action_pattern as typeof priceActionPattern);
    const vwapComponent = spec.components.find((item) => item.strategy_type === "VWAP_MEAN_REVERSION");
    const vwapParameters = vwapComponent?.parameters;
    if (vwapParameters?.vwap_deviation_atr != null) setVwapDeviationAtr(String(vwapParameters.vwap_deviation_atr));
    const orbComponent = spec.components.find((item) => item.strategy_type === "ORB_BREAKOUT");
    const orbParameters = orbComponent?.parameters;
    if (orbParameters?.orb_session_start) setOrbSessionStart(String(orbParameters.orb_session_start));
    if (orbParameters?.orb_duration_minutes != null) setOrbDurationMinutes(String(orbParameters.orb_duration_minutes));
    const previousComponent = spec.components.find((item) => item.strategy_type === "PREVIOUS_PERIOD_BREAKOUT");
    const previousParameters = previousComponent?.parameters;
    if (previousParameters?.previous_period) setPreviousPeriod(previousParameters.previous_period as typeof previousPeriod);
    setValidation(null);
    setNotice({ kind: "success", text: "آخرین نسخه ذخیره‌شده در فرم بارگذاری شد. تغییرات فرم تا زمان ذخیره نسخه جدید، نسخه مستقل و ذخیره‌شده محسوب نمی‌شوند." });
  }

  async function handleSaveStrategy() {
    if (isReadOnly) return;
    setIsSavingStrategy(true);
    try {
      const spec = buildStrategy();
      await apiFetch<StrategyValidation>("/api/v1/strategies/validate", { method: "POST", body: JSON.stringify(spec) });
      if (selectedSavedStrategyId) {
        const version = await apiFetch<SavedStrategyVersion>(`/api/v1/strategies/${encodeURIComponent(selectedSavedStrategyId)}/versions`, {
          method: "POST", body: JSON.stringify(spec),
        });
        await refreshSavedStrategies();
        setSelectedSavedStrategyId(version.strategy_id);
        await refreshSavedStrategyVersions(version.strategy_id, version.id);
        setNotice({ kind: "success", text: `نسخه ${version.version_number} ذخیره شد. نسخه‌های قبلی دست‌نخورده‌اند؛ Hash: ${version.strategy_hash.slice(0, 16)}…` });
      } else {
        const created = await apiFetch<SavedStrategyDefinition>("/api/v1/strategies", { method: "POST", body: JSON.stringify(spec) });
        await refreshSavedStrategies();
        setSelectedSavedStrategyId(created.id);
        await refreshSavedStrategyVersions(created.id);
        setNotice({ kind: "success", text: `استراتژی با نسخه ۱ ذخیره شد. Hash: ${created.latest_strategy_hash.slice(0, 16)}…` });
      }
    } catch (error) {
      setNotice({ kind: "error", text: `ذخیره استراتژی ناموفق بود: ${errorText(error)}` });
    } finally {
      setIsSavingStrategy(false);
    }
  }

  async function handleCalculateSignals() {
    if (!selectedDataset) {
      setNotice({ kind: "error", text: "ابتدا Dataset انتخاب کنید." });
      return;
    }
    setIsCalculatingSignals(true);
    try {
      const strategy = buildStrategy();
      const payload = await apiFetch<StrategySignals>("/api/v1/market/signals", {
        method: "POST",
        body: JSON.stringify({ dataset_id: selectedDataset.id, strategy }),
      });
      setSignalMarkers(payload.markers);
      setSignalMarkersStrategySignature(JSON.stringify(strategy));
      setSignalMarkersDatasetId(selectedDataset.id);
      setNotice({ kind: "success", text: `${payload.marker_count} نشانگر محاسبه شد. این‌ها رویدادهای نظری و قیمت Open کندل بعدی‌اند، نه اجرای واقعی سفارش.` });
    } catch (error) {
      setSignalMarkers([]);
      setSignalMarkersStrategySignature("");
      setSignalMarkersDatasetId("");
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setIsCalculatingSignals(false);
    }
  }

  async function handleStartForwardTest() {
    if (!selectedDataset) {
      setNotice({ kind: "error", text: "برای شروع Forward Test ابتدا Dataset انتخاب کنید." });
      return;
    }
    if (!dataIsMt5Snapshot) {
      setNotice({ kind: "error", text: "Forward Test فقط با Snapshot ثبت‌شده توسط MT5 read-only شروع می‌شود؛ CSV یا Fixture برای این حالت پذیرفته نیست." });
      return;
    }
    if (!validateExecutionInputs()) return;
    setIsStartingForward(true);
    try {
      const session = await apiFetch<LiveForwardSession>("/api/v1/live-backtests", {
        method: "POST",
        body: JSON.stringify({ dataset_id: selectedDataset.id, strategy: buildStrategy(), execution: buildExecutionModel() }),
      });
      await refreshLiveSessions();
      setNotice({ kind: "success", text: `جلسه Forward Test با شناسه ${session.id.slice(0, 8)} ساخته شد. تاریخچه قبلی فقط زمینه است؛ معاملات جلسه از کندل‌های جدید بعد از نقطه شروع محاسبه می‌شوند.` });
      document.getElementById("live-forward-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setIsStartingForward(false);
    }
  }

  async function handleValidateStrategy() {
    setIsValidating(true);
    try {
      const result = await apiFetch<StrategyValidation>("/api/v1/strategies/validate", {
        method: "POST",
        body: JSON.stringify(buildStrategy()),
      });
      setValidation(result);
      setNotice({ kind: "success", text: "StrategySpec از نظر ساختار و محدودیت‌های DSL معتبر است؛ این نتیجه تأیید سودآوری نیست." });
    } catch (error) {
      setValidation(null);
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setIsValidating(false);
    }
  }

  async function handleBacktest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedDataset) {
      setNotice({ kind: "error", text: "برای اجرای بک‌تست ابتدا Dataset انتخاب یا وارد کنید." });
      return;
    }
    if (!validateExecutionInputs()) return;

    setIsRunningBacktest(true);
    try {
      const strategy = buildStrategy();
      const valid = await apiFetch<StrategyValidation>("/api/v1/strategies/validate", {
        method: "POST",
        body: JSON.stringify(strategy),
      });
      setValidation(valid);
      const run = await apiFetch<BacktestRun>("/api/v1/backtests", {
        method: "POST",
        body: JSON.stringify({
          dataset_id: selectedDataset.id,
          strategy,
          execution: buildExecutionModel(),
        }),
      });
      const [tradePayload, equityPayload] = await Promise.all([
        apiFetch<TradeListResponse>(`/api/v1/backtests/${run.id}/trades?limit=100`),
        apiFetch<EquityCurveResponse>(`/api/v1/backtests/${run.id}/equity?limit=1500`),
      ]);
      setLatestRun(run);
      setLatestRunStrategySignature(JSON.stringify(strategy));
      setSignalMarkers([]);
      setSignalMarkersStrategySignature("");
      setSignalMarkersDatasetId("");
      setTrades(tradePayload.items);
      setEquity(equityPayload.items);
      try {
        await refreshSystem();
        setNotice({ kind: "success", text: `بک‌تست با Engine ${run.engine_version} ذخیره شد. نتیجه باید با هزینه‌ها و فرض‌های همین اجرا تفسیر شود.` });
      } catch (error) {
        setSystemError(errorText(error));
        setNotice({ kind: "info", text: "بک‌تست و نتایج آن ذخیره شدند؛ بازخوانی فهرست اجراها/وضعیت سرویس ناموفق بود." });
      }
    } catch (error) {
      setLatestRun(null);
      setTrades([]);
      setEquity([]);
      setNotice({ kind: "error", text: errorText(error) });
    } finally {
      setIsRunningBacktest(false);
    }
  }

  function applyQaAssumptions() {
    setQuantityLots("1");
    setContractSize("1");
    setSpread("0.20");
    setSlippage("0.05");
    setCommission("3.5");
    setNotice({ kind: "info", text: "پارامترهای سناریوی QA وارد شدند؛ این مقادیر فرضی‌اند و مشخصات یا هزینه واقعی بروکر نیستند." });
  }

  return (
    <div className="app-frame reference-terminal" dir="rtl" data-active-page={activePage}>
      <a className="skip-link" href="#main-content">پرش به محتوای اصلی</a>
      <TerminalSidebar
        apiReady={Boolean(systemStatus)}
        databaseReady={systemStatus?.database === "CONNECTED"}
        mt5Ready={mt5SnapshotStatus?.snapshot_state === "SNAPSHOT_AVAILABLE"}
        marketFeedState={liveFeedConnection}
        activeItem={activePage}
        onNavigation={(id) => {
          if (id === "dashboard") { setActivePage("dashboard"); return; }
          if (id === "market-analysis") { setActivePage("market-analysis"); return; }
          if (id === "footprint") {
            setActivePage("footprint");
            setReplayIndex(null);
            setIsReplayPlaying(false);
            return;
          }
          if (id === "liquidity-heatmap") {
            setActivePage("liquidity-heatmap");
            setReplayIndex(null);
            setIsReplayPlaying(false);
            return;
          }
          if (id === "news-intelligence") {
            setActivePage("news-intelligence");
            setReplayIndex(null);
            setIsReplayPlaying(false);
            return;
          }
          if (id === "volume-profile") {
            setActivePage("volume-profile");
            setReplayIndex(null);
            setIsReplayPlaying(false);
            const symbol = selectedDataset?.symbol ?? "XAUUSD";
            const preferred = datasets.find((item) => item.symbol === symbol && item.timeframe.toUpperCase() === "H1")
              ?? datasets.find((item) => item.symbol === "XAUUSD" && item.timeframe.toUpperCase() === "H1");
            if (preferred && preferred.id !== selectedDatasetId) { clearCurrentResult(); setSelectedDatasetId(preferred.id); }
            return;
          }
          if (id === "price-action") {
            setActivePage("price-action");
            setReplayIndex(null);
            setIsReplayPlaying(false);
            const symbol = selectedDataset?.symbol ?? "XAUUSD";
            const preferred = datasets.find((item) => item.symbol === symbol && item.timeframe.toUpperCase() === "H1")
              ?? datasets.find((item) => item.symbol === "XAUUSD" && item.timeframe.toUpperCase() === "H1");
            if (preferred && preferred.id !== selectedDatasetId) { clearCurrentResult(); setSelectedDatasetId(preferred.id); }
            return;
          }
          if (id === "ict-analysis") {
            setActivePage("ict-analysis");
            setReplayIndex(null);
            setIsReplayPlaying(false);
            const symbol = selectedDataset?.symbol ?? "XAUUSD";
            const preferred = datasets.find((item) => item.symbol === symbol && item.timeframe.toUpperCase() === "H1")
              ?? datasets.find((item) => item.symbol === "XAUUSD" && item.timeframe.toUpperCase() === "H1");
            if (preferred && preferred.id !== selectedDatasetId) { clearCurrentResult(); setSelectedDatasetId(preferred.id); }
            return;
          }
          if (id === "live-trading") {
            setActivePage("live-trading");
            setReplayIndex(null);
            setIsReplayPlaying(false);
            const symbol = selectedDataset?.symbol ?? "XAUUSD";
            const preferred = datasets.find((item) => item.symbol === symbol && item.timeframe.toUpperCase() === "H1");
            if (preferred && preferred.id !== selectedDatasetId) { clearCurrentResult(); setSelectedDatasetId(preferred.id); }
            return;
          }
          setNotice({ kind: "info", text: `${id.replaceAll("-", " ")} is paused for this implementation stage. Its existing research code and data are retained.` });
        }}
      />
      <main className="main-area">
        <TerminalMarketHeader
          selectedDataset={selectedDataset}
          bars={bars}
          previewMode={showReferencePreview}
          liveQuote={activeLiveQuote}
          feedState={liveFeedConnection}
          mt5Status={mt5SnapshotStatus}
          systemStatus={systemStatus}
          user={authenticatedUser}
          isRefreshing={isRefreshing}
          onRefresh={() => void handleRefresh()}
        />
        {activePage === "live-trading" ? (
          <ReferenceChartToolbar
            datasets={datasets}
            selectedDataset={showReferencePreview ? null : selectedDataset}
            previewMode={showReferencePreview}
            activeTimeframeOverride={showReferencePreview ? previewTimeframe : undefined}
            chartStyle={chartStyle}
            onChartStyleChange={setChartStyle}
            onAlertsChange={setChartAlerts}
            currentPrice={showReferencePreview ? 2710.81 : liveFeedConnection === "CONNECTED" && activeLiveQuote?.state === "QUOTE_AVAILABLE" ? (Number(activeLiveQuote.last ?? activeLiveQuote.bid) || null) : bars.length ? Number(bars[bars.length - 1].close) : null}
            selectedIndicators={selectedIndicators}
            onToggleIndicator={toggleChartIndicator}
            indicatorConfigs={indicatorConfigs}
            onUpdateIndicatorConfig={(key, patch) => setIndicatorConfigs((curr) => ({ ...curr, [key]: { ...(DEFAULT_INDICATOR_CONFIGS[key] ?? { period: 14, color: "#38BDF8" }), ...(curr[key] ?? {}), ...patch } }))}
            onResetIndicatorConfigs={() => { setIndicatorConfigs({ ...DEFAULT_INDICATOR_CONFIGS }); setNotice({ kind: "info", text: "Indicator parameters reset to defaults." }); }}
            showSessions={showSessions}
            onToggleSessions={() => setShowSessions((v) => !v)}
            comparisonTarget={comparisonTarget}
            onComparisonChange={setComparisonTarget}
            onCaptureScreenshot={() => setScreenshotTrigger((n) => n + 1)}
            onSelectDataset={(id) => { clearCurrentResult(); setReplayIndex(null); setIsReplayPlaying(false); setSelectedDatasetId(id); }}
            onTimeframeChange={selectChartTimeframe}
            isReplay={isReplay}
            isReplayPlaying={isReplayPlaying}
            replayPosition={replayIndex ?? 0}
            replayMaximum={Math.max(0, (showReferencePreview ? 120 : bars.length) - 1)}
            onReplayToggle={toggleReplay}
            onReplayPlayToggle={() => setIsReplayPlaying((current) => !current)}
            onReplayPositionChange={(index) => { setReplayIndex(index); setIsReplayPlaying(false); }}
            onFullscreen={toggleChartFullscreen}
            onPublish={publishChartLayout}
            onUndo={() => requestChartDrawing("undo")}
            onRedo={() => requestChartDrawing("redo")}
            onDrawingAction={requestChartDrawing}
            onNotice={(message) => setNotice({ kind: "info", text: message })}
            publishLabel={activePage === "live-trading" ? "Save" : "Publish"}
          />
        ) : null}
        <div className={`page-content reference-page-content${activePage === "live-trading" ? " is-live-trading-page" : activePage === "market-analysis" ? " is-market-analysis-page" : activePage === "ict-analysis" ? " is-ict-analysis-page" : activePage === "price-action" ? " is-price-action-page" : activePage === "volume-profile" ? " is-volume-profile-page" : activePage === "footprint" ? " is-footprint-page" : activePage === "liquidity-heatmap" ? " is-liquidity-heatmap-page" : activePage === "news-intelligence" ? " is-news-intelligence-page" : ""}`} id="main-content" dir="rtl">
          {systemError ? (
            <div className="reference-toast is-error" role="alert"><Icon name="alert"/><span>{systemError}</span><button type="button" onClick={() => void handleRefresh()} disabled={isRefreshing}>تلاش مجدد</button></div>
          ) : null}
          {notice ? (
            <div className={`reference-toast is-${notice.kind}`} role="status"><span>{notice.text}</span><button type="button" aria-label="بستن اعلان" onClick={() => setNotice(null)}>×</button></div>
          ) : null}

          {activePage === "news-intelligence" ? (
            <NewsIntelligencePage />
          ) : activePage === "liquidity-heatmap" ? (
            <LiquidityHeatmapPage />
          ) : activePage === "footprint" ? (
            <FootprintPage />
          ) : activePage === "volume-profile" ? (
            <VolumeProfilePage
              datasets={datasets}
              dataset={selectedDataset}
              bars={chartBars}
              volumeSource={datasetVolumeSource}
              isLoadingBars={isLoadingBars}
              isReadOnly={isReadOnly}
              onSelectDataset={(id) => { clearCurrentResult(); setReplayIndex(null); setIsReplayPlaying(false); setSelectedDatasetId(id); }}
              onSelectTimeframe={selectChartTimeframe}
            />
          ) : activePage === "price-action" ? (
            <PriceActionPage
              key={authenticatedUser?.id ?? "anonymous"}
              datasets={datasets}
              dataset={selectedDataset}
              bars={chartBars}
              volumeSource={datasetVolumeSource}
              isLoadingBars={isLoadingBars}
              isReadOnly={isReadOnly}
              onSelectDataset={(id) => { clearCurrentResult(); setReplayIndex(null); setIsReplayPlaying(false); setSelectedDatasetId(id); }}
              onSelectTimeframe={selectChartTimeframe}
              onGoDashboard={() => setActivePage("dashboard")}
              storageScope={authenticatedUser?.id ?? null}
            />
          ) : activePage === "ict-analysis" ? (
            <ICTAnalysisPage
              datasets={datasets}
              dataset={selectedDataset}
              bars={chartBars}
              isLoadingBars={isLoadingBars}
              isReadOnly={isReadOnly}
              onSelectDataset={(id) => { clearCurrentResult(); setReplayIndex(null); setIsReplayPlaying(false); setSelectedDatasetId(id); }}
              onSelectTimeframe={selectChartTimeframe}
              onGoDashboard={() => setActivePage("dashboard")}
            />
          ) : activePage === "market-analysis" ? (
            <MarketAnalysisPage
              datasets={datasets}
              dataset={selectedDataset}
              bars={chartBars}
              volumeSource={datasetVolumeSource}
              isLoadingBars={isLoadingBars}
              hasMoreBars={hasMoreBars && !isReplay}
              isLoadingOlderBars={isLoadingOlderBars}
              onLoadOlderHistory={() => { if (selectedDataset && !isReplay) void loadOlderBars(selectedDataset.id); }}
              indicators={isReplay ? [] : effectiveDashboardIndicators}
              indicatorConfigs={indicatorConfigs}
              signalMarkers={!isReplay && selectedDataset && signalMarkersDatasetId === selectedDataset.id && signalMarkersStrategySignature === JSON.stringify(buildStrategy()) ? signalMarkers : []}
              trades={!isReplay && latestRun && selectedDataset && latestRun.dataset_id === selectedDataset.id && latestRunStrategySignature === JSON.stringify(buildStrategy()) ? trades : (!isReplay && selectedLiveSession?.latest_dataset_id === selectedDatasetId ? liveChartTrades : [])}
              chartStyle={chartStyle}
              showSessions={showSessions}
              backtests={backtests}
              latestRun={latestRun}
              equity={equity}
              onSelectDataset={(id) => { clearCurrentResult(); setReplayIndex(null); setIsReplayPlaying(false); setSelectedDatasetId(id); }}
              onGoDashboard={() => setActivePage("dashboard")}
            />
          ) : activePage === "dashboard" ? (
            <>
          <ExecutiveDashboard
            dataset={selectedDataset}
            datasets={datasets}
            bars={chartBars}
            volumeSource={datasetVolumeSource}
            systemStatus={systemStatus}
            mt5Status={mt5SnapshotStatus}
            liveQuote={activeLiveQuote}
            liveBar={activeLiveQuote?.state === "QUOTE_AVAILABLE" && liveFeedConnection === "CONNECTED" && activeLiveQuote.current_bar ? toLiveMarketBar(activeLiveQuote.current_bar) : null}
            feedState={liveFeedConnection}
            previewMode={showReferencePreview}
            previewTimeframe={previewTimeframe}
            chartStyle={chartStyle}
            priceAlerts={chartAlerts}
            isReplay={isReplay}
            replayPosition={replayIndex ?? undefined}
            isLoadingBars={isLoadingBars}
            hasMoreBars={hasMoreBars && replayIndex === null}
            isLoadingOlderBars={isLoadingOlderBars}
            indicators={effectiveDashboardIndicators}
            selectedIndicators={selectedIndicators}
            indicatorConfigs={indicatorConfigs}
            showSessions={showSessions}
            comparisonOverlay={dashboardComparisonOverlay}
            screenshotTrigger={screenshotTrigger}
            onScreenshotCaptured={(ok) => setNotice({ kind: ok ? "success" : "error", text: ok ? "Chart PNG snapshot downloaded." : "Unable to capture chart screenshot." })}
            chartToolbar={
              <ReferenceChartToolbar
                datasets={datasets}
                selectedDataset={showReferencePreview ? null : selectedDataset}
                previewMode={showReferencePreview}
                activeTimeframeOverride={showReferencePreview ? previewTimeframe : undefined}
                chartStyle={chartStyle}
                  onAlertsChange={setChartAlerts}
                currentPrice={showReferencePreview ? 2710.81 : liveFeedConnection === "CONNECTED" && activeLiveQuote?.state === "QUOTE_AVAILABLE" ? (Number(activeLiveQuote.last ?? activeLiveQuote.bid) || null) : bars.length ? Number(bars[bars.length - 1].close) : null}
                selectedIndicators={selectedIndicators}
                onToggleIndicator={toggleChartIndicator}
                indicatorConfigs={indicatorConfigs}
                onUpdateIndicatorConfig={(key, patch) => setIndicatorConfigs((curr) => ({ ...curr, [key]: { ...(DEFAULT_INDICATOR_CONFIGS[key] ?? { period: 14, color: "#38BDF8" }), ...(curr[key] ?? {}), ...patch } }))}
                onResetIndicatorConfigs={() => { setIndicatorConfigs({ ...DEFAULT_INDICATOR_CONFIGS }); setNotice({ kind: "info", text: "Indicator parameters reset to defaults." }); }}
                showSessions={showSessions}
                onToggleSessions={() => setShowSessions((v) => !v)}
                comparisonTarget={comparisonTarget}
                onComparisonChange={setComparisonTarget}
                onCaptureScreenshot={() => setScreenshotTrigger((n) => n + 1)}
                onSelectDataset={(id) => { clearCurrentResult(); setReplayIndex(null); setIsReplayPlaying(false); setSelectedDatasetId(id); }}
                onTimeframeChange={selectChartTimeframe}
                isReplay={isReplay}
                isReplayPlaying={isReplayPlaying}
                replayPosition={replayIndex ?? 0}
                replayMaximum={Math.max(0, (showReferencePreview ? 120 : bars.length) - 1)}
                onReplayToggle={toggleReplay}
                onReplayPlayToggle={() => setIsReplayPlaying((current) => !current)}
                onReplayPositionChange={(index) => { setReplayIndex(index); setIsReplayPlaying(false); }}
                onFullscreen={toggleChartFullscreen}
                onPublish={publishChartLayout}
                onUndo={() => requestChartDrawing("undo")}
                onRedo={() => requestChartDrawing("redo")}
                onDrawingAction={requestChartDrawing}
                onNotice={(message) => setNotice({ kind: "info", text: message })}
                publishLabel="Publish"
              />
            }
            signals={!showReferencePreview && !isReplay && selectedDataset && signalMarkersDatasetId === selectedDataset.id && signalMarkersStrategySignature === JSON.stringify(buildStrategy()) ? signalMarkers : []}
            backtests={backtests}
            drawingCommand={drawingCommand}
            onSelectTimeframe={selectChartTimeframe}
            onToggleIndicator={toggleChartIndicator}
            onLoadOlderHistory={() => { if (selectedDataset && replayIndex === null) void loadOlderBars(selectedDataset.id); }}
            onChartFullscreen={toggleChartFullscreen}
            onRefresh={() => void handleRefresh()}
            onTogglePreview={toggleReferencePreview}
            onNotice={(message) => setNotice({ kind: "info", text: message })}
          />

          {showLegacyResearchWorkspace ? (
            <div className="reference-deferred-workspace">
              
          {systemError ? (
            <div className="banner banner-error" role="alert">
              <Icon name="alert" /><div><strong>اتصال به سرویس کامل نیست</strong><p>{systemError}</p><small>پس از اجرای API، وضعیت را دوباره بررسی کنید. هیچ قیمت زنده‌ای در این حالت نمایش داده نمی‌شود.</small></div>
              <button className="button button-secondary" type="button" onClick={handleRefresh} disabled={isRefreshing}>تلاش دوباره</button>
            </div>
          ) : null}

          {notice ? (
            <div className={`notice notice-${notice.kind}`} role="status">
              <span>{notice.kind === "success" ? <Icon name="check" /> : <Icon name={notice.kind === "error" ? "alert" : "file"} />}</span>
              <p>{notice.text}</p>
              <button type="button" aria-label="بستن پیام" onClick={() => setNotice(null)}>×</button>
            </div>
          ) : null}

          <section className="page-intro" id="overview">
            <div>
              <div className="eyebrow intro-eyebrow"><span className="live-square" /> محیط پژوهش <span className="eyebrow-separator">/</span> XAUUSD</div>
              <h1>مرکز فرمان بازار</h1>
              <p>داده معتبر را انتخاب کنید، کیفیت آن را بررسی کنید و یک بک‌تست قابل بازتولید اجرا کنید.</p>
            </div>
            <div className="intro-meta">
              <div className="mode-label"><span className="mode-dot" /> حالت پژوهش</div>
              <span>زمان استاندارد گزارش: UTC</span>
              <span>{liveFeedConnection === "CONNECTED" ? "MT5 · فید دریافت می‌شود" : "وضعیت فید در بخش چارت نمایش داده می‌شود"}</span>
              <div className="terminal-layout-actions" aria-label="کنترل‌های چیدمان محیط کار">
                <button type="button" className="terminal-layout-toggle" onClick={() => setShowIntelligenceRail((visible) => !visible)} aria-pressed={showIntelligenceRail}>{showIntelligenceRail ? "Hide intelligence" : "Show intelligence"}</button>
                <button type="button" className="terminal-layout-toggle" onClick={() => setShowMicrostructure((visible) => !visible)} aria-pressed={showMicrostructure}>{showMicrostructure ? "Hide microstructure" : "Show microstructure"}</button>
              </div>
            </div>
          </section>

          <div className={`terminal-dashboard-grid${showIntelligenceRail ? "" : " is-rail-hidden"}`} dir="ltr">
            <div className="terminal-chart-column" dir="rtl">
          <section className="panel chart-panel" id="market-chart">
            <div className="panel-header chart-panel-header">
              <SectionHeading eyebrow="PRICE ACTION · OHLC" title="محیط کار نمودار" detail="تاریخچه از Dataset منتخب و کندل باز از ترمینال MT5 می‌آید؛ قیمت، Bid/Ask و سن Feed مستقل نمایش داده می‌شود." icon="chart" />
              <div className="chart-toolbar">
                <label className="compact-select-wrap"><span>مجموعه‌داده</span><select value={selectedDatasetId} onChange={(event) => { clearCurrentResult(); setSelectedDatasetId(event.target.value); }} aria-label="Dataset فعال" disabled={!datasets.length}><option value="">انتخاب Dataset</option>{datasets.map((dataset) => <option key={dataset.id} value={dataset.id}>{dataset.name}</option>)}</select></label>
                <span className={`classification-badge ${dataIsSynthetic ? "classification-demo" : "classification-user"}`}>
                  {dataIsSynthetic ? "SYNTHETIC / QA" : dataIsMt5Snapshot ? "MT5 HISTORY + LIVE FEED" : selectedDataset ? "USER-SUPPLIED" : "NO DATA"}
                </span>
              </div>
            </div>
            {selectedDataset ? (
              <div className="chart-context-strip">
                <span className="symbol-chip">{selectedDataset.symbol}</span><span>{selectedDataset.timeframe}</span><i />
                {dataIsMt5Snapshot ? <span className="live-quote-strip">{activeLiveQuote ? <><bdi>Bid {activeLiveQuote.bid ? numberEn.format(Number(activeLiveQuote.bid)) : "—"}</bdi><bdi>Ask {activeLiveQuote.ask ? numberEn.format(Number(activeLiveQuote.ask)) : "—"}</bdi><bdi>Spread {activeLiveQuote.spread_price ? numberEn.format(Number(activeLiveQuote.spread_price)) : "—"}</bdi><StatusPill kind={activeLiveQuote.state === "QUOTE_AVAILABLE" && liveFeedConnection === "CONNECTED" ? "good" : "warning"}>{activeLiveQuote.state === "QUOTE_AVAILABLE" && liveFeedConnection === "CONNECTED" ? `Quote · ${formatNumber(activeLiveQuote.age_seconds, 0)}s` : activeLiveQuote.state === "STALE" ? "Quote قدیمی" : "بدون Quote تازه"}</StatusPill></> : <StatusPill kind="warning">بدون Quote تازه</StatusPill>}</span> : null}
                <span>بازه: {formatUtc(selectedDataset.start_time_utc)} — {formatUtc(selectedDataset.end_time_utc)}</span>
                <span className="context-spacer" />
                <span className="context-count">{formatNumber(bars.length)} از {formatNumber(barsTotal)} bars</span>
                {dataIsMt5Snapshot ? <StatusPill kind="muted">History: MT5 closed bars</StatusPill> : null}
                {selectedDataset.quality_status === "WARNING" ? <StatusPill kind="warning">هشدار کیفیت</StatusPill> : <StatusPill kind="good">ورود داده تأیید شد</StatusPill>}
              </div>
            ) : null}
            {selectedDataset && bars.length > 0 ? (
              <div className="chart-engine-row" role="group" aria-label="موتور نمودار">
                <div className="chart-engine-switch">
                  <button type="button" className={chartEngine === "LIGHTWEIGHT" ? "is-active" : ""} onClick={() => setChartEngine("LIGHTWEIGHT")}>نمودار کوانت</button>
                  <button type="button" className={chartEngine === "TRADINGVIEW_ADVANCED" ? "is-active" : ""} onClick={() => setChartEngine("TRADINGVIEW_ADVANCED")}>نمودار پیشرفته TradingView</button>
                </div>
                <span>Advanced Charts فقط با فایل رسمی مجاز در نصب محلی فعال می‌شود؛ در غیر این صورت Quant Chart در دسترس است.</span>
              </div>
            ) : null}
            {selectedDataset && bars.length > 0 ? (
              <div className="chart-signal-action-row">
                <span>سیگنال‌ها فقط پس از محاسبه‌ی موتور Quant و با نسخه‌ی Strategy منتخب روی نمودار نشان داده می‌شوند.</span>
                <button type="button" className="button button-secondary" onClick={() => void handleCalculateSignals()} disabled={isReadOnly || isCalculatingSignals || !selectedDataset}>
                  {isCalculatingSignals ? <span className="loading-ring loading-ring-small" /> : <Icon name="pulse" />}
                  {isCalculatingSignals ? "محاسبه سیگنال‌ها…" : "محاسبه سیگنال استراتژی"}
                </button>
              </div>
            ) : null}
            {selectedDataset && bars.length > 0 && chartEngine === "LIGHTWEIGHT" ? (
              <div className="chart-tools-row">
                <div className="indicator-picker" aria-label="انتخاب اندیکاتورهای محاسبه‌شده">
                  {INDICATOR_OPTIONS.map(([key, label]) => (
                    <label className="indicator-toggle" key={key}>
                      <input type="checkbox" checked={selectedIndicators.includes(key)} onChange={(event) => {
                        if (!event.target.checked) { setSelectedIndicators((current) => current.filter((item) => item !== key)); return; }
                        if (selectedIndicators.includes(key)) return;
                        if (selectedIndicators.length >= 10) { setNotice({ kind: "info", text: "برای هر درخواست حداکثر ۱۰ تعریف اندیکاتور انتخاب می‌شود." }); return; }
                        setSelectedIndicators((current) => current.includes(key) ? current : [...current, key]);
                      }} />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
                <div className="indicator-customizer" aria-label="تنظیم اندیکاتور سفارشی">
                  <label className="compact-select-wrap"><span>اندیکاتور</span><select className="text-input" value={customIndicatorKind} onChange={(event) => setCustomIndicatorKind(event.target.value as typeof customIndicatorKind)}><option value="EMA">EMA</option><option value="SMA">SMA</option><option value="RSI">RSI</option><option value="ATR">ATR</option></select></label>
                  <label className="compact-select-wrap"><span>دوره</span><input className="text-input numeric-input" type="number" min="2" max="500" value={customIndicatorPeriod} onChange={(event) => setCustomIndicatorPeriod(event.target.value)} /></label>
                  <button type="button" className="button button-secondary" onClick={() => { const key = `${customIndicatorKind}_${Number(customIndicatorPeriod)}`; if (!Number.isInteger(Number(customIndicatorPeriod)) || Number(customIndicatorPeriod) < 2 || Number(customIndicatorPeriod) > 500) { setNotice({ kind: "error", text: "Period اندیکاتور باید عدد صحیح بین ۲ تا ۵۰۰ باشد." }); return; } if (selectedIndicators.includes(key)) return; if (selectedIndicators.length >= 10) { setNotice({ kind: "info", text: "برای هر درخواست حداکثر ۱۰ تعریف اندیکاتور انتخاب می‌شود." }); return; } setSelectedIndicators((current) => current.includes(key) ? current : [...current, key]); }}>افزودن</button>
                  <label className="compact-select-wrap"><span>VWAP reset</span><select className="text-input" value={vwapReset} onChange={(event) => setVwapReset(event.target.value as typeof vwapReset)}><option value="SESSION">سشن محلی</option><option value="UTC_DAY">روز UTC</option></select></label>
                  <label className="compact-select-wrap"><span>شروع VWAP</span><input className="text-input" type="time" value={vwapSessionStart} onChange={(event) => setVwapSessionStart(event.target.value)} disabled={vwapReset === "UTC_DAY"} /></label>
                  <button type="button" className="button button-secondary" onClick={() => setSelectedIndicators([])} disabled={selectedIndicators.length === 0}>پاک‌کردن انتخاب</button>
                </div>
              </div>
            ) : null}
            {indicatorData && indicatorData.dataset_id === selectedDatasetId && indicatorData.notes.length ? <div className="chart-indicator-notes">{indicatorData.notes.map((item, index) => <span key={`${index}-${item}`}>{item}</span>)}</div> : null}
            {selectedDataset && bars.length > 0 ? (
              <div className="chart-history-toolbar">
                <span>تاریخچه به‌صورت صفحه‌ای بارگذاری می‌شود تا نمودار و API با دیتاست‌های بزرگ پایدار بمانند.</span>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => void loadOlderBars(selectedDataset.id)}
                  disabled={!hasMoreBars || isLoadingOlderBars || isLoadingBars}
                >
                  {isLoadingOlderBars ? <span className="loading-ring loading-ring-small" /> : <Icon name="clock" />}
                  {isLoadingOlderBars ? "در حال بارگذاری…" : hasMoreBars ? "بارگذاری تاریخچه قدیمی‌تر" : "تمام تاریخچه بارگذاری شده"}
                </button>
              </div>
            ) : null}
            <div className="chart-shell" style={{ height: `min(${chartHeight}px, 78vh)`, width: `${chartWidthPercent}%`, minWidth: 320, maxWidth: "100%", marginInline: "auto" }}>
              {!showReferencePreview && isLoadingBars ? <div className="chart-overlay-state"><span className="loading-ring" /><p>در حال بارگذاری کندل‌ها…</p></div> : null}
              {!isLoadingBars && bars.length && chartEngine === "TRADINGVIEW_ADVANCED" && selectedDataset ? (
                <TradingViewAdvancedChart
                  datasetId={selectedDataset.id}
                  symbol={selectedDataset.symbol}
                  timeframe={selectedDataset.timeframe}
                  datasetName={selectedDataset.name}
                  isLive={activeLiveQuote?.state === "QUOTE_AVAILABLE" && liveFeedConnection === "CONNECTED"}
                  height={chartHeight}
                  widthPercent={chartWidthPercent}
                  priceDigits={chartPriceDigits}
                  signalMarkers={signalMarkersDatasetId === selectedDataset.id && signalMarkersStrategySignature === JSON.stringify(buildStrategy()) ? signalMarkers : []}
                  trades={latestRun && latestRun.dataset_id === selectedDataset.id && latestRunStrategySignature === JSON.stringify(buildStrategy()) ? trades : (selectedLiveSession?.latest_dataset_id === selectedDataset.id ? liveChartTrades : [])}
                  onHeightChange={setChartHeight}
                  onWidthChange={setChartWidthPercent}
                />
              ) : null}
              {!isLoadingBars && bars.length > 0 && chartEngine === "LIGHTWEIGHT" && selectedDataset ? (
                <MarketChart
                  bars={bars}
                  volumeSource={datasetVolumeSource}
                  liveBar={activeLiveQuote !== null && activeLiveQuote.state === "QUOTE_AVAILABLE" && liveFeedConnection === "CONNECTED" && activeLiveQuote.current_bar ? toLiveMarketBar(activeLiveQuote.current_bar) : null}
                  ariaLabel="نمودار کندل OHLC تاریخی و کندل جاری MT5 برای Dataset انتخاب‌شده"
                  hasMoreHistory={hasMoreBars}
                  isLoadingOlderHistory={isLoadingOlderBars}
                  onLoadOlderHistory={() => {
                    if (selectedDataset) void loadOlderBars(selectedDataset.id);
                  }}
                  indicators={indicatorData?.dataset_id === selectedDataset.id ? indicatorData.series : []}
                  signalMarkers={signalMarkersDatasetId === selectedDataset.id && signalMarkersStrategySignature === JSON.stringify(buildStrategy()) ? signalMarkers : []}
                  trades={latestRun && latestRun.dataset_id === selectedDataset.id && latestRunStrategySignature === JSON.stringify(buildStrategy()) ? trades : (selectedLiveSession?.latest_dataset_id === selectedDataset.id ? liveChartTrades : [])}
                  height={chartHeight}
                  widthPercent={chartWidthPercent}
                  onHeightChange={setChartHeight}
                  onWidthChange={setChartWidthPercent}
                />
              ) : null}
              {!isLoadingBars && !bars.length ? (
                <div className="empty-chart-state"><span className="empty-chart-icon"><Icon name="chart" /></span><strong>هنوز داده‌ای برای رسم وجود ندارد</strong><p>یک CSV معتبر وارد کنید یا Fixture مصنوعی QA را بارگذاری کنید. این Fixture قیمت واقعی نیست.</p><button type="button" className="button button-primary" onClick={handleDemoFixture} disabled={isReadOnly || isLoadingDemo || systemStatus?.synthetic_demo_fixture === "DISABLED"}>{isLoadingDemo ? <span className="loading-ring loading-ring-small" /> : <Icon name="play" />}{isLoadingDemo ? "در حال بارگذاری…" : "بارگذاری Fixture آزمایشی"}</button></div>
              ) : null}
            </div>
            <div className="chart-footer">
              <div className="legend"><span className="legend-item"><i className="legend-up" /> صعودی</span><span className="legend-item"><i className="legend-down" /> نزولی</span><span className="legend-item"><i className="legend-unknown" /> حجم واقعی بازار ادعا نمی‌شود</span></div>
              <div className="latest-candle">آخرین کندل تأییدشده بسته: <b>{latestClosedBar ? formatUtc(latestClosedBar.timestamp_utc) : "موجود نیست"}</b><span>·</span> بسته‌شدن: <b>{latestClosedBar ? numberEn.format(Number(latestClosedBar.close)) : "—"}</b></div>
            </div>
          </section>
              {showMicrostructure ? <TerminalDataPanels dataset={selectedDataset} bars={bars} systemStatus={systemStatus} volumeSource={datasetVolumeSource} /> : null}
            </div>
            {showIntelligenceRail ? <TerminalIntelligenceRail
              dataset={selectedDataset}
              signals={selectedDataset && signalMarkersDatasetId === selectedDataset.id && signalMarkersStrategySignature === JSON.stringify(buildStrategy()) ? signalMarkers : []}
              strategyName={strategyName}
              systemStatus={systemStatus}
              isCalculating={isCalculatingSignals}
              canCalculate={Boolean(selectedDataset && bars.length > 0 && !isReadOnly)}
              onCalculate={() => void handleCalculateSignals()}
              onNotice={(message) => setNotice({ kind: "info", text: message })}
            /> : null}
          </div>

          <section className="stat-grid" aria-label="خلاصه وضعیت">
            <article className="stat-card">
              <div className="stat-topline"><span>Datasetهای ذخیره‌شده</span><span className="stat-icon"><Icon name="database" /></span></div>
              <div className="stat-value">{isLoading ? "…" : formatNumber(datasets.length)}</div>
              <div className="stat-foot"><span className="stat-neutral-dot" /> فایل‌های واردشده و Fixtureهای صریح</div>
            </article>
            <article className="stat-card">
              <div className="stat-topline"><span>کندل Dataset منتخب</span><span className="stat-icon"><Icon name="chart" /></span></div>
              <div className="stat-value">{selectedDataset ? formatNumber(selectedDataset.bar_count) : "—"}</div>
              <div className="stat-foot">{selectedDataset ? `${formatNumber(selectedDataset.quality_summary.closed_bars ?? 0)} کندل بسته‌شده در manifest` : "هنوز Dataset انتخاب نشده"}</div>
            </article>
            <article className="stat-card">
              <div className="stat-topline"><span>کیفیت داده</span><span className="stat-icon"><Icon name="shield" /></span></div>
              <div className="stat-value stat-value-text">{selectedDataset?.quality_status === "VALIDATED" ? "اعتبارسنجی‌شده" : selectedDataset?.quality_status === "WARNING" ? "نیازمند بررسی" : "نامشخص"}</div>
              <div className="stat-foot"><span className={`tiny-status ${selectedDataset?.quality_status === "VALIDATED" ? "tiny-good" : "tiny-warn"}`} />{selectedDataset ? `${Object.values(selectedDataset.quality_summary.issue_counts ?? {}).reduce((sum, value) => sum + value, 0)} مورد پرچم کیفیت` : "منبعی انتخاب نشده است"}</div>
            </article>
            <article className="stat-card">
              <div className="stat-topline"><span>اجراهای Backtest</span><span className="stat-icon"><Icon name="backtest" /></span></div>
              <div className="stat-value">{isLoading ? "…" : formatNumber(backtests.length)}</div>
              <div className="stat-foot"><span className="stat-neutral-dot" />نتایج ذخیره‌شده در دیتابیس محلی</div>
            </article>
          </section>

          <ForexFactoryCalendar />

          <section className="panel mt5-panel" id="mt5-section">
            <div className="panel-header">
              <SectionHeading
                eyebrow="READ-ONLY HOST AGENT"
                title="اتصال MetaTrader 5"
                detail="Agent ویندوزی MT5، Quote و کندل درحال‌تشکیل را جداگانه منتشر می‌کند و Snapshot کندل بسته را برای Forward Test وارد می‌کند؛ وضعیت اتصال و تازگی در API سنجیده می‌شود."
                icon="server"
              />
              <div className="mt5-status-pills">
                <StatusPill kind={mt5SnapshotStatus?.snapshot_state === "SNAPSHOT_AVAILABLE" ? "good" : "warning"}>
                  {mt5SnapshotStatus?.snapshot_state === "SNAPSHOT_AVAILABLE" ? "Snapshot موجود است" : "هنوز Sync ثبت نشده"}
                </StatusPill>
                <StatusPill kind={activeLiveQuote?.state === "QUOTE_AVAILABLE" && liveFeedConnection === "CONNECTED" ? "good" : liveFeedConnection === "ERROR" ? "bad" : "warning"}>{liveFeedConnection === "CONNECTED" && activeLiveQuote?.state === "QUOTE_AVAILABLE" ? "Quote زنده دریافت می‌شود" : liveFeedConnection === "CONNECTING" ? "در انتظار فید MT5" : liveFeedConnection === "ERROR" ? "خطای فید" : "فید زنده متصل نیست"}</StatusPill>
              </div>
            </div>
            <div className="mt5-panel-content">
              {mt5SnapshotStatus !== null && mt5SnapshotStatus.snapshot_state === "SNAPSHOT_AVAILABLE" ? (
                <div className="mt5-metadata-grid" aria-label="اطلاعات آخرین Snapshot MT5">
                  <div><span>نماد استاندارد</span><strong><bdi>{mt5SnapshotStatus.symbol ?? "—"}</bdi></strong></div>
                  <div><span>نماد بروکر</span><strong><bdi>{mt5SnapshotStatus.broker_symbol ?? "—"}</bdi></strong></div>
                  <div><span>تایم‌فریم</span><strong><bdi>{mt5SnapshotStatus.timeframe ?? "—"}</bdi></strong></div>
                  <div><span>تعداد کندل بسته</span><strong>{formatNumber(mt5SnapshotStatus.bar_count)}</strong></div>
                  <div><span>اندازه قرارداد / Lot</span><strong><bdi>{mt5SnapshotStatus.instrument_spec?.contract_size_units_per_lot ?? "نامشخص"}</bdi></strong></div>
                  <div><span>اندازه تیک / ارزش تیک</span><strong><bdi>{mt5SnapshotStatus.instrument_spec?.tick_size ?? "نامشخص"} / {mt5SnapshotStatus.instrument_spec?.tick_value ?? "نامشخص"}</bdi></strong></div>
                  <div><span>پوینت / تعداد رقم</span><strong><bdi>{mt5SnapshotStatus.instrument_spec?.point ?? "نامشخص"} / {mt5SnapshotStatus.instrument_spec?.digits ?? "نامشخص"}</bdi></strong></div>
                  <div><span>ارز پایه / سود / مارجین</span><strong><bdi>{[mt5SnapshotStatus.instrument_spec?.currency_base, mt5SnapshotStatus.instrument_spec?.currency_profit, mt5SnapshotStatus.instrument_spec?.currency_margin].map((value) => value ?? "?").join(" / ")}</bdi></strong></div>
                  <div><span>آخرین Snapshot ثبت‌شده (UTC)</span><strong><bdi>{formatUtc(mt5SnapshotStatus.last_snapshot_at ?? undefined)}</bdi></strong></div>
                  <div><span>سن Snapshot</span><strong>{mt5SnapshotStatus.snapshot_age_seconds == null ? "—" : `${formatNumber(mt5SnapshotStatus.snapshot_age_seconds, 0)} ثانیه`}</strong></div>
                  <div className="mt5-meta-wide"><span>نسخه ترمینال</span><strong><bdi>{mt5SnapshotStatus.terminal_version ?? "نامشخص"}</bdi></strong></div>
                  <div className="mt5-meta-wide"><span>شناسه Dataset</span><code>{mt5SnapshotStatus.dataset_id ?? "—"}</code></div>
                </div>
              ) : (
                <div className="mt5-no-snapshot">
                  <strong>هنوز هیچ Snapshot از MT5 وارد نشده است.</strong>
                  <p>برای شروع، ترمینال MT5 را روی همین Windows میزبان باز و به حساب/سرور بروکر وارد شوید؛ سپس Agent را مطابق دستورهای زیر اجرا کنید. در نبود Snapshot، قیمت زنده نمایش داده نمی‌شود.</p>
                </div>
              )}
              {mt5SnapshotStatus !== null && mt5SnapshotStatus.snapshot_state === "SNAPSHOT_AVAILABLE" &&
              mt5SnapshotStatus.dataset_id &&
              datasets.some((dataset) => dataset.id === mt5SnapshotStatus.dataset_id) ? (
                <div className="mt5-chart-action">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => {
                      clearCurrentResult();
                      setSelectedDatasetId(mt5SnapshotStatus.dataset_id ?? "");
                      document.getElementById("market-chart")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    disabled={selectedDatasetId === mt5SnapshotStatus.dataset_id}
                  >
                    <Icon name="chart" /> نمایش Snapshot در نمودار
                  </button>
                  <span>این اقدام داده ذخیره‌شده را انتخاب می‌کند؛ اتصال زنده ایجاد نمی‌کند.</span>
                </div>
              ) : null}
              <div className="mt5-agent-help">
                <div>
                  <strong>۱. بررسی اتصال خواندنی</strong>
                  <code>python -m mt5_agent.cli health</code>
                </div>
                <div>
                  <strong>۲. واردکردن Snapshot اولیه</strong>
                  <code>python -m mt5_agent.cli list-symbols --contains XAU</code>
                  <code>python -m mt5_agent.cli sync --symbol XAUUSD --broker-symbol XAUUSD --timeframe M1 --count 1000 --dry-run</code>
                  <code>python -m mt5_agent.cli sync --symbol XAUUSD --broker-symbol XAUUSD --timeframe M1 --count 1000</code>
                  <strong>۳. تداوم Forward Test با کندل‌های بسته</strong>
                  <code>python -m mt5_agent.cli watch --symbol XAUUSD --broker-symbol XAUUSD --timeframe M1 --count 1000 --interval-seconds 1 --snapshot-check-seconds 15</code>
                </div>
                <p>ابتدا خروجی list-symbols را بررسی کنید. مقدار broker-symbol باید دقیقاً با نام نماد موجود در ترمینال منطبق باشد؛ پسوندی مانند m فقط در صورت نمایش همان نام در فهرست مجاز است. پس از تأیید dry-run، گزینه را حذف کنید تا Snapshot ارسال شود. Agent گذرواژه حساب معاملاتی MT5 را نمی‌گیرد و سفارش ارسال نمی‌کند. منشأ Snapshot مستقل تأیید نمی‌شود و Snapshotها تغییرناپذیرند.</p>
              </div>
            </div>
          </section>

          <section className="panel dataset-panel" id="dataset-section">
            <div className="panel-header">
              <SectionHeading eyebrow="INGESTION · PROVENANCE" title="داده و کیفیت" detail="CSV واردشده با hash، timezone، طبقه‌بندی منشأ و بررسی قواعد OHLC ذخیره می‌شود." icon="database" />
              <button type="button" className="button button-secondary" onClick={handleRefresh} disabled={isRefreshing}><Icon name="refresh" />به‌روزرسانی</button>
            </div>
            <div className="dataset-grid">
              <form className="upload-card" onSubmit={handleUpload}>
                <div className="card-mini-heading"><span className="mini-heading-icon"><Icon name="upload" /></span><div><h3>واردسازی فایل CSV</h3><p>حداکثر ۲۵ مگابایت؛ UTF-8؛ OHLC و timestamp اجباری</p></div></div>
                <label className="field-label" htmlFor="dataset-name">نام Dataset</label>
                <input id="dataset-name" className="text-input" value={datasetName} onChange={(event) => setDatasetName(event.target.value)} maxLength={200} required />
                <label className="field-label" htmlFor="csv-file">فایل بازار</label>
                <div className="file-drop"><input id="csv-file" type="file" accept=".csv,text/csv" onChange={(event: ChangeEvent<HTMLInputElement>) => setSelectedFile(event.target.files?.[0] ?? null)} /><span className="file-drop-icon"><Icon name="file" /></span><span><b>{selectedFile?.name ?? "انتخاب فایل CSV"}</b><small>{selectedFile ? `${(selectedFile.size / 1024).toLocaleString("fa-IR", { maximumFractionDigits: 1 })} کیلوبایت` : "ستون‌ها: timestamp, open, high, low, close"}</small></span></div>
                <div className="form-row three-col">
                  <div><label className="field-label" htmlFor="upload-timeframe">تایم‌فریم فایل</label><select id="upload-timeframe" className="text-input" value={uploadTimeframe} onChange={(event) => setUploadTimeframe(event.target.value)}><option value="M1">M1</option><option value="M5">M5</option><option value="M15">M15</option><option value="M30">M30</option><option value="H1">H1</option><option value="H4">H4</option><option value="D1">D1</option></select></div>
                  <div><label className="field-label" htmlFor="source-tz">Timezone فایل</label><select id="source-tz" className="text-input" value={sourceTimezone} onChange={(event) => setSourceTimezone(event.target.value)}><option value="UTC">UTC</option><option value="Europe/Berlin">برلین</option><option value="Asia/Tehran">تهران</option><option value="America/New_York">نیویورک</option></select></div>
                  <div><label className="field-label" htmlFor="classification">طبقه‌بندی داده</label><select id="classification" className="text-input" value={classification} onChange={(event) => { const next = event.target.value as "USER_SUPPLIED" | "SYNTHETIC"; setClassification(next); setSourceLabel(next === "SYNTHETIC" ? "Synthetic user-provided CSV" : "User-supplied CSV; source not independently verified"); }}><option value="USER_SUPPLIED">ارسال‌شده توسط کاربر</option><option value="SYNTHETIC">مصنوعی / تستی</option></select></div>
                </div>
                <label className="field-label" htmlFor="source-label">برچسب منبع / توضیح منشأ</label>
                <input id="source-label" className="text-input" value={sourceLabel} onChange={(event) => setSourceLabel(event.target.value)} maxLength={200} required />
                <label className="check-row"><input type="checkbox" checked={allClosedConfirmed} onChange={(event) => setAllClosedConfirmed(event.target.checked)} /><span>تأیید می‌کنم تمام ردیف‌های فایل، کندل بسته‌شده‌اند.</span></label>
                <p className="field-hint">اگر ستون <code>is_closed</code> در CSV نباشد و این گزینه را انتخاب نکنید، وضعیت کندل نامعلوم می‌ماند و موتور بک‌تست آن را کنار می‌گذارد.</p>
                <button className="button button-primary button-full" type="submit" disabled={isReadOnly || isUploading}>{isUploading ? <span className="loading-ring loading-ring-small" /> : <Icon name="upload" />}{isUploading ? "در حال اعتبارسنجی و ذخیره…" : "اعتبارسنجی و واردسازی"}</button>
              </form>

              <div className="manifest-card">
                <div className="card-mini-heading"><span className="mini-heading-icon"><Icon name="shield" /></span><div><h3>Manifest دیتاست منتخب</h3><p>هویت و پوشش داده‌ای که نمودار و بک‌تست مصرف می‌کنند</p></div></div>
                {selectedDataset ? (
                  <>
                    <div className="manifest-title-row"><strong>{selectedDataset.name}</strong><StatusPill kind={selectedDataset.quality_status === "VALIDATED" ? "good" : "warning"}>{selectedDataset.quality_status}</StatusPill></div>
                    <dl className="manifest-list">
                      <div><dt>نماد / تایم‌فریم</dt><dd><bdi>{selectedDataset.symbol} / {selectedDataset.timeframe}</bdi></dd></div>
                      <div><dt>طبقه‌بندی</dt><dd>{selectedDataset.classification === "SYNTHETIC" ? "داده مصنوعی تستی" : "فایل کاربر؛ منبع تأیید مستقل نشده"}</dd></div>
                      <div><dt>ردیف / کندل بسته</dt><dd>{formatNumber(selectedDataset.bar_count)} / {formatNumber(selectedDataset.quality_summary.closed_bars ?? 0)}</dd></div>
                      <div><dt>Timezone منبع</dt><dd><bdi>{selectedDataset.source_timezone}</bdi></dd></div>
                      <div><dt>شروع UTC</dt><dd><bdi>{formatUtc(selectedDataset.start_time_utc)}</bdi></dd></div>
                      <div><dt>پایان UTC</dt><dd><bdi>{formatUtc(selectedDataset.end_time_utc)}</bdi></dd></div>
                      <div><dt>گپ زمانی</dt><dd>{formatNumber(selectedDataset.quality_summary.gap_count ?? 0)}</dd></div>
                    </dl>
                    <div className="hash-block"><span>Canonical SHA-256</span><code>{selectedDataset.canonical_sha256}</code><button type="button" className="text-action" onClick={() => void navigator.clipboard.writeText(selectedDataset.canonical_sha256).then(() => setNotice({ kind: "success", text: "Hash دیتاست کپی شد." })).catch(() => setNotice({ kind: "error", text: "دسترسی به کلیپ‌بورد در این مرورگر فعال نیست." }))}>کپی Hash</button></div>
                    {Object.keys(selectedDataset.quality_summary.issue_counts ?? {}).length ? <div className="quality-issues"><strong><Icon name="alert" /> موارد نیازمند بازبینی</strong>{Object.entries(selectedDataset.quality_summary.issue_counts ?? {}).map(([code, count]) => <div key={code}><span>{code}</span><b>{formatNumber(count)}</b></div>)}</div> : <div className="quality-clean"><Icon name="check" /><span>قواعد پایه CSV و OHLC بدون خطای ساختاری عبور کردند؛ این به معنی تضمین کیفیت منبع نیست.</span></div>}
                  </>
                ) : <div className="empty-small"><Icon name="database" /><strong>Manifest در دسترس نیست</strong><p>یک Dataset وارد کنید یا Fixture تستی را بسازید.</p><button className="text-action" type="button" onClick={handleDemoFixture} disabled={isReadOnly || isLoadingDemo}>بارگذاری Fixture</button></div>}
              </div>
            </div>
          </section>

          <section className="section-two-column" id="strategy-section">
            <article className="panel strategy-panel">
              <div className="panel-header panel-header-compact"><SectionHeading eyebrow="DECLARATIVE DSL · V1.0.0" title="آزمایشگاه استراتژی" detail="استراتژی‌های قطعی و محدود، فیلترهای قابل ترکیب و قوانین قابل اعتبارسنجی؛ بدون اجرای کد آزاد یا Pine Script." icon="strategy" /></div>
              <form className="strategy-form" onSubmit={(event) => { event.preventDefault(); void handleValidateStrategy(); }}>
                <fieldset className="strategy-choice-group saved-strategy-library"><legend>کتابخانه استراتژی‌های نسخه‌بندی‌شده</legend>
                  <label className="field-label" htmlFor="saved-strategy-id">استراتژی ذخیره‌شده</label>
                  <select id="saved-strategy-id" className="text-input" value={selectedSavedStrategyId} onChange={(event) => setSelectedSavedStrategyId(event.target.value)}>
                    <option value="">استراتژی جدید / ذخیره‌نشده</option>
                    {savedStrategies.map((item) => <option key={item.id} value={item.id}>{item.name} · v{item.latest_version}</option>)}
                  </select>
                  <label className="field-label" htmlFor="saved-strategy-version-id">نسخه ذخیره‌شده</label>
                  <select id="saved-strategy-version-id" className="text-input" value={selectedSavedStrategyVersionId} onChange={(event) => setSelectedSavedStrategyVersionId(event.target.value)} disabled={!savedStrategyVersions.length}>
                    <option value="">انتخاب نسخه</option>
                    {savedStrategyVersions.map((version) => <option key={version.id} value={version.id}>v{version.version_number} · {version.strategy_hash.slice(0, 12)}</option>)}
                  </select>
                  <div className="form-row">
                    <button type="button" className="button button-secondary" disabled={!selectedSavedStrategyVersionId} onClick={() => { const version = savedStrategyVersions.find((candidate) => candidate.id === selectedSavedStrategyVersionId); if (version) applyStrategySpec(version.strategy_spec); }}>بارگذاری نسخه انتخاب‌شده</button>
                    <button type="button" className="button button-secondary" onClick={() => { setSelectedSavedStrategyId(""); setSelectedSavedStrategyVersionId(""); setStrategyName("EMA Crossover — Research"); setNotice({ kind: "info", text: "فرم برای ساخت استراتژی مستقل آماده شد؛ نسخه‌های قبلی دست‌نخورده باقی می‌مانند." }); }}>استراتژی جدید</button>
                  </div>
                  <p className="field-hint">ذخیره هر تغییر یک نسخه immutable با Strategy Hash می‌سازد؛ بک‌تست‌ها نیز Spec و Hash خود را نگه می‌دارند.</p>
                </fieldset>
                <label className="field-label" htmlFor="strategy-name">نام نسخه استراتژی</label>
                <input id="strategy-name" className="text-input" value={strategyName} onChange={(event) => setStrategyName(event.target.value)} minLength={2} maxLength={200} required />
                <label className="field-label" htmlFor="strategy-type">نوع استراتژی</label>
                <select id="strategy-type" className="text-input" value={strategyType} onChange={(event) => setStrategyType(event.target.value as StrategySpec["strategy_type"])}>
                  {STRATEGY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <div className="form-row">
                  <div><label className="field-label" htmlFor="lookback-period">Lookback (کندل)</label><input id="lookback-period" className="text-input numeric-input" type="number" min="2" max="1000" value={lookbackPeriod} onChange={(event) => setLookbackPeriod(event.target.value)} required /></div>
                  <div><label className="field-label" htmlFor="momentum-threshold">آستانه شتاب (bps)</label><input id="momentum-threshold" className="text-input numeric-input" type="number" min="0.01" max="5000" step="0.1" value={momentumThresholdBps} onChange={(event) => setMomentumThresholdBps(event.target.value)} required /></div>
                </div>
                <div className="form-row">
                  <div><label className="field-label" htmlFor="atr-period">دوره ATR</label><input id="atr-period" className="text-input numeric-input" type="number" min="2" max="200" value={atrPeriod} onChange={(event) => setAtrPeriod(event.target.value)} required /></div>
                  <div><label className="field-label" htmlFor="price-action-pattern">الگوی Price Action</label><select id="price-action-pattern" className="text-input" value={priceActionPattern} onChange={(event) => setPriceActionPattern(event.target.value as typeof priceActionPattern)}><option value="BOTH">Engulfing + Pin Bar</option><option value="ENGULFING">Engulfing</option><option value="PIN_BAR">Pin Bar</option></select></div>
                </div>
                <div className="form-row">
                  <div><label className="field-label" htmlFor="orb-start">شروع ORB</label><input id="orb-start" className="text-input" type="time" value={orbSessionStart} onChange={(event) => setOrbSessionStart(event.target.value)} required /></div>
                  <div><label className="field-label" htmlFor="orb-duration">مدت ORB (دقیقه)</label><input id="orb-duration" className="text-input numeric-input" type="number" min="5" max="240" step="5" value={orbDurationMinutes} onChange={(event) => setOrbDurationMinutes(event.target.value)} required /></div>
                </div>
                <div className="form-row">
                  <div><label className="field-label" htmlFor="session-timezone">Timezone سشن (IANA / با DST)</label><select id="session-timezone" className="text-input" value={sessionTimezone} onChange={(event) => setSessionTimezone(event.target.value)}><option value="America/New_York">نیویورک</option><option value="Europe/London">لندن</option><option value="UTC">UTC</option><option value="Europe/Berlin">برلین</option></select></div>
                  <div><label className="field-label" htmlFor="previous-period">سطح دوره قبل</label><select id="previous-period" className="text-input" value={previousPeriod} onChange={(event) => setPreviousPeriod(event.target.value as typeof previousPeriod)}><option value="DAY">روز قبل (PDH/PDL)</option><option value="WEEK">هفته قبل (PWH/PWL)</option></select></div>
                </div>
                <div><label className="field-label" htmlFor="equal-high-tolerance">تلورانس Equal High/Low (ATR ×)</label><input id="equal-high-tolerance" className="text-input numeric-input" type="number" min="0.01" max="5" step="0.01" value={equalityToleranceAtr} onChange={(event) => setEqualityToleranceAtr(event.target.value)} required /></div>
                <div className="form-row">
                  <div><label className="field-label" htmlFor="sl-atr">Stop Loss (ATR ×، اختیاری)</label><input id="sl-atr" className="text-input numeric-input" type="number" min="0.1" max="100" step="0.1" value={stopLossAtrMultiple} onChange={(event) => setStopLossAtrMultiple(event.target.value)} placeholder="خالی = غیرفعال" /></div>
                  <div><label className="field-label" htmlFor="tp-atr">Take Profit (ATR ×، اختیاری)</label><input id="tp-atr" className="text-input numeric-input" type="number" min="0.1" max="100" step="0.1" value={takeProfitAtrMultiple} onChange={(event) => setTakeProfitAtrMultiple(event.target.value)} placeholder="خالی = غیرفعال" /></div>
                </div>
                {strategyType === "STRATEGY_MIX" ? <fieldset className="strategy-choice-group"><legend>مؤلفه‌های Mix (حداقل دو مورد)</legend><div className="strategy-check-grid">{LEAF_STRATEGIES.map(([value, label]) => <label className="check-row" key={value}><input type="checkbox" checked={enabledMixComponents.includes(value)} onChange={(event) => toggleMixComponent(value, event.target.checked)} /><span>{label}</span></label>)}</div><div className="mix-component-parameter-list">{enabledMixComponents.map((type) => { const item = LEAF_STRATEGIES.find(([candidate]) => candidate === type); return renderMixComponentParameters(type, item?.[1] ?? type); })}</div><div className="form-row"><div><label className="field-label" htmlFor="combination-mode">قانون ترکیب</label><select id="combination-mode" className="text-input" value={combinationMode} onChange={(event) => setCombinationMode(event.target.value as typeof combinationMode)}><option value="ALL">ALL · همه تأیید کنند</option><option value="ANY">ANY · یک تأیید کافی</option><option value="N_OF_M">N of M · حداقل تعداد</option></select></div><div><label className="field-label" htmlFor="min-confirmations">حداقل تأیید</label><input id="min-confirmations" className="text-input numeric-input" type="number" min="1" max="8" value={minConfirmations} onChange={(event) => setMinConfirmations(event.target.value)} required /></div></div></fieldset> : null}
                <fieldset className="strategy-choice-group"><legend>فیلترهای هوشمند قابل ترکیب</legend><div className="strategy-check-grid">{FILTER_OPTIONS.map(([value, label]) => <label className="check-row" key={value}><input type="checkbox" checked={enabledFilters.includes(value)} onChange={(event) => setEnabledFilters((current) => event.target.checked ? [...new Set([...current, value])] : current.filter((item) => item !== value))} /><span>{label}</span></label>)}</div><div className="form-row"><div><label className="field-label" htmlFor="filter-combination-mode">ترکیب فیلترها</label><select id="filter-combination-mode" className="text-input" value={filterCombinationMode} onChange={(event) => setFilterCombinationMode(event.target.value as typeof filterCombinationMode)}><option value="ALL">ALL · همه فیلترها</option><option value="ANY">ANY · حداقل یکی</option><option value="N_OF_M">N of M · حداقل تعداد</option></select></div><div><label className="field-label" htmlFor="filter-min-confirmations">حداقل عبور فیلتر</label><input id="filter-min-confirmations" className="text-input numeric-input" type="number" min="1" max={Math.max(1, enabledFilters.length)} value={filterMinConfirmations} onChange={(event) => setFilterMinConfirmations(event.target.value)} disabled={filterCombinationMode !== "N_OF_M" || enabledFilters.length === 0} /></div></div><p className="field-hint">فیلترها مستقل و قابل ترکیب‌اند. ALL همه را الزام می‌کند، ANY عبور از یکی را کافی می‌داند و N of M به حداقل تعداد عبور نیاز دارد.</p>
                  {enabledFilters.includes("EMA_TREND") ? <div className="form-row"><div><label className="field-label" htmlFor="filter-fast-period">EMA سریع فیلتر</label><input id="filter-fast-period" className="text-input numeric-input" type="number" min="2" max="500" value={filterFastPeriod} onChange={(event) => setFilterFastPeriod(event.target.value)} /></div><div><label className="field-label" htmlFor="filter-slow-period">EMA آهسته فیلتر</label><input id="filter-slow-period" className="text-input numeric-input" type="number" min="3" max="1000" value={filterSlowPeriod} onChange={(event) => setFilterSlowPeriod(event.target.value)} /></div></div> : null}
                  {enabledFilters.includes("RSI_RANGE") ? <div className="form-row"><div><label className="field-label" htmlFor="filter-rsi-min">حداقل RSI</label><input id="filter-rsi-min" className="text-input numeric-input" type="number" min="0" max="100" step="0.5" value={filterRsiMin} onChange={(event) => setFilterRsiMin(event.target.value)} /></div><div><label className="field-label" htmlFor="filter-rsi-max">حداکثر RSI</label><input id="filter-rsi-max" className="text-input numeric-input" type="number" min="0" max="100" step="0.5" value={filterRsiMax} onChange={(event) => setFilterRsiMax(event.target.value)} /></div></div> : null}
                  {enabledFilters.some((item) => item === "ATR_MIN" || item === "ATR_MAX") ? <div><label className="field-label" htmlFor="filter-atr-threshold">آستانه ATR (واحد قیمت XAUUSD)</label><input id="filter-atr-threshold" className="text-input numeric-input" type="number" min="0.00000001" step="any" value={filterAtrThreshold} onChange={(event) => setFilterAtrThreshold(event.target.value)} /><p className="field-hint">این مقدار واحد قیمت است، نه درصد. برای M1/M15 آستانه را با دامنه واقعی همان تایم‌فریم تنظیم کن؛ صفر به‌عنوان فیلتر فعال و معنادار در نظر گرفته نمی‌شود.</p></div> : null}
                  {enabledFilters.includes("SESSION") ? <div className="form-row"><div><label className="field-label" htmlFor="filter-session-start">شروع سشن</label><input id="filter-session-start" className="text-input" type="time" value={filterSessionStart} onChange={(event) => setFilterSessionStart(event.target.value)} /></div><div><label className="field-label" htmlFor="filter-session-end">پایان سشن</label><input id="filter-session-end" className="text-input" type="time" value={filterSessionEnd} onChange={(event) => setFilterSessionEnd(event.target.value)} /></div></div> : null}
                  {enabledFilters.includes("KILL_ZONE") ? <div><label className="field-label" htmlFor="filter-kill-zone">منطقه کلیدی</label><select id="filter-kill-zone" className="text-input" value={filterKillZone} onChange={(event) => setFilterKillZone(event.target.value as typeof filterKillZone)}><option value="LONDON">لندن</option><option value="NEW_YORK">نیویورک</option><option value="LONDON_NEW_YORK_OVERLAP">هم‌پوشانی لندن و نیویورک</option></select></div> : null}
                  {enabledFilters.includes("REGIME") ? <div className="form-row"><div><label className="field-label" htmlFor="filter-regime-mode">رژیم مورد قبول</label><select id="filter-regime-mode" className="text-input" value={filterRegimeMode} onChange={(event) => setFilterRegimeMode(event.target.value as typeof filterRegimeMode)}><option value="TRENDING">رونددار هم‌جهت</option><option value="RANGING">رنج / فاصله کم EMA</option></select></div><div><label className="field-label" htmlFor="filter-regime-threshold">آستانه فاصله EMA / ATR</label><input id="filter-regime-threshold" className="text-input numeric-input" type="number" min="0.01" max="10" step="0.05" value={filterRegimeThresholdAtr} onChange={(event) => setFilterRegimeThresholdAtr(event.target.value)} /></div></div> : null}
                </fieldset>
                {(strategyType === "VWAP_MEAN_REVERSION" || enabledFilters.includes("VWAP_SIDE") || (strategyType === "STRATEGY_MIX" && enabledMixComponents.includes("VWAP_MEAN_REVERSION"))) ? <div className="form-row"><div><label className="field-label" htmlFor="vwap-deviation-atr">فاصله VWAP (ATR ×)</label><input id="vwap-deviation-atr" className="text-input numeric-input" type="number" min="0.01" max="10" step="0.05" value={vwapDeviationAtr} onChange={(event) => setVwapDeviationAtr(event.target.value)} /></div><div><label className="field-label" htmlFor="strategy-vwap-reset">VWAP reset / start</label><div className="form-row"><select id="strategy-vwap-reset" className="text-input" value={vwapReset} onChange={(event) => setVwapReset(event.target.value as typeof vwapReset)}><option value="SESSION">Session</option><option value="UTC_DAY">روز UTC</option></select><input aria-label="VWAP session start" className="text-input" type="time" value={vwapSessionStart} onChange={(event) => setVwapSessionStart(event.target.value)} disabled={vwapReset === "UTC_DAY"} /></div></div></div> : null}
                <div className="form-row">
                  <div><label className="field-label" htmlFor="fast-period">EMA سریع</label><input id="fast-period" className="text-input numeric-input" inputMode="numeric" type="number" min="2" max="500" value={fastPeriod} onChange={(event) => setFastPeriod(event.target.value)} required /></div>
                  <div><label className="field-label" htmlFor="slow-period">EMA آهسته</label><input id="slow-period" className="text-input numeric-input" inputMode="numeric" type="number" min="3" max="1000" value={slowPeriod} onChange={(event) => setSlowPeriod(event.target.value)} required /></div>
                </div>
                <label className="field-label" htmlFor="direction-mode">جهت مجاز پوزیشن</label>
                <select id="direction-mode" className="text-input" value={directionMode} onChange={(event) => setDirectionMode(event.target.value as "LONG_ONLY" | "LONG_SHORT")}><option value="LONG_ONLY">فقط Long؛ سیگنال نزولی = خروج</option><option value="LONG_SHORT">Long / Short؛ با کراس معکوس</option></select>
                <div className="spec-summary"><span className="spec-summary-icon"><Icon name="file" /></span><div><strong>StrategySpec ساختاریافته</strong><p><bdi>{selectedDataset?.symbol ?? "XAUUSD"} · {selectedDataset?.timeframe ?? "M1"}</bdi> · سیگنال در بسته‌شدن کندل، اجرا در Open کندل بعد</p></div><span className="spec-version">v1.0.0</span></div>
                <div className="form-row strategy-actions-row">
                  <button type="submit" className="button button-secondary" disabled={isReadOnly || isValidating || !selectedDataset}>{isValidating ? <span className="loading-ring loading-ring-small" /> : <Icon name="check" />}{isValidating ? "در حال اعتبارسنجی…" : "اعتبارسنجی Spec"}</button>
                  <button type="button" className="button button-primary" onClick={() => void handleSaveStrategy()} disabled={isReadOnly || isSavingStrategy}>{isSavingStrategy ? <span className="loading-ring loading-ring-small" /> : <Icon name="file" />}{isSavingStrategy ? "در حال ذخیره…" : selectedSavedStrategyId ? "ذخیره نسخه جدید" : "ذخیره استراتژی"}</button>
                </div>
                {validation ? <div className="validation-box"><StatusPill kind={validation.valid ? "good" : "bad"}>{validation.valid ? "Spec معتبر" : "Spec نامعتبر"}</StatusPill><p>هش استراتژی: <code>{validation.strategy_hash.slice(0, 20)}…</code></p><p>ماژول‌های پیاده‌شده: {validation.implemented_capabilities.join(", ")}</p><p>اجرا نمی‌شوند: {validation.unsupported_capabilities.join(", ")}</p></div> : null}
              </form>
            </article>

            <article className="panel risk-panel">
              <div className="panel-header panel-header-compact"><SectionHeading eyebrow="COST MODEL · EXPLICIT INPUTS" title="مدل اجرا و هزینه" detail="اندازه قرارداد و هزینه‌های بروکر به‌صورت خودکار حدس زده نمی‌شوند." icon="shield" /></div>
              <form className="execution-form" onSubmit={handleBacktest}>
                <div className="form-row">
                  <div><label className="field-label" htmlFor="capital">سرمایه اولیه (USD)</label><input id="capital" className="text-input numeric-input" type="number" min="0.01" step="0.01" value={startingCapital} onChange={(event) => setStartingCapital(event.target.value)} required /></div>
                  <div><label className="field-label" htmlFor="lots">حجم (Lot)</label><input id="lots" className="text-input numeric-input" type="number" min="0.000001" step="0.01" value={quantityLots} onChange={(event) => setQuantityLots(event.target.value)} required /></div>
                </div>
                <label className="field-label" htmlFor="contract-size">اندازه قرارداد (واحد به ازای هر Lot) <span className="required-mark">الزامی</span></label>
                <input id="contract-size" className="text-input numeric-input" type="number" min="0.000001" step="any" placeholder="از مشخصات بروکر وارد کنید" value={contractSize} onChange={(event) => setContractSize(event.target.value)} required />
                <div className="form-row three-col">
                  <div><label className="field-label" htmlFor="spread">Spread (قیمت)</label><input id="spread" className="text-input numeric-input" type="number" min="0" step="any" placeholder="الزامی" value={spread} onChange={(event) => setSpread(event.target.value)} required /></div>
                  <div><label className="field-label" htmlFor="slippage">لغزش قیمت / هر سمت</label><input id="slippage" className="text-input numeric-input" type="number" min="0" step="any" placeholder="الزامی" value={slippage} onChange={(event) => setSlippage(event.target.value)} required /></div>
                  <div><label className="field-label" htmlFor="commission">کارمزد / لات / هر سمت</label><input id="commission" className="text-input numeric-input" type="number" min="0" step="any" placeholder="الزامی" value={commission} onChange={(event) => setCommission(event.target.value)} required /></div>
                </div>
                <div className="assumption-callout"><Icon name="alert" /><span>مدل اجرای شبیه‌سازی‌شده است. SL/TP مبتنی بر ATR در صورت فعال‌شدن اعمال می‌شود؛ Swap، Margin، Partial Fill و لغزش وابسته به حجم تیک همچنان مدل نشده‌اند. سفارش واقعی ارسال نمی‌شود.</span></div>
                <button type="button" className="text-action qa-assumption-button" onClick={applyQaAssumptions}>پرکردن مقادیر سناریوی QA (فرضی)</button>
                <button type="submit" className="button button-primary button-full" disabled={isReadOnly || isRunningBacktest || !selectedDataset}>{isRunningBacktest ? <span className="loading-ring loading-ring-small" /> : <Icon name="play" />}{isRunningBacktest ? "در حال اجرای موتور بک‌تست…" : "اجرای بک‌تست تاریخی و ذخیره نتایج"}</button>
                <button type="button" className="button button-secondary button-full" onClick={() => void handleStartForwardTest()} disabled={isReadOnly || isStartingForward || !dataIsMt5Snapshot}>{isStartingForward ? <span className="loading-ring loading-ring-small" /> : <Icon name="pulse" />}{isStartingForward ? "در حال ساخت جلسه…" : "شروع Live Forward Test (MT5 read-only)"}</button>
                {!dataIsMt5Snapshot ? <p className="field-hint">برای Forward Test باید دیتاست MT5 داشته باشید. ابتدا یک Snapshot اولیه از Agent ثبت کنید؛ سپس Agent در حالت watch کندل‌های بسته‌شده جدید را وارد می‌کند.</p> : null}
              </form>
            </article>
          </section>

          <section className="panel results-panel" id="backtest-section">
            <div className="panel-header">
              <SectionHeading eyebrow="DETERMINISTIC ENGINE · RESULTS" title="استودیوی بک‌تست" detail="نتیجه به Dataset hash، Strategy hash، مدل هزینه و نسخه موتور متصل است." icon="backtest" />
              {latestRun ? <StatusPill kind="good">ذخیره شد · Engine {latestRun.engine_version}</StatusPill> : <StatusPill kind="muted">در انتظار اجرا</StatusPill>}
            </div>
            {latestRun ? (
              <>
                <div className="result-run-strip"><span><b>شناسه اجرا</b><code>{latestRun.id}</code></span><span><b>شناسه مجموعه‌داده</b><code>{latestRun.dataset_id.slice(0, 12)}…</code></span><span><b>هش مجموعه‌داده</b><code>{latestRun.dataset_hash.slice(0, 20)}…</code></span><span><b>هش استراتژی</b><code>{latestRun.strategy_hash.slice(0, 20)}…</code></span><span><b>تعداد کندل</b><strong>{formatNumber(latestRun.bar_count)}</strong></span></div>
                {latestRun.metrics.dataset_classification === "SYNTHETIC" ? <div className="banner banner-demo"><Icon name="alert" /><span>این گزارش روی داده مصنوعی اجرا شده است و هیچ نتیجه‌ای از بازار واقعی XAU/USD را نشان نمی‌دهد.</span></div> : null}
                <div className="run-assumptions-grid" aria-label="مشخصات ذخیره‌شده استراتژی و اجرای بک‌تست">
                  <span><b>استراتژی</b><strong>{latestRun.strategy_spec.strategy_type} · {latestRun.strategy_spec.direction_mode} · {latestRun.strategy_spec.combination_mode}</strong></span>
                  <span><b>سرمایه اولیه</b><strong><bdi>{numberEn.format(Number(latestRun.execution_model.starting_capital))} {latestRun.execution_model.quote_currency}</bdi></strong></span>
                  <span><b>اندازه پوزیشن</b><strong><bdi>{latestRun.execution_model.quantity_lots} Lot × {latestRun.execution_model.contract_size_units_per_lot}</bdi></strong></span>
                  <span><b>اسپرد</b><strong><bdi>{latestRun.execution_model.spread_price}</bdi></strong></span>
                  <span><b>لغزش قیمت / هر سمت</b><strong><bdi>{latestRun.execution_model.slippage_price_per_side}</bdi></strong></span>
                  <span><b>کارمزد / لات / هر سمت</b><strong><bdi>{latestRun.execution_model.commission_per_lot_per_side} {latestRun.execution_model.quote_currency}</bdi></strong></span>
                </div>
                <div className="result-metrics">
                  <div className="result-metric"><span>Net P&amp;L</span><strong className={Number(latestRun.metrics.net_pnl) >= 0 ? "positive-value" : "negative-value"}>{formatNumber(latestRun.metrics.net_pnl)} <small>{String(latestRun.metrics.quote_currency ?? "USD")}</small></strong><small>پس از Commission</small></div>
                  <div className="result-metric"><span>Total Return</span><strong>{formatNumber(latestRun.metrics.total_return_pct)}<small>%</small></strong><small>نسبت به سرمایه اولیه</small></div>
                  <div className="result-metric"><span>نرخ برد</span><strong>{formatNumber(latestRun.metrics.win_rate_pct)}<small>%</small></strong><small>{formatNumber(latestRun.metrics.win_count)} برد · {formatNumber(latestRun.metrics.loss_count)} باخت</small></div>
                  <div className="result-metric"><span>ضریب سود (خالص)</span><strong>{formatNumber(latestRun.metrics.profit_factor_net)}</strong><small>در صورت نبود زیان، Null</small></div>
                  <div className="result-metric"><span>حداکثر افت سرمایه</span><strong className="negative-value">{formatNumber(latestRun.metrics.max_drawdown_pct)}<small>%</small></strong><small>{formatNumber(latestRun.metrics.max_drawdown)} واحد ارز مظنه</small></div>
                  <div className="result-metric"><span>معاملات / امید ریاضی</span><strong>{formatNumber(latestRun.trade_count)}</strong><small>{formatNumber(latestRun.metrics.expectancy_net_per_trade)} خالص به‌ازای معامله</small></div>
                </div>
                <div className="result-chart-title"><div><h3>منحنی ارزش حساب</h3><p>ارزش حساب در هر کندل؛ Drawdown با قیمت‌گذاری خروج فرضی پوزیشن باز لحاظ شده است.</p></div><span className="result-legend"><i /> ارزش خالص حساب</span></div>
                {equity.length ? <EquityCurveChart points={equity} /> : <div className="empty-small">منحنی Equity برای این اجرا در دسترس نیست.</div>}
                <div className="table-header"><div><h3>دفتر معاملات</h3><p>نمایش حداکثر ۱۰۰ معامله اول؛ کل معاملات در سرور ذخیره شده‌اند.</p></div><span>{formatNumber(latestRun.trade_count)} معامله</span></div>
                <div className="table-scroll"><table className="data-table"><thead><tr><th>#</th><th>جهت</th><th>ورود UTC</th><th>خروج UTC</th><th>قیمت ورود</th><th>قیمت خروج</th><th>مدت (کندل)</th><th>کمیسیون</th><th>Net P&amp;L</th></tr></thead><tbody>{trades.map((trade) => <tr key={trade.sequence}><td>{formatNumber(trade.sequence)}</td><td><span className={`direction-chip ${trade.direction === "LONG" ? "direction-long" : "direction-short"}`}>{trade.direction}</span></td><td><bdi>{formatUtc(trade.entry_time_utc)}</bdi></td><td><bdi>{formatUtc(trade.exit_time_utc)}</bdi></td><td><bdi>{numberEn.format(Number(trade.entry_price))}</bdi></td><td><bdi>{numberEn.format(Number(trade.exit_price))}</bdi></td><td>{formatNumber(trade.duration_bars)}</td><td>{formatNumber(trade.commission)}</td><td className={Number(trade.net_pnl) >= 0 ? "positive-value" : "negative-value"}>{formatNumber(trade.net_pnl)}</td></tr>)}</tbody></table></div>
                <div className="methodology-note"><Icon name="file" /><div><strong>تفسير روش</strong><p>{String((latestRun.metrics.execution_assumptions as Record<string, unknown> | undefined)?.signal_timing ?? "سیگنال فقط از اطلاعات کندل بسته‌شده ساخته می‌شود و در Open کندل بعد اجرا می‌شود.")}</p><p>{String((latestRun.metrics.execution_assumptions as Record<string, unknown> | undefined)?.end_of_test ?? "پوزیشن باز در پایان بازه بسته می‌شود.")}</p></div></div>
              </>
            ) : (
              <div className="empty-results"><span className="empty-results-icon"><Icon name="backtest" /></span><strong>نتیجه‌ای برای نمایش انتخاب نشده است</strong><p>یک Dataset انتخاب کنید، StrategySpec را اعتبارسنجی کنید و مدل هزینه را صریح وارد کنید تا نتیجه قابل‌ردیابی ذخیره شود.</p><div className="empty-result-steps"><span><i>01</i> انتخاب داده</span><span><i>02</i> تعریف قوانین</span><span><i>03</i> تعیین هزینه</span><span><i>04</i> اجرای بک‌تست</span></div></div>
            )}
          </section>

          <section className="panel live-forward-panel" id="live-forward-section">
            <div className="panel-header panel-header-compact">
              <SectionHeading eyebrow="FORWARD TEST · CLOSED BARS ONLY" title="اجرای زنده آزمایشی / معاملات کاغذی" detail="این حالت سفارش نمی‌فرستد؛ Quote و کندل باز MT5 را به نمودار Push می‌کند و فقط با بسته‌شدن کندل، Snapshot و Forward Test را جلو می‌برد." icon="pulse" />
              <button type="button" className="button button-secondary" onClick={() => void refreshLiveSessions()}><Icon name="refresh" />به‌روزرسانی جلسات</button>
            </div>
            {liveSessions.length ? <div className="live-session-list">{liveSessions.map((session) => {
              const sessionState = session.state as Record<string, unknown>;
              const position = sessionState.position as Record<string, unknown> | undefined;
              const statusKind = session.status === "RUNNING" ? "good" : session.status === "NEEDS_RECONCILIATION" || session.status === "ERROR" ? "bad" : "muted";
              return <article className="live-session-card" key={session.id}>
                <div className="live-session-heading"><div><strong>{session.strategy_name}</strong><code>{session.id.slice(0, 12)}…</code></div><StatusPill kind={statusKind}>{session.status}</StatusPill></div>
                <div className="live-session-metrics"><span><b>نماد / TF</b><strong>{session.symbol} / {session.timeframe}</strong></span><span><b>کندل آخر پردازش‌شده (UTC)</b><strong><bdi>{formatUtc(session.last_processed_bar_utc)}</bdi></strong></span><span><b>سن آخرین کندل پردازش‌شده</b><strong>{formatNumber(session.last_processed_bar_age_seconds, 0)} ثانیه</strong></span><span><b>سن Import Snapshot</b><strong>{formatNumber(session.snapshot_age_seconds, 0)} ثانیه · به‌تنهایی نشانه Quote زنده نیست</strong></span><span><b>معاملات بسته‌شده</b><strong>{formatNumber(session.trade_count)}</strong></span><span><b>Equity شبیه‌سازی</b><strong>{formatNumber(sessionState.equity)}</strong></span><span><b>Drawdown ثبت‌شده</b><strong>{formatNumber(sessionState.max_drawdown_pct)}%</strong></span><span><b>پوزیشن شبیه‌سازی</b><strong>{Number(position?.direction ?? 0) === 1 ? "LONG" : Number(position?.direction ?? 0) === -1 ? "SHORT" : "بدون پوزیشن"}</strong></span></div>
                {session.error_message ? <div className="banner banner-error"><Icon name="alert" /><span>{session.error_message}</span></div> : null}
                <div className="live-session-footer"><span>آخرین Snapshot دریافتی: <bdi>{formatUtc(session.last_snapshot_at)}</bdi></span><div className="live-session-actions"><button type="button" className="button button-secondary" onClick={async () => { try { const dataset = await apiFetch<Dataset>(`/api/v1/datasets/${encodeURIComponent(session.latest_dataset_id)}`); setDatasets((current) => [dataset, ...current.filter((item) => item.id !== dataset.id)]); setSelectedLiveSessionId(session.id); setSelectedDatasetId(dataset.id); setLatestRun(null); setTrades([]); setSignalMarkers([]); setSignalMarkersStrategySignature(""); setSignalMarkersDatasetId(""); document.getElementById("market-chart")?.scrollIntoView({ behavior: "smooth", block: "start" }); setNotice({ kind: "success", text: "آخرین Snapshot ثبت‌شده جلسه در نمودار باز شد؛ این نمودار به‌روزرسانی Snapshot است نه Quote پیوسته." }); } catch (error) { setNotice({ kind: "error", text: errorText(error) }); } }}>نمایش Snapshot و معاملات روی نمودار</button>{session.status === "RUNNING" ? <button type="button" className="button button-danger" onClick={async () => { try { await apiFetch<LiveForwardSession>(`/api/v1/live-backtests/${session.id}/stop`, { method: "POST" }); await refreshLiveSessions(); setNotice({ kind: "success", text: "جلسه Forward Test متوقف شد؛ تاریخچه معاملات ثبت‌شده حفظ شده است." }); } catch (error) { setNotice({ kind: "error", text: errorText(error) }); } }}>توقف جلسه</button> : null}</div></div>
              </article>;
            })}</div> : <div className="empty-results"><strong>جلسه Forward Test فعالی ندارید</strong><p>با Dataset ثبت‌شده از MT5 یک جلسه بسازید. برای ادامه پردازش خودکار کندل‌های بسته‌شده، Agent ویندوزی باید در حالت watch اجرا شود.</p><code>python -m mt5_agent.cli watch --symbol XAUUSD --broker-symbol XAUUSD --timeframe M1 --count 1000 --interval-seconds 1 --snapshot-check-seconds 15</code></div>}
          </section>

          <section className="panel run-history-panel">
            <div className="panel-header panel-header-compact"><SectionHeading eyebrow="AUDIT TRAIL · SAVED RUNS" title="تاریخچه اجراهای اخیر" detail="هر Run شناسه و hashهای مستقل خود را دارد؛ پارامترهای اجرای قبلی بازنویسی نمی‌شوند." icon="clock" /></div>
            {backtests.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>استراتژی</th><th>زمان اجرا (UTC)</th><th>موتور</th><th>کندل</th><th>تعداد معاملات</th><th>Net P&amp;L</th><th>شناسه اجرا</th></tr></thead><tbody>{backtests.map((run) => <tr key={run.id}><td>{run.strategy_name}</td><td><bdi>{formatUtc(run.created_at)}</bdi></td><td><code>{run.engine_version}</code></td><td>{formatNumber(run.bar_count)}</td><td>{formatNumber(run.trade_count)}</td><td className={Number(run.metrics.net_pnl) >= 0 ? "positive-value" : "negative-value"}>{formatNumber(run.metrics.net_pnl)}</td><td><button type="button" className="text-action" onClick={async () => { try { const [tradesPayload, equityPayload] = await Promise.all([apiFetch<TradeListResponse>(`/api/v1/backtests/${run.id}/trades?limit=100`), apiFetch<EquityCurveResponse>(`/api/v1/backtests/${run.id}/equity?limit=1500`)]); setLatestRun(run); setLatestRunStrategySignature("SAVED_RUN"); setSignalMarkers([]); setSignalMarkersStrategySignature(""); setSignalMarkersDatasetId(""); setTrades(tradesPayload.items); setEquity(equityPayload.items); document.getElementById("backtest-section")?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (error) { setNotice({ kind: "error", text: errorText(error) }); } }}>{run.id.slice(0, 8)}…</button></td></tr>)}</tbody></table></div> : <div className="empty-history">هیچ اجرای ذخیره‌شده‌ای وجود ندارد.</div>}
          </section>

          <footer className="page-footer"><span>QUANT INTELLIGENCE · DEVELOPMENT BUILD 0.1.0</span><span><a href="/open-source">مجوزهای متن‌باز و انتساب</a></span><span><Icon name="shield" /> تحقیق و بک‌تست؛ نه توصیه سرمایه‌گذاری و نه اجرای معامله زنده</span></footer>
            </div>
          ) : null}
            </>
          ) : (
            <LiveTradingWorkspace
              dataset={selectedDataset}
              bars={chartBars}
              volumeSource={datasetVolumeSource}
              liveQuote={activeLiveQuote}
              feedState={liveFeedConnection}
              mt5Status={mt5SnapshotStatus}
              instrument={instrumentStatus}
              systemStatus={systemStatus}
              indicators={isReplay ? [] : effectiveDashboardIndicators}
              selectedIndicators={selectedIndicators}
              indicatorConfigs={indicatorConfigs}
              signalMarkers={!isReplay && signalMarkersDatasetId === selectedDatasetId && signalMarkersStrategySignature === JSON.stringify(buildStrategy()) ? signalMarkers : []}
              trades={!isReplay && latestRun && latestRun.dataset_id === selectedDatasetId && latestRunStrategySignature === JSON.stringify(buildStrategy()) ? trades : (!isReplay && selectedLiveSession?.latest_dataset_id === selectedDatasetId ? liveChartTrades : [])}
              isReplay={isReplay}
              isLoadingBars={isLoadingBars}
              hasMoreBars={hasMoreBars}
              isLoadingOlderBars={isLoadingOlderBars}
              chartHeight={liveChartHeight}
              chartWidthPercent={chartWidthPercent}
              drawingCommand={drawingCommand}
              previewMode={showReferencePreview}
              previewTimeframe={previewTimeframe}
              chartStyle={chartStyle}
              priceAlerts={chartAlerts}
              showSessions={showSessions}
              comparisonOverlay={dashboardComparisonOverlay}
              screenshotTrigger={screenshotTrigger}
              isReadOnly={isReadOnly}
              onHeightChange={setLiveChartHeight}
              onWidthChange={setChartWidthPercent}
              onToggleIndicator={toggleChartIndicator}
              onLoadOlderHistory={() => { if (selectedDataset && !isReplay) void loadOlderBars(selectedDataset.id); }}
              onChartFullscreen={toggleChartFullscreen}
              onScreenshotCaptured={(ok) => setNotice({ kind: ok ? "success" : "error", text: ok ? "Chart PNG snapshot downloaded." : "Unable to capture chart screenshot." })}
              onRefresh={() => void handleRefresh()}
              onOpenStatus={() => setNotice({ kind: "info", text: `Market feed: ${liveFeedConnection}. Snapshot: ${mt5SnapshotStatus?.snapshot_state ?? "unknown"}. The current MT5 Agent does not expose account, positions, Level 2 depth, or live order submission.` })}
              onNotice={(message) => setNotice({ kind: "info", text: message })}
            />
          )}

        </div>
      </main>
    </div>
  );
}
