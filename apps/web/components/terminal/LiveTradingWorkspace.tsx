"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type {
  Dataset,
  IndicatorSeries,
  InstrumentStatus,
  LiveQuote,
  MarketBar,
  Mt5SnapshotStatus,
  StrategySignalMarker,
  BacktestTrade,
  SystemStatus,
} from "@/lib/types";
import { toLiveMarketBar } from "@/lib/market-data";
import { MarketChart, type ChartDrawingAction } from "@/components/MarketChart";
import { ReferenceChartOverlays } from "./ReferenceChartOverlays";
import { TerminalIcon } from "./TerminalIcon";

type FeedState = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";
type OrderType = "market" | "limit" | "stop" | "stop_limit" | "oco";
type OrderSide = "buy" | "sell";
type TradeLevel = "entry" | "stopLoss" | "takeProfit";
type PositionTab = "Positions" | "Orders" | "History" | "Journal";

type TradePlan = {
  side: OrderSide;
  entry: string;
  stopLoss: string;
  takeProfit: string;
  stopEnabled: boolean;
  targetEnabled: boolean;
};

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
  signalMarkers: StrategySignalMarker[];
  trades: BacktestTrade[];
  isReplay: boolean;
  isLoadingBars: boolean;
  hasMoreBars: boolean;
  isLoadingOlderBars: boolean;
  chartHeight: number;
  chartWidthPercent: number;
  drawingCommand: { action: ChartDrawingAction; sequence: number } | null;
  isReadOnly: boolean;
  onHeightChange: (height: number) => void;
  onWidthChange: (width: number) => void;
  onLoadOlderHistory: () => void;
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

function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatPrice(value: number | null | undefined, digits = 2): string {
  return value !== null && value !== undefined && Number.isFinite(value)
    ? value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : "—";
}

function formatAge(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "Age unknown";
  if (seconds < 1) return "<1s";
  return `${Math.floor(seconds)}s`;
}

function quoteIsUsable(quote: LiveQuote | null, state: FeedState): boolean {
  if (!quote || state !== "CONNECTED" || quote.state !== "QUOTE_AVAILABLE") return false;
  const bid = toNumber(quote.bid);
  const ask = toNumber(quote.ask);
  const age = toNumber(quote.age_seconds);
  return bid !== null && ask !== null && bid > 0 && ask >= bid && age !== null && age >= 0 && age <= 5;
}

function TradePlanOverlay({
  bars,
  plan,
  onChange,
}: {
  bars: MarketBar[];
  plan: TradePlan;
  onChange: (level: TradeLevel, value: number) => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const dragLevelRef = useRef<TradeLevel | null>(null);
  const range = useMemo(() => {
    if (!bars.length) return null;
    const lows = bars.map((bar) => Number(bar.low)).filter(Number.isFinite);
    const highs = bars.map((bar) => Number(bar.high)).filter(Number.isFinite);
    if (!lows.length || !highs.length) return null;
    const min = Math.min(...lows);
    const max = Math.max(...highs);
    const padding = Math.max((max - min) * 0.12, 0.00001);
    return { min: min - padding, max: max + padding };
  }, [bars]);

  const priceToTop = (price: number) => {
    if (!range) return 50;
    return Math.max(0, Math.min(100, ((range.max - price) / (range.max - range.min)) * 100));
  };
  const topToPrice = (clientY: number) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || !range) return null;
    const fraction = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return range.max - fraction * (range.max - range.min);
  };
  const startDrag = (level: TradeLevel) => (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragLevelRef.current = level;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const level = dragLevelRef.current;
    if (!level) return;
    const next = topToPrice(event.clientY);
    if (next !== null) onChange(level, Number(next.toFixed(5)));
  };
  const stopDrag = () => { dragLevelRef.current = null; };

  const entry = plan.entry ? Number(plan.entry) : null;
  const stop = plan.stopEnabled && plan.stopLoss ? Number(plan.stopLoss) : null;
  const target = plan.targetEnabled && plan.takeProfit ? Number(plan.takeProfit) : null;
  const entryTop = entry !== null && Number.isFinite(entry) ? priceToTop(entry) : null;
  const stopTop = stop !== null && Number.isFinite(stop) ? priceToTop(stop) : null;
  const targetTop = target !== null && Number.isFinite(target) ? priceToTop(target) : null;

  if (!range) return null;
  return (
    <div ref={overlayRef} className="live-trade-plan-overlay" aria-label="Draggable trade plan levels" onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag}>
      {entryTop !== null && stopTop !== null ? <div className={`live-plan-zone is-risk ${plan.side === "buy" ? "is-buy" : "is-sell"}`} style={{ top: `${Math.min(entryTop, stopTop)}%`, height: `${Math.max(0.5, Math.abs(entryTop - stopTop))}%` }} /> : null}
      {entryTop !== null && targetTop !== null ? <div className={`live-plan-zone is-reward ${plan.side === "buy" ? "is-buy" : "is-sell"}`} style={{ top: `${Math.min(entryTop, targetTop)}%`, height: `${Math.max(0.5, Math.abs(entryTop - targetTop))}%` }} /> : null}
      {([
        { level: "entry" as const, value: entry, top: entryTop, label: "Entry", color: "entry" },
        { level: "stopLoss" as const, value: stop, top: stopTop, label: "SL", color: "stop" },
        { level: "takeProfit" as const, value: target, top: targetTop, label: "TP", color: "target" },
      ]).map((item) => item.value !== null && item.top !== null && Number.isFinite(item.value) ? (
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
            const increment = 0.01;
            onChange(item.level, Number((item.value! + direction * increment).toFixed(5)));
          }}
        >
          <span>{item.label}: {priceFormatter.format(item.value)}</span>
        </div>
      ) : null)}
    </div>
  );
}

function QuoteQualityBadge({ quote, feedState, isReplay }: { quote: LiveQuote | null; feedState: FeedState; isReplay: boolean }) {
  const usable = quoteIsUsable(quote, feedState) && !isReplay;
  const label = isReplay ? "Replay · execution locked" : usable ? `MT5 Quote · ${formatAge(quote?.age_seconds)}` : quote?.state === "STALE" ? `Stale · ${formatAge(quote.age_seconds)}` : feedState === "CONNECTING" ? "Connecting to MT5" : feedState === "ERROR" ? "Feed error" : "No live quote";
  return <span className={`live-status-badge ${usable ? "is-live" : "is-warning"}`}><i />{label}</span>;
}

function OrderField({
  label,
  value,
  onChange,
  placeholder = "—",
  step = "0.01",
  disabled = false,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  step?: string;
  disabled?: boolean;
  suffix?: string;
}) {
  return (
    <label className="live-order-field">
      <span>{label}</span>
      <div className="live-order-input-wrap">
        <input value={value} onChange={(event) => onChange(event.target.value)} inputMode="decimal" placeholder={placeholder} type="number" step={step} disabled={disabled} />
        {suffix ? <small>{suffix}</small> : null}
      </div>
    </label>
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
    <div className="live-confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="live-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="live-order-preview-title">
        <header><div><span className="live-confirm-eyebrow">بررسی سفارش · ارسال نشده</span><h2 id="live-order-preview-title">پیش‌نمایش سفارش</h2></div><button type="button" onClick={onClose} aria-label="Close order preview">×</button></header>
        <div className="live-confirm-summary">
          <span className={`live-side-pill ${orderType === "oco" ? "oco" : side}`}>{orderType === "oco" ? "OCO · BUY + SELL" : side.toUpperCase()}</span>
          <strong>XAUUSD</strong>
          <span>{ORDER_TYPES.find((item) => item.id === orderType)?.label}</span>
          <span>{volume || "—"} Lots</span>
        </div>
        <div className="live-confirm-grid">
          {orderDetails.map((detail) => <div key={detail.label}><span>{detail.label}</span><strong>{detail.value}</strong></div>)}
          <div><span>حد ضرر</span><strong>{stopLoss !== null ? formatPrice(stopLoss) : "Disabled"}</strong></div>
          <div><span>حد سود</span><strong>{takeProfit !== null ? formatPrice(takeProfit) : "Disabled"}</strong></div>
          <div><span>ریسک تخمینی</span><strong>{monetaryRisk !== null ? `${moneyFormatter.format(monetaryRisk)} ${riskCurrency ?? ""}` : "Unavailable"}</strong></div>
          <div><span>ریسک به بازده</span><strong>{rewardRisk !== null ? `1 : ${rewardRisk.toFixed(2)}` : "Unavailable"}</strong></div>
          <div><span>مارجین موردنیاز</span><strong>در دسترس نیست</strong></div>
          <div><span>حالت اجرا</span><strong>پیش‌نمایش فقط‌خواندنی</strong></div>
        </div>
        <div className="live-execution-block"><TerminalIcon name="shield" size={18}/><div><strong>ارسال سفارش زنده غیرفعال است</strong><p>{blockReason}</p><small>This preview does not send an order, reserve margin, or create a position.</small></div></div>
        <footer><button type="button" className="live-secondary-button" onClick={onClose}>بازگشت به فرم سفارش</button><button type="button" className="live-place-button" disabled title="Live execution is not implemented in this release">Confirm &amp; Send <TerminalIcon name="power" size={15}/></button></footer>
      </section>
    </div>
  );
}

export function LiveTradingWorkspace(props: Props) {
  const {
    dataset, bars, volumeSource, liveQuote, feedState, mt5Status, instrument, systemStatus,
    indicators, selectedIndicators, signalMarkers, trades, isReplay, isLoadingBars, hasMoreBars,
    isLoadingOlderBars, chartHeight, chartWidthPercent, drawingCommand, isReadOnly,
    onHeightChange, onWidthChange, onLoadOlderHistory, onOpenStatus, onNotice,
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
  const [journalNote, setJournalNote] = useState("");
  const [journalSavedAt, setJournalSavedAt] = useState<string | null>(null);
  const [showDepth, setShowDepth] = useState(true);
  const restoredDraftRef = useRef(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (!restoredDraftRef.current) {
        restoredDraftRef.current = true;
        try {
          const raw = window.localStorage.getItem("quantumtrade-live-order-draft-v1");
          if (raw) {
            const draft = JSON.parse(raw) as Record<string, unknown>;
            const symbolMatches = typeof draft.symbol !== "string" || !dataset?.symbol || draft.symbol === dataset.symbol;
            if (draft.state === "LOCAL_DRAFT_NOT_SUBMITTED" && symbolMatches) {
              if (draft.orderType === "market" || draft.orderType === "limit" || draft.orderType === "stop" || draft.orderType === "stop_limit" || draft.orderType === "oco") setOrderType(draft.orderType);
              if (draft.side === "buy" || draft.side === "sell") setSide(draft.side);
              if (typeof draft.volume === "string") setVolume(draft.volume);
              if (typeof draft.limitPrice === "string") setLimitPrice(draft.limitPrice);
              if (typeof draft.stopPrice === "string") setStopPrice(draft.stopPrice);
              if (typeof draft.stopLimitPrice === "string") setStopLimitPrice(draft.stopLimitPrice);
              if (typeof draft.stopLoss === "string") setStopLoss(draft.stopLoss);
              if (typeof draft.takeProfit === "string") setTakeProfit(draft.takeProfit);
              if (typeof draft.stopEnabled === "boolean") setStopEnabled(draft.stopEnabled);
              if (typeof draft.targetEnabled === "boolean") setTargetEnabled(draft.targetEnabled);
              if (typeof draft.ocoBuyPrice === "string") setOcoBuyPrice(draft.ocoBuyPrice);
              if (typeof draft.ocoSellPrice === "string") setOcoSellPrice(draft.ocoSellPrice);
              if (typeof draft.expiration === "string") setExpiration(draft.expiration);
              if (typeof draft.maxDeviation === "string") setMaxDeviation(draft.maxDeviation);
              setDraftSaved(true);
            }
          }
        } catch {
          // Ignore malformed drafts; no order can be reconstructed from untrusted local storage.
        }
      }
      try {
        const journal = window.localStorage.getItem("quantumtrade-live-journal-v1");
        if (journal) {
          const parsed = JSON.parse(journal) as { text?: unknown; savedAt?: unknown };
          if (typeof parsed.text === "string") setJournalNote(parsed.text);
          if (typeof parsed.savedAt === "string") setJournalSavedAt(parsed.savedAt);
        }
      } catch {
        // Journal notes remain empty when browser storage is unavailable.
      }
    });
    return () => { active = false; };
  }, [dataset?.symbol]);

  useEffect(() => {
    if (!previewOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewOpen]);

  const validLiveQuote = quoteIsUsable(liveQuote, feedState) && !isReplay;
  const bid = validLiveQuote ? toNumber(liveQuote?.bid) : null;
  const ask = validLiveQuote ? toNumber(liveQuote?.ask) : null;
  const spread = validLiveQuote ? toNumber(liveQuote?.spread_price) : null;
  const latestClosed = [...bars].reverse().find((bar) => bar.is_closed === true) ?? bars[bars.length - 1] ?? null;
  const chartLastPrice = validLiveQuote ? toNumber(liveQuote?.last) ?? bid : toNumber(latestClosed?.close);
  const marketEntry = side === "buy" ? ask : bid;

  const entryPrice = orderType === "market"
    ? marketEntry
    : orderType === "limit"
      ? toNumber(limitPrice)
      : orderType === "stop"
        ? toNumber(stopPrice)
        : orderType === "stop_limit"
          ? toNumber(stopLimitPrice)
          : null;
  const stopPriceValue = stopEnabled ? toNumber(stopLoss) : null;
  const targetPriceValue = targetEnabled ? toNumber(takeProfit) : null;
  const volumeValue = toNumber(volume);
  // Financial risk and margin are deliberately not calculated in the browser.
  // Release 1 has no server-side order-preview/risk endpoint or account-currency conversion.
  const monetaryRisk: number | null = null;
  const rewardRisk: number | null = null;
  const stopDistanceValid = !stopEnabled || stopPriceValue === null || entryPrice === null || (side === "buy" ? stopPriceValue < entryPrice : stopPriceValue > entryPrice);
  const targetDistanceValid = !targetEnabled || targetPriceValue === null || entryPrice === null || (side === "buy" ? targetPriceValue > entryPrice : targetPriceValue < entryPrice);
  const draftBlockReason = systemStatus?.live_execution === "DISABLED_BY_SCOPE"
    ? "Release 1 intentionally excludes live order execution. The MT5 Agent exposes quotes and closed-bar snapshots only; no order submission, account sync, or broker acknowledgement endpoint exists."
    : "A broker execution adapter, server-side risk gate, idempotency, audit, and reconciliation are required before live orders can be enabled.";
  const pendingPrice = orderType === "limit" ? toNumber(limitPrice) : orderType === "stop" ? toNumber(stopPrice) : null;
  const pendingPriceDirectionInvalid = validLiveQuote && pendingPrice !== null && (
    orderType === "limit"
      ? (side === "buy" ? pendingPrice >= (ask ?? Number.POSITIVE_INFINITY) : pendingPrice <= (bid ?? Number.NEGATIVE_INFINITY))
      : (side === "buy" ? pendingPrice <= (ask ?? Number.NEGATIVE_INFINITY) : pendingPrice >= (bid ?? Number.POSITIVE_INFINITY))
  );
  const ocoDirectionInvalid = validLiveQuote && orderType === "oco" && (
    (toNumber(ocoBuyPrice) !== null && ask !== null && Number(ocoBuyPrice) <= ask) ||
    (toNumber(ocoSellPrice) !== null && bid !== null && Number(ocoSellPrice) >= bid)
  );
  const orderReviewErrors = [
    !volumeValue || volumeValue <= 0 ? "Enter a positive volume." : "",
    orderType === "market" && !validLiveQuote ? "Market order requires a fresh quote." : "",
    orderType === "limit" && (toNumber(limitPrice) === null || Number(limitPrice) <= 0) ? "Enter a valid positive limit price." : "",
    orderType === "stop" && (toNumber(stopPrice) === null || Number(stopPrice) <= 0) ? "Enter a valid positive stop trigger price." : "",
    orderType === "stop_limit" && (toNumber(stopPrice) === null || Number(stopPrice) <= 0 || toNumber(stopLimitPrice) === null || Number(stopLimitPrice) <= 0) ? "Enter valid positive stop trigger and limit prices." : "",
    orderType === "oco" && (toNumber(ocoBuyPrice) === null || Number(ocoBuyPrice) <= 0 || toNumber(ocoSellPrice) === null || Number(ocoSellPrice) <= 0) ? "Enter valid positive prices for both OCO legs." : "",
    pendingPriceDirectionInvalid ? (orderType === "limit" ? "Limit price is on the wrong side of the current market." : "Stop trigger is on the wrong side of the current market.") : "",
    ocoDirectionInvalid ? "OCO Buy Stop must be above Ask and Sell Stop must be below Bid." : "",
    toNumber(maxDeviation) === null || Number(maxDeviation) < 0 ? "Maximum deviation must be zero or a positive number." : "",
    !stopDistanceValid ? "Stop Loss is on the wrong side of Entry." : "",
    !targetDistanceValid ? "Take Profit is on the wrong side of Entry." : "",
    stopEnabled && (stopPriceValue === null || stopPriceValue <= 0) ? "Stop Loss is enabled but its price is missing or invalid." : "",
    targetEnabled && (targetPriceValue === null || targetPriceValue <= 0) ? "Take Profit is enabled but its price is missing or invalid." : "",
    isReplay ? "Exit Replay before preparing a live order." : "",
  ].filter(Boolean);
  const orderPlanValid = orderReviewErrors.length === 0;

  const tradePlan: TradePlan = {
    side,
    entry: entryPrice === null ? "" : String(entryPrice),
    stopLoss,
    takeProfit,
    stopEnabled,
    targetEnabled,
  };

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
  };

  const saveDraft = () => {
    const draft = { symbol: dataset?.symbol ?? "XAUUSD", orderType, side, volume, limitPrice, stopPrice, stopLimitPrice, stopLoss, takeProfit, stopEnabled, targetEnabled, ocoBuyPrice, ocoSellPrice, expiration, maxDeviation, savedAt: new Date().toISOString(), state: "LOCAL_DRAFT_NOT_SUBMITTED" };
    try {
      window.localStorage.setItem("quantumtrade-live-order-draft-v1", JSON.stringify(draft));
      setDraftSaved(true);
      onNotice("Order draft saved in this browser only. It has not been sent to MT5 or a broker.");
    } catch {
      onNotice("Browser storage is unavailable; the draft remains in the current screen only.");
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

  const setPlanValue = (setter: (value: string) => void) => (value: string) => { setter(value); setDraftSaved(false); };

  const chartPriceDigits = Number.isInteger(instrument?.digits) ? Math.max(0, Math.min(10, Number(instrument?.digits))) : 2;
  const orderDetails = orderType === "market"
    ? [{ label: "Estimated Fill", value: formatPrice(entryPrice, chartPriceDigits) }, { label: "Bid / Ask", value: `${formatPrice(bid, chartPriceDigits)} / ${formatPrice(ask, chartPriceDigits)}` }, { label: "Spread", value: formatPrice(spread, chartPriceDigits) }]
    : orderType === "limit"
      ? [{ label: "Limit Price", value: formatPrice(toNumber(limitPrice), chartPriceDigits) }]
      : orderType === "stop"
        ? [{ label: "Stop Trigger", value: formatPrice(toNumber(stopPrice), chartPriceDigits) }]
        : orderType === "stop_limit"
          ? [{ label: "Stop Trigger", value: formatPrice(toNumber(stopPrice), chartPriceDigits) }, { label: "Limit Price", value: formatPrice(toNumber(stopLimitPrice), chartPriceDigits) }]
          : [{ label: "Buy Stop", value: formatPrice(toNumber(ocoBuyPrice), chartPriceDigits) }, { label: "Sell Stop", value: formatPrice(toNumber(ocoSellPrice), chartPriceDigits) }];
  const barsForChart = bars;

  return (
    <div className="live-trading-workspace" dir="rtl">
      <div className="live-trading-main-grid">
        <section className="live-chart-card" id="live-trading-chart" aria-label="Live trading chart workspace">
          <div className="live-chart-header">
            <div className="live-chart-title"><strong>{dataset?.symbol ?? "XAUUSD"} · {dataset?.timeframe ?? "—"} · FX</strong><span className={validLiveQuote ? "is-live" : "is-muted"}>{validLiveQuote ? "LIVE QUOTE" : "HISTORICAL / NO LIVE QUOTE"}</span></div>
            <div className="live-chart-ohlc">
              {latestClosed ? <>
                <span>O <b>{formatPrice(toNumber(latestClosed.open), chartPriceDigits)}</b></span>
                <span>H <b>{formatPrice(toNumber(latestClosed.high), chartPriceDigits)}</b></span>
                <span>L <b>{formatPrice(toNumber(latestClosed.low), chartPriceDigits)}</b></span>
                <span>C <b>{formatPrice(toNumber(latestClosed.close), chartPriceDigits)}</b></span>
              </> : <span>در انتظار داده OHLC</span>}
              {liveQuote?.state === "QUOTE_AVAILABLE" && validLiveQuote ? <span className="live-chart-current-price">Bid {formatPrice(bid, chartPriceDigits)} · Ask {formatPrice(ask, chartPriceDigits)}</span> : null}
            </div>
          </div>
          <div className="live-chart-statusline">
            <QuoteQualityBadge quote={liveQuote} feedState={feedState} isReplay={isReplay}/>
            <span>{dataset ? `${dataset.timeframe} · ${dataset.bar_count.toLocaleString("en-US")} closed bars` : "No dataset selected"}</span>
            <span className="live-chart-last-price">Last {formatPrice(chartLastPrice, chartPriceDigits)}</span>
            <span className="live-chart-spread">Spread {formatPrice(spread, chartPriceDigits)}</span>
            {dataset?.classification === "SYNTHETIC" ? <span className="live-data-tag is-warning">SYNTHETIC QA</span> : dataset?.source_label?.startsWith("MetaTrader 5 read-only agent;") ? <span className="live-data-tag">MT5 SNAPSHOT</span> : <span className="live-data-tag">USER-SUPPLIED DATA</span>}
            <span className="live-chart-status-spacer"/>
            <span className="live-chart-source">{volumeSource === "real_volume" ? "Broker reported volume" : volumeSource === "tick_volume" ? "Broker tick volume" : "Volume unavailable"}</span>
          </div>
          <div className="live-chart-canvas-wrap" style={{ height: `${chartHeight}px` }}>
            {isLoadingBars ? <div className="live-chart-loading"><span className="loading-ring"/>Loading market bars…</div> : null}
            {barsForChart.length ? (
              <div className="chart-shell reference-chart-shell live-chart-shell" style={{ height: "100%", width: `${chartWidthPercent}%`, minWidth: 320, maxWidth: "100%", marginInline: "auto" }}>
                <MarketChart
                  bars={barsForChart}
                  volumeSource={volumeSource}
                  liveBar={!isReplay && validLiveQuote && liveQuote !== null && liveQuote.current_bar !== null ? toLiveMarketBar(liveQuote.current_bar) : null}
                  ariaLabel="XAUUSD live trading candlestick chart with broker quote provenance"
                  hasMoreHistory={hasMoreBars && !isReplay}
                  isLoadingOlderHistory={isLoadingOlderBars}
                  onLoadOlderHistory={onLoadOlderHistory}
                  indicators={isReplay ? [] : indicators}
                  signalMarkers={isReplay ? [] : signalMarkers}
                  trades={isReplay ? [] : trades}
                  height={chartHeight}
                  widthPercent={chartWidthPercent}
                  onHeightChange={onHeightChange}
                  onWidthChange={onWidthChange}
                  drawingCommand={drawingCommand}
                />
                <ReferenceChartOverlays bars={barsForChart} volumeSource={volumeSource} symbol={dataset?.symbol ?? "XAUUSD"} timeframe={dataset?.timeframe ?? "—"} indicators={selectedIndicators}/>
                {orderType !== "oco" ? <TradePlanOverlay bars={barsForChart} plan={tradePlan} onChange={onTradeLevelChange}/> : null}
              </div>
            ) : !isLoadingBars ? (
              <div className="live-chart-empty"><TerminalIcon name="chart" size={28}/><strong>داده بازار بارگذاری نشده است</strong><p>Select or import a verified XAUUSD dataset. Live execution remains locked until a fresh broker quote and approved execution adapter are available.</p></div>
            ) : null}
          </div>
          <div className="live-chart-footer"><span><i/> Market structure layers are OHLC-derived candidates; they are not trade instructions.</span><button type="button" onClick={onOpenStatus}><TerminalIcon name="database" size={13}/> Data &amp; connection status</button></div>
        </section>

        <aside className="live-order-column" aria-label="Order execution and market depth">
          <section className="live-order-card">
            <div className="live-order-card-heading"><div><h2>ثبت سفارش</h2><span>پیش‌نویس با کنترل ریسک</span></div><span className="live-readonly-chip"><TerminalIcon name="shield" size={12}/> فقط‌خواندنی</span></div>
            <div className="live-order-type-tabs" role="tablist" aria-label="نوع سفارش">
              {ORDER_TYPES.map((type) => <button key={type.id} type="button" role="tab" aria-selected={orderType === type.id} className={orderType === type.id ? "is-active" : ""} onClick={() => { setOrderType(type.id); setDraftSaved(false); }}>{type.label}</button>)}
            </div>
            <div className="live-side-actions">
              <button type="button" className={`live-side-button is-buy${orderType !== "oco" && side === "buy" ? " is-selected" : ""}`} onClick={() => { setSide("buy"); setDraftSaved(false); }} disabled={orderType === "oco"}><TerminalIcon name="arrow-up" size={20}/><span>{orderType === "oco" ? "Buy Leg" : "Buy"}</span><small>{validLiveQuote ? formatPrice(ask, chartPriceDigits) : "Ask —"}</small></button>
              <button type="button" className={`live-side-button is-sell${orderType !== "oco" && side === "sell" ? " is-selected" : ""}`} onClick={() => { setSide("sell"); setDraftSaved(false); }} disabled={orderType === "oco"}><TerminalIcon name="arrow-down" size={20}/><span>{orderType === "oco" ? "Sell Leg" : "Sell"}</span><small>{validLiveQuote ? formatPrice(bid, chartPriceDigits) : "Bid —"}</small></button>
            </div>
            {orderType === "oco" ? <p className="live-oco-note">OCO creates two opposing trigger legs. The single-position chart overlay is hidden while both entries are configured independently.</p> : null}
            <div className="live-order-form">
              <div className="live-order-section-label"><span>حجم (لات)</span><small>{instrument?.status === "SPEC_REPORTED_BY_MT5_TERMINAL" ? "Tick / contract spec reported · lot rules unavailable" : "Broker volume constraints unavailable"}</small></div>
              <div className="live-volume-control"><input aria-label="حجم سفارش به لات" value={volume} onChange={(event) => { setVolume(event.target.value); setDraftSaved(false); }} type="number" min="0" step="0.01"/><button type="button" aria-label="کاهش حجم" onClick={() => changeVolume(-1)}><TerminalIcon name="minus" size={15}/></button><button type="button" aria-label="افزایش حجم" onClick={() => changeVolume(1)}><TerminalIcon name="plus-circle" size={17}/></button></div>
              <div className="live-volume-presets">{QUICK_VOLUMES.map((value) => <button key={value} type="button" className={volume === value ? "is-active" : ""} onClick={() => { setVolume(value); setDraftSaved(false); }}>{value}</button>)}</div>

              {orderType === "limit" ? <OrderField label="Limit Price" value={limitPrice} onChange={setPlanValue(setLimitPrice)} placeholder="قیمت سفارش محدود را وارد کنید"/> : null}
              {orderType === "stop" ? <OrderField label="Stop Trigger Price" value={stopPrice} onChange={setPlanValue(setStopPrice)} placeholder="قیمت فعال‌سازی را وارد کنید"/> : null}
              {orderType === "stop_limit" ? <div className="live-order-field-grid"><OrderField label="Trigger Price" value={stopPrice} onChange={setPlanValue(setStopPrice)} placeholder="فعال‌سازی"/><OrderField label="Limit Price" value={stopLimitPrice} onChange={setPlanValue(setStopLimitPrice)} placeholder="محدود"/></div> : null}
              {orderType === "oco" ? <div className="live-order-field-grid"><OrderField label="Buy Stop" value={ocoBuyPrice} onChange={setPlanValue(setOcoBuyPrice)} placeholder="قیمت فعال‌سازی بالایی"/><OrderField label="Sell Stop" value={ocoSellPrice} onChange={setPlanValue(setOcoSellPrice)} placeholder="قیمت فعال‌سازی پایینی"/></div> : null}

              <div className="live-order-risk-fields">
                <div className="live-order-check-row"><label><input type="checkbox" checked={stopEnabled} onChange={(event) => { setStopEnabled(event.target.checked); setDraftSaved(false); }}/><span>SL</span></label><OrderField label="Stop Loss price" value={stopLoss} onChange={setPlanValue(setStopLoss)} placeholder="تعیین حد ضرر" disabled={!stopEnabled}/></div>
                <div className="live-order-check-row"><label><input type="checkbox" checked={targetEnabled} onChange={(event) => { setTargetEnabled(event.target.checked); setDraftSaved(false); }}/><span>TP</span></label><OrderField label="Take Profit price" value={takeProfit} onChange={setPlanValue(setTakeProfit)} placeholder="تعیین حد سود" disabled={!targetEnabled}/></div>
              </div>

              <details className="live-order-advanced">
                <summary>محدودیت‌های اجرا <span>لغزش قیمت · انقضا</span></summary>
                <div className="live-order-field-grid live-order-advanced-fields"><OrderField label="Max deviation" value={maxDeviation} onChange={setPlanValue(setMaxDeviation)} step="1" suffix="points"/><label className="live-order-field"><span>زمان انقضا</span><input type="datetime-local" value={expiration} onChange={(event) => { setExpiration(event.target.value); setDraftSaved(false); }} /></label></div>
              </details>
              <div className="live-risk-summary">
                <div><span>ریسک تخمینی</span><strong>—</strong></div>
                <div><span>ریسک / ارزش حساب</span><strong>—</strong></div>
                <div><span>R : R</span><strong>—</strong></div>
              </div>
              <div className={`live-order-validation${orderReviewErrors.length ? " is-warning" : " is-ready"}`} role="status">
                <i/>{orderReviewErrors.length ? orderReviewErrors[0] : "Draft fields are complete. Server-side risk, margin and account-currency calculations are not available in this release."}
              </div>
              <button type="button" className="live-place-button" onClick={openPreview} disabled={isReplay || isReadOnly}>
                <TerminalIcon name="shield" size={16}/>{isReplay ? "Exit Replay to Trade" : "Place Order"}
              </button>
              <button type="button" className="live-save-draft" onClick={saveDraft} disabled={isReadOnly}>{draftSaved ? <TerminalIcon name="database" size={14}/> : <TerminalIcon name="database" size={14}/>} {draftSaved ? "Draft Saved Locally" : "Save Order Draft"}</button>
              <p className="live-order-footnote">No order will be transmitted. Live execution is disabled in this release.</p>
            </div>
          </section>

          <section className={`live-depth-card${showDepth ? " is-expanded" : " is-collapsed"}`}>
            <header><div><h2>Market Depth (L2)</h2><span>وابسته به کارگزار / محل اجرا</span></div><button type="button" className={showDepth ? "is-on" : ""} onClick={() => setShowDepth((value) => !value)} aria-pressed={showDepth} title="تغییر نمایش پنل عمق بازار"/></header>
            {showDepth ? <>
              <div className="live-depth-empty"><TerminalIcon name="layers" size={18}/><strong>Level 2 feed unavailable</strong><p>The current MT5 read-only Agent publishes Bid/Ask quotes and bars only. It does not publish market depth.</p><button type="button" onClick={onOpenStatus}>مشاهده وضعیت داده</button></div>
              <div className="live-depth-footer"><span>عمق خرید <b>—</b></span><span>عمق فروش <b>—</b></span><span>عدم‌تعادل <b>—</b></span></div>
            </> : null}
          </section>
        </aside>
      </div>

      <section className="live-bottom-workspace" aria-label="محیط مدیریت معاملات">
        <div className="live-positions-card">
          <div className="live-position-tabs" role="tablist" aria-label="زبانه‌های مدیریت معاملات">
            {(["Positions", "Orders", "History", "Journal"] as PositionTab[]).map((tab) => <button key={tab} type="button" role="tab" aria-selected={positionTab === tab} className={positionTab === tab ? "is-active" : ""} onClick={() => setPositionTab(tab)}>{tab}{tab === "Positions" || tab === "Orders" ? <span> (—)</span> : null}</button>)}
            <span className="live-tabs-spacer"/><button type="button" className="live-refresh-button" onClick={onOpenStatus} title="جزئیات اتصال حساب"><TerminalIcon name="refresh" size={14}/></button>
          </div>
          <div className="live-position-table-scroll">
            {positionTab === "Positions" || positionTab === "Orders" ? (
              <table className="live-position-table"><thead><tr>
                {positionTab === "Positions" ? <><th>نماد</th><th>نوع</th><th>حجم</th><th>قیمت ورود</th><th>قیمت فعلی</th><th>P/L</th><th>SL</th><th>TP</th><th>وضعیت</th><th>عملیات</th></> : <><th>نماد</th><th>نوع سفارش</th><th>قیمت درخواستی</th><th>حجم</th><th>SL</th><th>TP</th><th>زمان انقضا</th><th>وضعیت</th></>}
              </tr></thead><tbody><tr><td colSpan={positionTab === "Positions" ? 10 : 8}><div className="live-table-empty"><TerminalIcon name="database" size={16}/><span>{positionTab === "Positions" ? "MT5 account positions are not exposed by the current read-only Agent." : "No broker pending orders are synchronized."}</span></div></td></tr></tbody></table>
            ) : positionTab === "History" ? (
              <div className="live-table-empty live-tab-empty"><TerminalIcon name="clock" size={17}/><span>Broker execution history is unavailable until account read integration is implemented.</span></div>
            ) : (
              <div className="live-journal-workspace">
                <label htmlFor="live-trading-journal-note">یادداشت معامله <span>به‌صورت محلی در این مرورگر ذخیره شده · همگام‌سازی نشده است</span></label>
                <textarea id="live-trading-journal-note" value={journalNote} onChange={(event) => setJournalNote(event.target.value)} placeholder="Record your entry rationale, market context, execution observations and review notes…" rows={3}/>
                <div><small>{journalSavedAt ? `Last saved ${new Date(journalSavedAt).toLocaleString()}` : "No local note saved yet"}</small><button type="button" onClick={() => { const savedAt = new Date().toISOString(); try { window.localStorage.setItem("quantumtrade-live-journal-v1", JSON.stringify({ text: journalNote, savedAt })); setJournalSavedAt(savedAt); onNotice("Journal note saved locally in this browser. It has not been synchronized to the server."); } catch { onNotice("Browser storage is unavailable; the note was not saved."); } }}>ذخیره یادداشت</button></div>
              </div>
            )}
          </div>
        </div>
        <section className="live-account-card" aria-label="خلاصه حساب">
          <header><div><h2>خلاصه حساب</h2><span>{mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE" ? "Snapshot available · no live account sync" : "MT5 account connection unavailable"}</span></div><button type="button" onClick={onOpenStatus} aria-label="جزئیات حساب"><TerminalIcon name="maximize" size={14}/></button></header>
          <div className="live-account-metrics"><div><span>موجودی</span><strong>—</strong></div><div><span>ارزش خالص حساب</span><strong>—</strong></div><div><span>مارجین آزاد</span><strong>—</strong></div></div>
          <div className="live-account-pnl"><div><span>سود و زیان روزانه</span><strong>—</strong><small>از عامل داده بازارِ فقط‌خواندنی در دسترس نیست</small></div><div className="live-equity-empty"><TerminalIcon name="activity" size={20}/><span>منحنی ارزش حساب در دسترس نیست</span></div></div>
        </section>
      </section>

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
