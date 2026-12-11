"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type {
  BacktestTrade,
  Dataset,
  IndicatorSeries,
  InstrumentStatus,
  LiveQuote,
  MarketBar,
  Mt5SnapshotStatus,
  StrategySignalMarker,
  SystemStatus,
} from "@/lib/types";
import { toLiveMarketBar } from "@/lib/market-data";
import {
  buildPreviewBars,
  type ComparisonOverlaySeries,
  type IndicatorConfig,
} from "@/lib/chart-tv-helpers";
import {
  appendStoredDraft,
  buildOrderDetails,
  clampLiveChartHeight,
  clampLiveChartWidth,
  clampPriceDigits,
  computePriceDistanceSummary,
  computeStructureLevels,
  computeTradePlanRange,
  formatFixedInputPrice,
  formatLivePrice,
  LIVE_CHART_DEFAULT_HEIGHT,
  LIVE_CHART_MAX_WIDTH,
  LIVE_CHART_MIN_WIDTH,
  LIVE_CHART_SIZE_STORAGE_KEY,
  LIVE_JOURNAL_ENTRIES_STORAGE_KEY,
  LIVE_JOURNAL_STORAGE_KEY,
  LIVE_ORDER_DRAFTS_LIST_STORAGE_KEY,
  LIVE_ORDER_DRAFT_STORAGE_KEY,
  parseStoredDraftList,
  parseStoredJournal,
  parseStoredOrderDraft,
  parseStructuredJournalEntries,
  priceToTopPercent,
  stepTradeLevelPrice,
  suggestBracketFromBars,
  toFiniteNumber,
  topOffsetToPrice,
  validateOrderDraft,
  type FeedState,
  type JournalBias,
  type JournalSetupTag,
  type LocalOrderDraft,
  type OrderSide,
  type OrderType,
  type PositionTab,
  type StructuredJournalEntry,
  type TradeLevel,
  type TradePlan,
} from "@/lib/live-trading-logic";
import {
  MarketChart,
  type ChartDrawingAction,
  type ChartLayerFlags,
  type ChartPriceAlert,
  type ChartStyleKind,
} from "@/components/MarketChart";
import { ReferenceChartOverlays } from "./ReferenceChartOverlays";
import { ReferenceChartPreview } from "./ReferenceChartPreview";
import { TerminalIcon } from "./TerminalIcon";
import { LiveChartHeader } from "./live-trading/LiveChartHeader";
import { LiveOrderField } from "./live-trading/LiveOrderField";
import { LiveKeyLevelsRibbon } from "./live-trading/LiveKeyLevelsRibbon";
import { LiveBottomWorkspace } from "./live-trading/LiveBottomWorkspace";
import { LiveSystemFooter } from "./live-trading/LiveSystemFooter";

type Props = {
  dataset: Dataset | null;
  bars: MarketBar[];
  volumeSource: "real_volume" | "tick_volume" | null;
  liveQuote: LiveQuote | null;
  feedState: FeedState;
  mt5Status: Mt5SnapshotStatus | null;
  instrument: InstrumentStatus | null;
  systemStatus: SystemStatus | null;
  indicators: IndicatorSeries[];
  selectedIndicators: string[];
  indicatorConfigs?: Record<string, Partial<IndicatorConfig>>;
  signalMarkers: StrategySignalMarker[];
  trades: BacktestTrade[];
  isReplay: boolean;
  isLoadingBars: boolean;
  hasMoreBars: boolean;
  isLoadingOlderBars: boolean;
  chartHeight: number;
  chartWidthPercent: number;
  drawingCommand: { action: ChartDrawingAction; sequence: number } | null;
  previewMode?: boolean;
  previewTimeframe?: string;
  chartStyle?: ChartStyleKind;
  priceAlerts?: ChartPriceAlert[];
  showSessions?: boolean;
  comparisonOverlay?: ComparisonOverlaySeries | null;
  screenshotTrigger?: number;
  isReadOnly: boolean;
  onHeightChange: (height: number) => void;
  onWidthChange: (width: number) => void;
  onToggleIndicator?: (indicator: string, enabled: boolean) => void;
  onLoadOlderHistory: () => void;
  onChartFullscreen?: () => void;
  onScreenshotCaptured?: (ok: boolean) => void;
  onRefresh?: () => void;
  onOpenStatus: () => void;
  onNotice: (message: string) => void;
};

const priceFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 });
const moneyFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const ORDER_TYPES: Array<{ id: OrderType; label: string }> = [
  { id: "market", label: "Market" },
  { id: "limit", label: "Limit" },
  { id: "stop", label: "Stop" },
  { id: "stop_limit", label: "Stop Limit" },
  { id: "oco", label: "OCO" },
];
const QUICK_VOLUMES = ["0.01", "0.05", "0.10", "0.50", "1.00"];

function quoteIsUsable(quote: LiveQuote | null, state: FeedState): boolean {
  if (!quote || state !== "CONNECTED" || quote.state !== "QUOTE_AVAILABLE") return false;
  const bid = toFiniteNumber(quote.bid);
  const ask = toFiniteNumber(quote.ask);
  const age = toFiniteNumber(quote.age_seconds);
  return bid !== null && ask !== null && bid > 0 && ask >= bid && age !== null && age >= 0 && age <= 5;
}

function TradePlanOverlay({
  bars,
  plan,
  digits,
  onChange,
}: {
  bars: MarketBar[];
  plan: TradePlan;
  digits: number;
  onChange: (level: TradeLevel, value: number) => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragLevelRef = useRef<TradeLevel | null>(null);
  const range = useMemo(() => computeTradePlanRange(bars), [bars]);

  const startDrag = (level: TradeLevel) => (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragLevelRef.current = level;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const level = dragLevelRef.current;
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!level || !rect) return;
    const next = topOffsetToPrice(event.clientY - rect.top, rect.height, range);
    if (next !== null) onChange(level, Number(next.toFixed(5)));
  };

  const stopDrag = () => {
    dragLevelRef.current = null;
  };

  const entry = toFiniteNumber(plan.entry);
  const stop = plan.stopEnabled ? toFiniteNumber(plan.stopLoss) : null;
  const target = plan.targetEnabled ? toFiniteNumber(plan.takeProfit) : null;
  const entryTop = entry !== null ? priceToTopPercent(entry, range) : null;
  const stopTop = stop !== null ? priceToTopPercent(stop, range) : null;
  const targetTop = target !== null ? priceToTopPercent(target, range) : null;

  if (!range) return null;

  const levels = [
    { level: "entry" as const, value: entry, top: entryTop, label: "Entry", color: "entry" },
    { level: "stopLoss" as const, value: stop, top: stopTop, label: "SL", color: "stop" },
    { level: "takeProfit" as const, value: target, top: targetTop, label: "TP", color: "target" },
  ];

  return (
    <div
      ref={overlayRef}
      className="live-trade-plan-overlay"
      aria-label="Draggable trade plan levels"
      onPointerMove={moveDrag}
      onPointerUp={stopDrag}
      onPointerCancel={stopDrag}
    >
      {entryTop !== null && stopTop !== null ? (
        <div
          className={`live-plan-zone is-risk ${plan.side === "buy" ? "is-buy" : "is-sell"}`}
          style={{ top: `${Math.min(entryTop, stopTop)}%`, height: `${Math.max(0.5, Math.abs(entryTop - stopTop))}%` }}
        />
      ) : null}
      {entryTop !== null && targetTop !== null ? (
        <div
          className={`live-plan-zone is-reward ${plan.side === "buy" ? "is-buy" : "is-sell"}`}
          style={{ top: `${Math.min(entryTop, targetTop)}%`, height: `${Math.max(0.5, Math.abs(entryTop - targetTop))}%` }}
        />
      ) : null}
      {levels.map((item) =>
        item.value !== null && item.top !== null ? (
          <div
            key={item.level}
            className={`live-plan-line is-${item.color}`}
            style={{ top: `${item.top}%` }}
            onPointerDown={startDrag(item.level)}
            role="slider"
            aria-label={`Drag ${item.label} price`}
            aria-valuenow={item.value}
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              const direction = event.key === "ArrowUp" ? 1 : -1;
              onChange(item.level, stepTradeLevelPrice(item.value!, direction, digits > 2 ? 0.0001 : 0.01));
            }}
          >
            <span>{item.label}: {priceFormatter.format(item.value)}</span>
          </div>
        ) : null,
      )}
    </div>
  );
}

function OrderPreviewDialog({
  open,
  side,
  orderType,
  volume,
  stopLoss,
  takeProfit,
  monetaryRisk,
  riskCurrency,
  rewardRisk,
  orderDetails,
  blockReason,
  onClose,
}: {
  open: boolean;
  side: OrderSide;
  orderType: OrderType;
  volume: string;
  stopLoss: number | null;
  takeProfit: number | null;
  monetaryRisk: number | null;
  riskCurrency: string | null;
  rewardRisk: number | null;
  orderDetails: Array<{ label: string; value: string }>;
  blockReason: string;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="live-confirm-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="live-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="live-order-preview-title">
        <header>
          <div>
            <span className="live-confirm-eyebrow">بررسی سفارش · ارسال نشده</span>
            <h2 id="live-order-preview-title">پیش‌نمایش سفارش</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close order preview">×</button>
        </header>
        <div className="live-confirm-summary">
          <span className={`live-side-pill ${orderType === "oco" ? "oco" : side}`}>
            {orderType === "oco" ? "OCO · BUY + SELL" : side.toUpperCase()}
          </span>
          <strong>XAUUSD</strong>
          <span>{ORDER_TYPES.find((item) => item.id === orderType)?.label}</span>
          <span>{volume || "—"} Lots</span>
        </div>
        <div className="live-confirm-grid">
          {orderDetails.map((detail) => (
            <div key={detail.label}>
              <span>{detail.label}</span>
              <strong>{detail.value}</strong>
            </div>
          ))}
          <div><span>حد ضرر</span><strong>{stopLoss !== null ? formatLivePrice(stopLoss) : "Disabled"}</strong></div>
          <div><span>حد سود</span><strong>{takeProfit !== null ? formatLivePrice(takeProfit) : "Disabled"}</strong></div>
          <div><span>ریسک تخمینی</span><strong>{monetaryRisk !== null ? `${moneyFormatter.format(monetaryRisk)} ${riskCurrency ?? ""}` : "Unavailable"}</strong></div>
          <div><span>ریسک به بازده</span><strong>{rewardRisk !== null ? `1 : ${rewardRisk.toFixed(2)}` : "Unavailable"}</strong></div>
          <div><span>مارجین موردنیاز</span><strong>در دسترس نیست</strong></div>
          <div><span>حالت اجرا</span><strong>پیش‌نمایش فقط‌خواندنی</strong></div>
        </div>
        <div className="live-execution-block">
          <TerminalIcon name="shield" size={18} />
          <div>
            <strong>ارسال سفارش زنده غیرفعال است</strong>
            <p>{blockReason}</p>
            <small>This preview does not send an order, reserve margin, or create a position.</small>
          </div>
        </div>
        <footer>
          <button type="button" className="live-secondary-button" onClick={onClose}>بازگشت به فرم سفارش</button>
          <button type="button" className="live-place-button" disabled title="Live execution is not implemented in this release">
            Confirm &amp; Send <TerminalIcon name="power" size={15} />
          </button>
        </footer>
      </section>
    </div>
  );
}

export function LiveTradingWorkspace(props: Props) {
  const {
    dataset,
    bars,
    volumeSource,
    liveQuote,
    feedState,
    mt5Status,
    instrument,
    systemStatus,
    indicators,
    selectedIndicators,
    indicatorConfigs,
    signalMarkers,
    trades,
    isReplay,
    isLoadingBars,
    hasMoreBars,
    isLoadingOlderBars,
    chartHeight,
    chartWidthPercent,
    drawingCommand,
    previewMode = false,
    previewTimeframe = "H1",
    chartStyle = "candles",
    priceAlerts = [],
    showSessions = false,
    comparisonOverlay = null,
    screenshotTrigger = 0,
    isReadOnly,
    onHeightChange,
    onWidthChange,
    onToggleIndicator,
    onLoadOlderHistory,
    onChartFullscreen,
    onScreenshotCaptured,
    onRefresh,
    onOpenStatus,
    onNotice,
  } = props;

  const [orderType, setOrderType] = useState<OrderType>("market");
  const [side, setSide] = useState<OrderSide>("buy");
  const [volume, setVolume] = useState("0.10");
  const [stopEnabled, setStopEnabled] = useState(true);
  const [targetEnabled, setTargetEnabled] = useState(true);
  const [stopLoss, setStopLoss] = useState("");
  const [takeProfit, setTakeProfit] = useState("");
  const [limitPrice, setLimitPrice] = useState("");
  const [stopPrice, setStopPrice] = useState("");
  const [stopLimitPrice, setStopLimitPrice] = useState("");
  const [ocoBuyPrice, setOcoBuyPrice] = useState("");
  const [ocoSellPrice, setOcoSellPrice] = useState("");
  const [expiration, setExpiration] = useState("");
  const [maxDeviation, setMaxDeviation] = useState("0");
  const [positionTab, setPositionTab] = useState<PositionTab>("Positions");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftHistory, setDraftHistory] = useState<LocalOrderDraft[]>([]);
  const [journalNote, setJournalNote] = useState("");
  const [journalSetupTag, setJournalSetupTag] = useState<JournalSetupTag>("ICT Sweep");
  const [journalBias, setJournalBias] = useState<JournalBias>("neutral");
  const [journalChecklist, setJournalChecklist] = useState({
    quoteVerified: false,
    stopDefined: false,
    sessionAligned: false,
    spreadChecked: false,
  });
  const [journalSavedAt, setJournalSavedAt] = useState<string | null>(null);
  const [journalEntries, setJournalEntries] = useState<StructuredJournalEntry[]>([]);
  const [showDepth, setShowDepth] = useState(true);
  const [hoverCandle, setHoverCandle] = useState<{ bar: MarketBar; previousClose: number | null } | null>(null);
  const [layerFlags, setLayerFlags] = useState<Omit<ChartLayerFlags, "vwap">>({
    marketStructure: true,
    ictZones: true,
    volumeProfile: true,
  });

  const restoredDraftRef = useRef(false);
  const rightDragRef = useRef<{ pointerId: number; startX: number; startWidth: number; parentWidth: number } | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (!restoredDraftRef.current) {
        restoredDraftRef.current = true;
        try {
          const restored = parseStoredOrderDraft(window.localStorage.getItem(LIVE_ORDER_DRAFT_STORAGE_KEY), dataset?.symbol);
          if (restored) {
            if (restored.orderType) setOrderType(restored.orderType);
            if (restored.side) setSide(restored.side);
            if (restored.volume !== undefined) setVolume(restored.volume);
            if (restored.limitPrice !== undefined) setLimitPrice(restored.limitPrice);
            if (restored.stopPrice !== undefined) setStopPrice(restored.stopPrice);
            if (restored.stopLimitPrice !== undefined) setStopLimitPrice(restored.stopLimitPrice);
            if (restored.stopLoss !== undefined) setStopLoss(restored.stopLoss);
            if (restored.takeProfit !== undefined) setTakeProfit(restored.takeProfit);
            if (restored.stopEnabled !== undefined) setStopEnabled(restored.stopEnabled);
            if (restored.targetEnabled !== undefined) setTargetEnabled(restored.targetEnabled);
            if (restored.ocoBuyPrice !== undefined) setOcoBuyPrice(restored.ocoBuyPrice);
            if (restored.ocoSellPrice !== undefined) setOcoSellPrice(restored.ocoSellPrice);
            if (restored.expiration !== undefined) setExpiration(restored.expiration);
            if (restored.maxDeviation !== undefined) setMaxDeviation(restored.maxDeviation);
            setDraftSaved(true);
          }

          setDraftHistory(parseStoredDraftList(window.localStorage.getItem(LIVE_ORDER_DRAFTS_LIST_STORAGE_KEY)));

          const sizeRaw = window.localStorage.getItem(LIVE_CHART_SIZE_STORAGE_KEY);
          if (sizeRaw) {
            const parsedSize = JSON.parse(sizeRaw) as { height?: unknown; widthPercent?: unknown };
            if (typeof parsedSize.height === "number" && Number.isFinite(parsedSize.height)) {
              onHeightChange(clampLiveChartHeight(parsedSize.height));
            }
            if (typeof parsedSize.widthPercent === "number" && Number.isFinite(parsedSize.widthPercent)) {
              onWidthChange(clampLiveChartWidth(parsedSize.widthPercent));
            }
          }
        } catch {
          // Ignore malformed drafts or chart size preferences.
        }
      }
      try {
        const journal = parseStoredJournal(window.localStorage.getItem(LIVE_JOURNAL_STORAGE_KEY));
        if (journal) {
          setJournalNote(journal.text);
          setJournalSavedAt(journal.savedAt || null);
        }
        setJournalEntries(parseStructuredJournalEntries(window.localStorage.getItem(LIVE_JOURNAL_ENTRIES_STORAGE_KEY)));
      } catch {
        // Journal notes remain empty when browser storage is unavailable.
      }
    });
    return () => { active = false; };
  }, [dataset?.symbol, onHeightChange, onWidthChange]);

  const persistChartSize = useCallback((heightVal: number, widthVal: number) => {
    try {
      window.localStorage.setItem(LIVE_CHART_SIZE_STORAGE_KEY, JSON.stringify({ height: heightVal, widthPercent: widthVal }));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleChartHeightChange = useCallback(
    (nextHeight: number) => {
      const clamped = clampLiveChartHeight(nextHeight);
      onHeightChange(clamped);
      persistChartSize(clamped, chartWidthPercent);
    },
    [chartWidthPercent, onHeightChange, persistChartSize],
  );

  const handleChartWidthChange = useCallback(
    (nextWidth: number) => {
      const clamped = clampLiveChartWidth(nextWidth);
      onWidthChange(clamped);
      persistChartSize(chartHeight, clamped);
    },
    [chartHeight, onWidthChange, persistChartSize],
  );

  const applyPresetSize = useCallback(
    (heightVal: number, widthVal: number) => {
      const nextH = clampLiveChartHeight(heightVal);
      const nextW = clampLiveChartWidth(widthVal);
      onHeightChange(nextH);
      onWidthChange(nextW);
      persistChartSize(nextH, nextW);
    },
    [onHeightChange, onWidthChange, persistChartSize],
  );

  const onRightEdgePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const cardWidth = event.currentTarget.closest(".live-chart-card")?.clientWidth ?? 900;
    rightDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: chartWidthPercent,
      parentWidth: Math.max(cardWidth, 320),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const onRightEdgePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = rightDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaPercent = ((event.clientX - drag.startX) / drag.parentWidth) * 100 * 1.4;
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

  const validLiveQuote = quoteIsUsable(liveQuote, feedState) && !isReplay;
  const bid = validLiveQuote ? toFiniteNumber(liveQuote?.bid) : null;
  const ask = validLiveQuote ? toFiniteNumber(liveQuote?.ask) : null;
  const spread = validLiveQuote ? toFiniteNumber(liveQuote?.spread_price) : null;
  const barsForChart = bars;
  const overlayBars = previewMode ? previewSeries : barsForChart;
  const latestClosed = [...overlayBars].reverse().find((bar) => bar.is_closed === true) ?? overlayBars[overlayBars.length - 1] ?? null;
  const previousClosed = overlayBars.length >= 2 ? overlayBars[overlayBars.length - 2] : null;
  const displayBar = hoverCandle?.bar ?? latestClosed;
  const displayPrevClose = hoverCandle ? hoverCandle.previousClose : toFiniteNumber(previousClosed?.close);
  const chartLastPrice = validLiveQuote ? toFiniteNumber(liveQuote?.last) ?? bid : toFiniteNumber(latestClosed?.close);
  const chartPriceDigits = clampPriceDigits(instrument?.digits);

  const structureLevels = useMemo(
    () => computeStructureLevels(overlayBars, chartLastPrice),
    [overlayBars, chartLastPrice],
  );

  // Financial risk and margin are deliberately not calculated in the browser.
  // Release 1 has no server-side order-preview/risk endpoint or account-currency conversion.
  const monetaryRisk: number | null = null;
  const rewardRisk: number | null = null;

  const validation = validateOrderDraft({
    orderType,
    side,
    volume,
    limitPrice,
    stopPrice,
    stopLimitPrice,
    ocoBuyPrice,
    ocoSellPrice,
    stopLoss,
    takeProfit,
    stopEnabled,
    targetEnabled,
    maxDeviation,
    validLiveQuote,
    bid,
    ask,
    isReplay,
  });

  const { volumeValue, entryPrice, stopPriceValue, targetPriceValue } = validation;
  const pendingPriceDirectionInvalid = validation.pendingPriceDirectionInvalid;
  const ocoDirectionInvalid = validation.ocoDirectionInvalid;
  void pendingPriceDirectionInvalid;
  void ocoDirectionInvalid;

  const priceGeometry = computePriceDistanceSummary({
    entryPrice: entryPrice ?? chartLastPrice,
    stopLoss: stopPriceValue,
    takeProfit: targetPriceValue,
    stopEnabled,
    targetEnabled,
  });

  const orderReviewErrors = [
    !volumeValue || volumeValue <= 0 ? "Enter a positive volume." : "",
    orderType === "market" && !validLiveQuote ? "Market order requires a fresh quote." : "",
    orderType === "limit" && (toFiniteNumber(limitPrice) === null || Number(limitPrice) <= 0) ? "Enter a valid positive limit price." : "",
    orderType === "stop" && (toFiniteNumber(stopPrice) === null || Number(stopPrice) <= 0) ? "Enter a valid positive stop trigger price." : "",
    orderType === "stop_limit" && (toFiniteNumber(stopPrice) === null || Number(stopPrice) <= 0 || toFiniteNumber(stopLimitPrice) === null || Number(stopLimitPrice) <= 0) ? "Enter valid positive stop trigger and limit prices." : "",
    orderType === "oco" && (toFiniteNumber(ocoBuyPrice) === null || Number(ocoBuyPrice) <= 0 || toFiniteNumber(ocoSellPrice) === null || Number(ocoSellPrice) <= 0) ? "Enter valid positive prices for both OCO legs." : "",
    validation.pendingPriceDirectionInvalid ? (orderType === "limit" ? "Limit price is on the wrong side of the current market." : "Stop trigger is on the wrong side of the current market.") : "",
    validation.ocoDirectionInvalid ? "OCO Buy Stop must be above Ask and Sell Stop must be below Bid." : "",
    toFiniteNumber(maxDeviation) === null || Number(maxDeviation) < 0 ? "Maximum deviation must be zero or a positive number." : "",
    !validation.stopDistanceValid ? "Stop Loss is on the wrong side of Entry." : "",
    !validation.targetDistanceValid ? "Take Profit is on the wrong side of Entry." : "",
    stopEnabled && (stopPriceValue === null || stopPriceValue <= 0) ? "Stop Loss is enabled but its price is missing or invalid." : "",
    targetEnabled && (targetPriceValue === null || targetPriceValue <= 0) ? "Take Profit is enabled but its price is missing or invalid." : "",
    isReplay ? "Exit Replay before preparing a live order." : "",
  ].filter(Boolean);

  const orderPlanValid = orderReviewErrors.length === 0;
  const draftBlockReason =
    systemStatus?.live_execution === "DISABLED_BY_SCOPE"
      ? "Release 1 intentionally excludes live order execution. The MT5 Agent exposes quotes and closed-bar snapshots only; no order submission, account sync, or broker acknowledgement endpoint exists."
      : "A broker execution adapter, server-side risk gate, idempotency, audit, and reconciliation are required before live orders can be enabled.";

  const tradePlan: TradePlan = {
    side,
    entry: entryPrice === null ? "" : String(entryPrice),
    stopLoss,
    takeProfit,
    stopEnabled,
    targetEnabled,
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && previewOpen) {
        setPreviewOpen(false);
        return;
      }
      const target = event.target as HTMLElement | null;
      const isTextInput = target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT");
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "b" && orderType !== "oco") {
        event.preventDefault();
        setSide("buy");
        setDraftSaved(false);
      } else if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === "s" && orderType !== "oco") {
        event.preventDefault();
        setSide("sell");
        setDraftSaved(false);
      } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !isTextInput && !isReplay && !isReadOnly) {
        event.preventDefault();
        if (orderPlanValid) setPreviewOpen(true);
        else onNotice(orderReviewErrors[0] ?? "پیش‌نویس سفارش نیاز به تکمیل فیلدها دارد.");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isReadOnly, isReplay, onNotice, orderPlanValid, orderReviewErrors, orderType, previewOpen]);

  const onTradeLevelChange = (level: TradeLevel, value: number) => {
    if (level === "entry") {
      if (orderType === "market") {
        onNotice("Market entry is determined by the current Bid/Ask feed; switch to Limit or Stop to edit the entry price.");
      } else if (orderType === "limit") setLimitPrice(String(value));
      else if (orderType === "stop") setStopPrice(String(value));
      else if (orderType === "stop_limit") setStopLimitPrice(String(value));
      else onNotice("OCO has two independent trigger prices; edit them in the order ticket.");
    }
    if (level === "stopLoss") setStopLoss(String(value));
    if (level === "takeProfit") setTakeProfit(String(value));
    setDraftSaved(false);
  };

  const applySuggestedBracket = () => {
    const suggestion = suggestBracketFromBars({
      bars: overlayBars,
      side,
      orderType,
      bid,
      ask,
      lastClose: chartLastPrice,
      digits: chartPriceDigits,
    });
    if (!suggestion) {
      onNotice("داده قیمتی برای محاسبه خودکار سطوح SL/TP در دسترس نیست.");
      return;
    }
    if (suggestion.entryPrice) {
      if (orderType === "limit") setLimitPrice(suggestion.entryPrice);
      else if (orderType === "stop") setStopPrice(suggestion.entryPrice);
      else if (orderType === "stop_limit") {
        setStopPrice(suggestion.entryPrice);
        setStopLimitPrice(suggestion.entryPrice);
      }
    }
    setStopEnabled(true);
    setTargetEnabled(true);
    setStopLoss(suggestion.stopLoss);
    setTakeProfit(suggestion.takeProfit);
    setDraftSaved(false);
    onNotice("سطوح SL/TP پیشنهادی بر اساس نوسان ATR(14) روی چارت و فرم سفارش اعمال شد.");
  };

  const resetOrderTicket = () => {
    setLimitPrice("");
    setStopPrice("");
    setStopLimitPrice("");
    setOcoBuyPrice("");
    setOcoSellPrice("");
    setStopLoss("");
    setTakeProfit("");
    setExpiration("");
    setMaxDeviation("0");
    setDraftSaved(false);
    try {
      window.localStorage.removeItem(LIVE_ORDER_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    onNotice("فرم سفارش بازنشانی شد.");
  };

  const applyStructureLevel = (target: "entry" | "stopLoss" | "takeProfit", value: string) => {
    if (target === "stopLoss") {
      setStopEnabled(true);
      setStopLoss(value);
    } else if (target === "takeProfit") {
      setTargetEnabled(true);
      setTakeProfit(value);
    } else if (orderType === "limit") {
      setLimitPrice(value);
    } else if (orderType === "stop") {
      setStopPrice(value);
    } else if (orderType === "stop_limit") {
      setStopLimitPrice(value);
    }
    setDraftSaved(false);
  };

  const saveDraft = () => {
    const savedAt = new Date().toISOString();
    const draft: LocalOrderDraft = {
      id: `${savedAt}-${orderType}-${side}`,
      symbol: dataset?.symbol ?? "XAUUSD",
      orderType,
      side,
      volume,
      limitPrice,
      stopPrice,
      stopLimitPrice,
      stopLoss,
      takeProfit,
      stopEnabled,
      targetEnabled,
      ocoBuyPrice,
      ocoSellPrice,
      expiration,
      maxDeviation,
      savedAt,
      state: "LOCAL_DRAFT_NOT_SUBMITTED",
    };
    const nextList = appendStoredDraft(draftHistory, draft);
    setDraftHistory(nextList);
    try {
      window.localStorage.setItem("quantumtrade-live-order-draft-v1", JSON.stringify(draft));
      window.localStorage.setItem(LIVE_ORDER_DRAFTS_LIST_STORAGE_KEY, JSON.stringify(nextList));
      setDraftSaved(true);
      onNotice("پیش‌نویس سفارش به‌صورت محلی در این مرورگر ذخیره شد و به MT5 یا کارگزار ارسال نشده است.");
    } catch {
      onNotice("حافظه مرورگر در دسترس نیست؛ پیش‌نویس فقط در صفحه فعلی نگهداری می‌شود.");
    }
  };

  const loadSavedDraft = (draft: LocalOrderDraft) => {
    setOrderType(draft.orderType);
    setSide(draft.side);
    setVolume(draft.volume);
    setLimitPrice(draft.limitPrice);
    setStopPrice(draft.stopPrice);
    setStopLimitPrice(draft.stopLimitPrice);
    setStopLoss(draft.stopLoss);
    setTakeProfit(draft.takeProfit);
    setStopEnabled(draft.stopEnabled);
    setTargetEnabled(draft.targetEnabled);
    setOcoBuyPrice(draft.ocoBuyPrice);
    setOcoSellPrice(draft.ocoSellPrice);
    setExpiration(draft.expiration);
    setMaxDeviation(draft.maxDeviation);
    setDraftSaved(true);
    onNotice(`پیش‌نویس ${draft.symbol} (${draft.orderType.toUpperCase()}) در فرم سفارش بارگذاری شد.`);
  };

  const deleteSavedDraft = (draftId: string) => {
    const nextList = draftHistory.filter((item) => item.id !== draftId);
    setDraftHistory(nextList);
    try {
      window.localStorage.setItem(LIVE_ORDER_DRAFTS_LIST_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // Ignore storage errors
    }
    onNotice("پیش‌نویس محلی حذف شد.");
  };

  const saveJournal = () => {
    const savedAt = new Date().toISOString();
    const trimmed = journalNote.trim();
    const nextEntries: StructuredJournalEntry[] = trimmed
      ? [
          {
            id: `journal-${savedAt}`,
            symbol: dataset?.symbol ?? "XAUUSD",
            timeframe: displayTimeframe,
            setupTag: journalSetupTag,
            bias: journalBias,
            checklist: { ...journalChecklist },
            text: trimmed,
            savedAt,
          },
          ...journalEntries,
        ].slice(0, 25)
      : journalEntries;
    setJournalEntries(nextEntries);
    try {
      window.localStorage.setItem("quantumtrade-live-journal-v1", JSON.stringify({ text: journalNote, savedAt }));
      window.localStorage.setItem(LIVE_JOURNAL_ENTRIES_STORAGE_KEY, JSON.stringify(nextEntries));
      setJournalSavedAt(savedAt);
      onNotice("یادداشت معامله به‌صورت محلی در این مرورگر ذخیره شد و با سرور همگام‌سازی نشده است.");
    } catch {
      onNotice("حافظه مرورگر در دسترس نیست؛ یادداشت ذخیره نشد.");
    }
  };

  const insertJournalMarketContext = () => {
    const refPrice = formatLivePrice(chartLastPrice, chartPriceDigits);
    const atrText = structureLevels ? formatLivePrice(structureLevels.atr14, chartPriceDigits) : "—";
    const snippet = `[${dataset?.symbol ?? "XAUUSD"} · ${displayTimeframe}] Price: ${refPrice} | Bid/Ask: ${formatLivePrice(bid, chartPriceDigits)}/${formatLivePrice(ask, chartPriceDigits)} | ATR(14): ${atrText}`;
    setJournalNote((curr) => (curr.trim() ? `${curr.trim()}\n${snippet}` : snippet));
  };

  const deleteJournalEntry = (id: string) => {
    const next = journalEntries.filter((item) => item.id !== id);
    setJournalEntries(next);
    try {
      window.localStorage.setItem(LIVE_JOURNAL_ENTRIES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const openPreview = () => {
    setDraftSaved(false);
    if (!orderPlanValid) {
      onNotice(orderReviewErrors[0] ?? "Complete the required order fields before previewing.");
      return;
    }
    setPreviewOpen(true);
  };

  const changeVolume = (direction: -1 | 1) => {
    const current = volumeValue ?? 0;
    setVolume(Math.max(0, current + direction * 0.01).toFixed(2));
    setDraftSaved(false);
  };

  const setPlanValue = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setDraftSaved(false);
  };

  const fillReferencePrice = (targetSetter: (value: string) => void, offsetMultiplier = 0) => {
    const base = side === "buy" ? ask ?? chartLastPrice : bid ?? chartLastPrice;
    if (base === null) return;
    const step = structureLevels && structureLevels.atr14 > 0 ? structureLevels.atr14 * 0.5 * offsetMultiplier : offsetMultiplier;
    targetSetter(formatFixedInputPrice(Math.max(0.01, base + step), chartPriceDigits));
    setDraftSaved(false);
  };

  const orderDetails = buildOrderDetails({
    orderType,
    entryPrice,
    bid,
    ask,
    spread,
    limitPrice,
    stopPrice,
    stopLimitPrice,
    ocoBuyPrice,
    ocoSellPrice,
    digits: chartPriceDigits,
  });

  const resolvedHeight = clampLiveChartHeight(chartHeight || LIVE_CHART_DEFAULT_HEIGHT);
  const displayTimeframe = previewMode ? previewTimeframe : dataset?.timeframe ?? "—";

  return (
    <div className="live-trading-workspace" dir="rtl" data-no-fa-translate="true">
      <div className="live-trading-main-grid">
        <section
          className="live-chart-card"
          id="live-trading-chart"
          aria-label="Live trading chart workspace"
          style={
            {
              "--live-chart-canvas-h": `${resolvedHeight}px`,
            } as CSSProperties
          }
        >
          <LiveChartHeader
            dataset={dataset}
            displayTimeframe={displayTimeframe}
            previewMode={previewMode}
            validLiveQuote={validLiveQuote}
            liveQuote={liveQuote}
            feedState={feedState}
            isReplay={isReplay}
            displayBar={displayBar}
            displayPrevClose={displayPrevClose}
            bid={bid}
            ask={ask}
            spread={spread}
            chartLastPrice={chartLastPrice}
            digits={chartPriceDigits}
            barCount={overlayBars.length}
            volumeSource={volumeSource}
            chartHeight={resolvedHeight}
            chartWidthPercent={chartWidthPercent}
            onApplyPresetSize={applyPresetSize}
            onFullscreen={onChartFullscreen}
          />

          <div className="live-chart-canvas-wrap" style={{ height: `${resolvedHeight}px` }}>
            <div className="live-chart-layerbar" role="group" aria-label="لایه‌های تحلیلی TradingView">
              <button
                type="button"
                className={effectiveLayers.marketStructure ? "is-active" : ""}
                aria-pressed={effectiveLayers.marketStructure}
                onClick={() => setLayerFlags((curr) => ({ ...curr, marketStructure: !curr.marketStructure }))}
              >
                Market Structure
              </button>
              <button
                type="button"
                className={effectiveLayers.ictZones ? "is-active" : ""}
                aria-pressed={effectiveLayers.ictZones}
                onClick={() => setLayerFlags((curr) => ({ ...curr, ictZones: !curr.ictZones }))}
              >
                ICT Zones
              </button>
              <button
                type="button"
                className={effectiveLayers.volumeProfile ? "is-active" : ""}
                aria-pressed={effectiveLayers.volumeProfile}
                onClick={() => setLayerFlags((curr) => ({ ...curr, volumeProfile: !curr.volumeProfile }))}
              >
                Volume Profile
              </button>
              <button
                type="button"
                className={effectiveLayers.vwap ? "is-active" : ""}
                aria-pressed={effectiveLayers.vwap}
                onClick={() => onToggleIndicator?.("VWAP", !effectiveLayers.vwap)}
              >
                VWAP
              </button>
            </div>

            {isLoadingBars && !previewMode ? (
              <div className="live-chart-loading">
                <span className="loading-ring" />
                Loading market bars…
              </div>
            ) : null}

            {previewMode ? (
              <div
                className="chart-shell reference-chart-shell live-chart-shell"
                style={{ height: "100%", width: `${chartWidthPercent}%`, minWidth: 320, maxWidth: "100%", marginInline: "auto" }}
              >
                <ReferenceChartPreview
                  previewTimeframe={previewTimeframe}
                  selectedIndicators={selectedIndicators}
                  indicatorConfigs={indicatorConfigs}
                  chartStyle={chartStyle}
                  drawingCommand={drawingCommand}
                  activeLayerFlags={effectiveLayers}
                  priceAlerts={priceAlerts}
                  isReplay={isReplay}
                  height={resolvedHeight}
                  widthPercent={chartWidthPercent}
                  onHeightChange={handleChartHeightChange}
                  onWidthChange={handleChartWidthChange}
                  showSessions={showSessions}
                  comparisonOverlay={comparisonOverlay}
                  screenshotTrigger={screenshotTrigger}
                  onScreenshotCaptured={onScreenshotCaptured}
                  onCrosshairBar={setHoverCandle}
                />
                {orderType !== "oco" ? (
                  <TradePlanOverlay bars={previewSeries} plan={tradePlan} digits={chartPriceDigits} onChange={onTradeLevelChange} />
                ) : null}
              </div>
            ) : barsForChart.length ? (
              <div
                className="chart-shell reference-chart-shell live-chart-shell"
                style={{ height: "100%", width: `${chartWidthPercent}%`, minWidth: 320, maxWidth: "100%", marginInline: "auto" }}
              >
                <MarketChart
                  bars={barsForChart}
                  volumeSource={volumeSource}
                  liveBar={!isReplay && validLiveQuote && liveQuote !== null && liveQuote.current_bar !== null ? toLiveMarketBar(liveQuote.current_bar) : null}
                  ariaLabel="XAUUSD live trading candlestick chart with broker quote provenance"
                  hasMoreHistory={hasMoreBars && !isReplay}
                  isLoadingOlderHistory={isLoadingOlderBars}
                  onLoadOlderHistory={onLoadOlderHistory}
                  indicators={isReplay ? [] : indicators}
                  indicatorConfigs={indicatorConfigs}
                  signalMarkers={isReplay ? [] : signalMarkers}
                  trades={isReplay ? [] : trades}
                  height={resolvedHeight}
                  widthPercent={chartWidthPercent}
                  onHeightChange={handleChartHeightChange}
                  onWidthChange={handleChartWidthChange}
                  drawingCommand={drawingCommand}
                  chartStyle={chartStyle}
                  activeLayerFlags={effectiveLayers}
                  priceAlerts={priceAlerts}
                  showSessions={showSessions}
                  comparisonOverlay={comparisonOverlay}
                  screenshotTrigger={screenshotTrigger}
                  screenshotLabel={`${dataset?.symbol ?? "XAUUSD"}-${displayTimeframe}-live`}
                  onScreenshotCaptured={onScreenshotCaptured}
                  onCrosshairBar={setHoverCandle}
                />
                <ReferenceChartOverlays
                  bars={barsForChart}
                  volumeSource={volumeSource}
                  symbol={dataset?.symbol ?? "XAUUSD"}
                  timeframe={dataset?.timeframe ?? "—"}
                  indicators={selectedIndicators}
                />
                {orderType !== "oco" ? (
                  <TradePlanOverlay bars={barsForChart} plan={tradePlan} digits={chartPriceDigits} onChange={onTradeLevelChange} />
                ) : null}
              </div>
            ) : !isLoadingBars ? (
              <div className="live-chart-empty">
                <TerminalIcon name="chart" size={28} />
                <strong>داده بازار بارگذاری نشده است</strong>
                <p>Select or import a verified XAUUSD dataset. Live execution remains locked until a fresh broker quote and approved execution adapter are available.</p>
              </div>
            ) : null}
          </div>

          <div
            className="live-chart-resize-right"
            role="separator"
            aria-label="تغییر عرض افقی نمودار"
            aria-orientation="vertical"
            aria-valuemin={LIVE_CHART_MIN_WIDTH}
            aria-valuemax={LIVE_CHART_MAX_WIDTH}
            aria-valuenow={chartWidthPercent}
            tabIndex={0}
            title="برای تغییر عرض نمودار به چپ یا راست بکشید"
            onPointerDown={onRightEdgePointerDown}
            onPointerMove={onRightEdgePointerMove}
            onPointerUp={onRightEdgePointerUp}
            onPointerCancel={onRightEdgePointerUp}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                handleChartWidthChange(chartWidthPercent - 4);
              } else if (event.key === "ArrowRight") {
                event.preventDefault();
                handleChartWidthChange(chartWidthPercent + 4);
              }
            }}
          />

          <div className="live-chart-footer">
            <span>
              <i aria-hidden="true" />
              Market structure layers are OHLC-derived candidates; they are not trade instructions.
            </span>
            <button type="button" onClick={onOpenStatus}>
              <TerminalIcon name="database" size={13} />
              وضعیت داده و اتصال
            </button>
          </div>
        </section>

        <aside className="live-order-column" aria-label="Order execution and market depth">
          <section className="live-order-card">
            <div className="live-order-card-heading">
              <div>
                <h2>ثبت سفارش</h2>
                <span>پیش‌نویس با کنترل ریسک · Alt+B/S</span>
              </div>
              <span className="live-readonly-chip">
                <TerminalIcon name="shield" size={12} />
                فقط‌خواندنی
              </span>
            </div>

            <div className="live-order-type-tabs" role="tablist" aria-label="نوع سفارش">
              {ORDER_TYPES.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  role="tab"
                  aria-selected={orderType === type.id}
                  className={orderType === type.id ? "is-active" : ""}
                  onClick={() => {
                    setOrderType(type.id);
                    setDraftSaved(false);
                  }}
                >
                  {type.label}
                </button>
              ))}
            </div>

            <div className="live-side-actions">
              <button
                type="button"
                className={`live-side-button is-buy${orderType !== "oco" && side === "buy" ? " is-selected" : ""}`}
                onClick={() => {
                  setSide("buy");
                  setDraftSaved(false);
                }}
                disabled={orderType === "oco"}
              >
                <TerminalIcon name="arrow-up" size={20} />
                <span>{orderType === "oco" ? "Buy Leg" : "Buy"}</span>
                <small>{validLiveQuote ? formatLivePrice(ask, chartPriceDigits) : "Ask —"}</small>
              </button>
              <button
                type="button"
                className={`live-side-button is-sell${orderType !== "oco" && side === "sell" ? " is-selected" : ""}`}
                onClick={() => {
                  setSide("sell");
                  setDraftSaved(false);
                }}
                disabled={orderType === "oco"}
              >
                <TerminalIcon name="arrow-down" size={20} />
                <span>{orderType === "oco" ? "Sell Leg" : "Sell"}</span>
                <small>{validLiveQuote ? formatLivePrice(bid, chartPriceDigits) : "Bid —"}</small>
              </button>
            </div>

            {orderType === "oco" ? (
              <p className="live-oco-note">
                OCO creates two opposing trigger legs. The single-position chart overlay is hidden while both entries are configured independently.
              </p>
            ) : null}

            <div className="live-order-form">
              <div className="live-order-section-label">
                <span>حجم (لات)</span>
                <small>
                  {instrument?.status === "SPEC_REPORTED_BY_MT5_TERMINAL"
                    ? "مشخصات تیک گزارش شده"
                    : "قوانین حجم در دسترس نیست"}
                </small>
              </div>
              <div className="live-volume-control">
                <input
                  aria-label="حجم سفارش به لات"
                  value={volume}
                  onChange={(event) => {
                    setVolume(event.target.value);
                    setDraftSaved(false);
                  }}
                  type="number"
                  min="0"
                  step="0.01"
                />
                <button type="button" aria-label="کاهش حجم" onClick={() => changeVolume(-1)}>
                  <TerminalIcon name="minus" size={15} />
                </button>
                <button type="button" aria-label="افزایش حجم" onClick={() => changeVolume(1)}>
                  <TerminalIcon name="plus-circle" size={17} />
                </button>
              </div>

              <div className="live-volume-presets">
                {QUICK_VOLUMES.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={volume === value ? "is-active" : ""}
                    onClick={() => {
                      setVolume(value);
                      setDraftSaved(false);
                    }}
                  >
                    {value}
                  </button>
                ))}
              </div>

              {orderType === "limit" ? (
                <LiveOrderField
                  label="Limit Price"
                  value={limitPrice}
                  onChange={setPlanValue(setLimitPrice)}
                  placeholder="قیمت سفارش محدود"
                  quickActionLabel={chartLastPrice !== null ? "ATR ±" : undefined}
                  onQuickAction={() => fillReferencePrice(setLimitPrice, side === "buy" ? -1 : 1)}
                />
              ) : null}
              {orderType === "stop" ? (
                <LiveOrderField
                  label="Stop Trigger Price"
                  value={stopPrice}
                  onChange={setPlanValue(setStopPrice)}
                  placeholder="قیمت فعال‌سازی"
                  quickActionLabel={chartLastPrice !== null ? "ATR ±" : undefined}
                  onQuickAction={() => fillReferencePrice(setStopPrice, side === "buy" ? 1 : -1)}
                />
              ) : null}
              {orderType === "stop_limit" ? (
                <div className="live-order-field-grid">
                  <LiveOrderField
                    label="Trigger Price"
                    value={stopPrice}
                    onChange={setPlanValue(setStopPrice)}
                    placeholder="فعال‌سازی"
                    quickActionLabel={chartLastPrice !== null ? "Fill" : undefined}
                    onQuickAction={() => fillReferencePrice(setStopPrice, side === "buy" ? 1 : -1)}
                  />
                  <LiveOrderField label="Limit Price" value={stopLimitPrice} onChange={setPlanValue(setStopLimitPrice)} placeholder="محدود" />
                </div>
              ) : null}
              {orderType === "oco" ? (
                <div className="live-order-field-grid">
                  <LiveOrderField
                    label="Buy Stop"
                    value={ocoBuyPrice}
                    onChange={setPlanValue(setOcoBuyPrice)}
                    placeholder="فعال‌سازی بالا"
                    quickActionLabel={chartLastPrice !== null ? "+ATR" : undefined}
                    onQuickAction={() => fillReferencePrice(setOcoBuyPrice, 1)}
                  />
                  <LiveOrderField
                    label="Sell Stop"
                    value={ocoSellPrice}
                    onChange={setPlanValue(setOcoSellPrice)}
                    placeholder="فعال‌سازی پایین"
                    quickActionLabel={chartLastPrice !== null ? "-ATR" : undefined}
                    onQuickAction={() => fillReferencePrice(setOcoSellPrice, -1)}
                  />
                </div>
              ) : null}

              <div className="live-bracket-toolbar">
                <span>حد ضرر و حد سود</span>
                <div>
                  <button
                    type="button"
                    className="live-bracket-btn"
                    onClick={applySuggestedBracket}
                    title="محاسبه خودکار SL و TP بر اساس نوسان ATR(14)"
                  >
                    Auto SL/TP
                  </button>
                  <button
                    type="button"
                    className="live-bracket-btn is-muted"
                    onClick={resetOrderTicket}
                    title="پاک‌سازی فیلدهای قیمت و بازنشانی فرم"
                  >
                    بازنشانی
                  </button>
                </div>
              </div>

              <div className="live-order-risk-fields">
                <div className="live-order-check-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={stopEnabled}
                      onChange={(event) => {
                        setStopEnabled(event.target.checked);
                        setDraftSaved(false);
                      }}
                    />
                    <span>SL</span>
                  </label>
                  <LiveOrderField
                    label="Stop Loss price"
                    value={stopLoss}
                    onChange={setPlanValue(setStopLoss)}
                    placeholder="SL Price"
                    disabled={!stopEnabled}
                    compactLabel
                  />
                </div>
                <div className="live-order-check-row">
                  <label>
                    <input
                      type="checkbox"
                      checked={targetEnabled}
                      onChange={(event) => {
                        setTargetEnabled(event.target.checked);
                        setDraftSaved(false);
                      }}
                    />
                    <span>TP</span>
                  </label>
                  <LiveOrderField
                    label="Take Profit price"
                    value={takeProfit}
                    onChange={setPlanValue(setTakeProfit)}
                    placeholder="TP Price"
                    disabled={!targetEnabled}
                    compactLabel
                  />
                </div>
              </div>

              {(priceGeometry.stopDistance !== null || priceGeometry.targetDistance !== null) ? (
                <div className="live-price-distance-bar" aria-label="فاصله هندسی قیمت SL و TP">
                  <span>Δ SL: <b>{formatLivePrice(priceGeometry.stopDistance, chartPriceDigits)}</b></span>
                  <span>Δ TP: <b>{formatLivePrice(priceGeometry.targetDistance, chartPriceDigits)}</b></span>
                  <span>نسبت فاصله: <b>{priceGeometry.geometryRatio !== null ? `1 : ${priceGeometry.geometryRatio.toFixed(2)}` : "—"}</b></span>
                </div>
              ) : null}

              <details className="live-order-advanced">
                <summary>
                  محدودیت‌های اجرا
                  <span>لغزش قیمت · انقضا</span>
                </summary>
                <div className="live-order-field-grid live-order-advanced-fields">
                  <LiveOrderField label="Max deviation" value={maxDeviation} onChange={setPlanValue(setMaxDeviation)} step="1" suffix="points" />
                  <label className="live-order-field">
                    <span>زمان انقضا</span>
                    <input
                      type="datetime-local"
                      value={expiration}
                      onChange={(event) => {
                        setExpiration(event.target.value);
                        setDraftSaved(false);
                      }}
                    />
                  </label>
                </div>
              </details>

              <div className="live-risk-summary">
                <div><span>ریسک تخمینی</span><strong>—</strong></div>
                <div><span>ریسک / حساب</span><strong>—</strong></div>
                <div><span>R : R</span><strong>—</strong></div>
              </div>

              <div className="live-ticket-guardrails" aria-label="شاخص‌های آمادگی سفارش">
                <span className={validLiveQuote ? "is-pass" : "is-warn"}>Quote</span>
                <span className={volumeValue && volumeValue > 0 ? "is-pass" : "is-warn"}>Size</span>
                <span className={!stopEnabled || (stopPriceValue !== null && validation.stopDistanceValid) ? "is-pass" : "is-warn"}>SL</span>
                <span className={!targetEnabled || (targetPriceValue !== null && validation.targetDistanceValid) ? "is-pass" : "is-warn"}>TP</span>
              </div>

              <div className={`live-order-validation${orderReviewErrors.length ? " is-warning" : " is-ready"}`} role="status">
                <i aria-hidden="true" />
                <span>
                  {orderReviewErrors.length
                    ? orderReviewErrors[0]
                    : "پیش‌نویس آماده بررسی است؛ محاسبه مارجین و ریسک مالی در سمت سرور فعال نشده."}
                </span>
              </div>

              <button type="button" className="live-place-button" onClick={openPreview} disabled={isReplay || isReadOnly}>
                <TerminalIcon name="shield" size={16} />
                {isReplay ? "Exit Replay to Trade" : "Place Order"}
              </button>
              <button type="button" className="live-save-draft" onClick={saveDraft} disabled={isReadOnly}>
                <TerminalIcon name="database" size={14} />
                {draftSaved ? "Draft Saved Locally" : "Save Order Draft"}
              </button>
              <p className="live-order-footnote">هیچ سفارشی به کارگزار ارسال نمی‌شود · حالت فقط‌خواندنی</p>
            </div>
          </section>

          <section className={`live-depth-card${showDepth ? " is-expanded" : " is-collapsed"}`}>
            <header>
              <div>
                <h2>Market Depth (L2)</h2>
                <span>وابسته به کارگزار / محل اجرا</span>
              </div>
              <button
                type="button"
                className={showDepth ? "is-on" : ""}
                onClick={() => setShowDepth((value) => !value)}
                aria-pressed={showDepth}
                aria-label="تغییر نمایش پنل عمق بازار"
                title="تغییر نمایش پنل عمق بازار"
              />
            </header>
            {showDepth ? (
              <>
                <div className="live-bbo-strip" aria-label="Level 1 Top of Book">
                  <div>
                    <small>L1 Bid</small>
                    <strong className="is-bid">{validLiveQuote ? formatLivePrice(bid, chartPriceDigits) : "—"}</strong>
                  </div>
                  <div>
                    <small>Spread</small>
                    <strong>{validLiveQuote ? formatLivePrice(spread, chartPriceDigits) : "—"}</strong>
                  </div>
                  <div>
                    <small>L1 Ask</small>
                    <strong className="is-ask">{validLiveQuote ? formatLivePrice(ask, chartPriceDigits) : "—"}</strong>
                  </div>
                </div>
                <div className="live-depth-empty">
                  <TerminalIcon name="layers" size={18} />
                  <strong>Level 2 feed unavailable</strong>
                  <p>The current MT5 read-only Agent publishes Bid/Ask quotes and bars only. It does not publish market depth.</p>
                  <button type="button" onClick={onOpenStatus}>مشاهده وضعیت داده</button>
                </div>
                <div className="live-depth-footer">
                  <span>عمق خرید <b>—</b></span>
                  <span>عمق فروش <b>—</b></span>
                  <span>عدم‌تعادل <b>—</b></span>
                </div>
              </>
            ) : null}
          </section>
        </aside>
      </div>

      <LiveKeyLevelsRibbon
        structure={structureLevels}
        digits={chartPriceDigits}
        orderType={orderType}
        onApplyPrice={applyStructureLevel}
      />

      <section className="live-bottom-workspace" aria-label="محیط مدیریت معاملات">
        <LiveBottomWorkspace
          positionTab={positionTab}
          onSelectTab={setPositionTab}
          positionsEmptyNotice="موقعیت‌های حساب MT5 از طریق عامل فقط‌خواندنی در دسترس نیستند."
          draftHistory={draftHistory}
          onLoadDraft={loadSavedDraft}
          onDeleteDraft={deleteSavedDraft}
          journalNote={journalNote}
          onJournalNoteChange={setJournalNote}
          journalSetupTag={journalSetupTag}
          onJournalSetupTagChange={setJournalSetupTag}
          journalBias={journalBias}
          onJournalBiasChange={setJournalBias}
          journalChecklist={journalChecklist}
          onJournalChecklistChange={(key, checked) =>
            setJournalChecklist((curr) => ({ ...curr, [key]: checked }))
          }
          journalSavedAt={journalSavedAt}
          journalEntries={journalEntries}
          onInsertContext={insertJournalMarketContext}
          onSaveJournal={saveJournal}
          onDeleteJournalEntry={deleteJournalEntry}
          onOpenStatus={onOpenStatus}
        />

        <section className="live-account-card" aria-label="خلاصه حساب">
          <header>
            <div>
              <h2>خلاصه حساب</h2>
              <span>
                {mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE"
                  ? "Snapshot در دسترس · بدون همگام‌سازی حساب زنده"
                  : "اتصال حساب MT5 در دسترس نیست"}
              </span>
            </div>
            <button type="button" onClick={onOpenStatus} aria-label="جزئیات حساب">
              <TerminalIcon name="maximize" size={14} />
            </button>
          </header>
          <div className="live-account-metrics">
            <div><span>موجودی</span><strong>—</strong></div>
            <div><span>ارزش خالص حساب</span><strong>—</strong></div>
            <div><span>مارجین آزاد</span><strong>—</strong></div>
          </div>
          <div className="live-account-pnl">
            <div>
              <span>سود و زیان روزانه</span>
              <strong>—</strong>
              <small>از عامل فقط‌خواندنی در دسترس نیست</small>
            </div>
            <div className="live-equity-empty">
              <TerminalIcon name="activity" size={20} />
              <span>منحنی ارزش حساب در دسترس نیست</span>
            </div>
          </div>

          <div className="live-contract-specs" aria-label="مشخصات قرارداد نماد">
            <div>
              <span>نماد کارگزار</span>
              <strong>{instrument?.broker_symbol ?? instrument?.symbol ?? "XAUUSD"}</strong>
            </div>
            <div>
              <span>رقم اعشار / تیک</span>
              <strong>
                {instrument?.digits ?? chartPriceDigits}d · {instrument?.tick_size ?? instrument?.point ?? "—"}
              </strong>
            </div>
            <div>
              <span>اندازه قرارداد</span>
              <strong>
                {instrument?.contract_size_units_per_lot
                  ? `${instrument.contract_size_units_per_lot} ${instrument.currency_base ?? ""}`.trim()
                  : "گزارش نشده"}
              </strong>
            </div>
            <div>
              <span>ارز سود / ارزش تیک</span>
              <strong>
                {instrument?.currency_profit
                  ? `${instrument.currency_profit}${instrument.tick_value ? ` · ${instrument.tick_value}` : ""}`
                  : "گزارش نشده"}
              </strong>
            </div>
            <div>
              <span>وضعیت مشخصات MT5</span>
              <strong>{instrument?.status === "SPEC_REPORTED_BY_MT5_TERMINAL" ? "گزارش‌شده از MT5" : "محدود / غیرمتصل"}</strong>
            </div>
            <div>
              <span>مقیاس مرجع</span>
              <strong>{formatLivePrice(instrument?.point ? Number(instrument.point) : null, chartPriceDigits)}</strong>
            </div>
          </div>
        </section>
      </section>

      <LiveSystemFooter
        feedState={feedState}
        liveQuote={liveQuote}
        mt5Status={mt5Status}
        systemStatus={systemStatus}
        previewMode={previewMode}
        onRefresh={onRefresh}
      />

      <OrderPreviewDialog
        open={previewOpen}
        side={side}
        orderType={orderType}
        volume={volume}
        stopLoss={stopPriceValue}
        takeProfit={targetPriceValue}
        monetaryRisk={monetaryRisk}
        riskCurrency={instrument?.currency_profit ?? null}
        rewardRisk={rewardRisk}
        orderDetails={orderDetails}
        blockReason={draftBlockReason}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
