import type { LiveQuote, MarketBar } from "@/lib/types";

export type FeedState = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";
export type OrderType = "market" | "limit" | "stop" | "stop_limit" | "oco";
export type OrderSide = "buy" | "sell";
export type TradeLevel = "entry" | "stopLoss" | "takeProfit";
export type PositionTab = "Positions" | "Orders" | "History" | "Journal";
export type JournalBias = "bullish" | "bearish" | "neutral";
export type JournalSetupTag = "ICT Sweep" | "BOS Pullback" | "VWAP Mean Rev" | "Breakout" | "Session Note";

export type TradePlan = {
  side: OrderSide;
  entry: string;
  stopLoss: string;
  takeProfit: string;
  stopEnabled: boolean;
  targetEnabled: boolean;
};

export type OrderDetailItem = {
  label: string;
  value: string;
};

export type LocalOrderDraft = {
  id?: string;
  symbol: string;
  orderType: OrderType;
  side: OrderSide;
  volume: string;
  limitPrice: string;
  stopPrice: string;
  stopLimitPrice: string;
  stopLoss: string;
  takeProfit: string;
  stopEnabled: boolean;
  targetEnabled: boolean;
  ocoBuyPrice: string;
  ocoSellPrice: string;
  expiration: string;
  maxDeviation: string;
  savedAt: string;
  state: "LOCAL_DRAFT_NOT_SUBMITTED";
};

export type LocalJournalEntry = {
  text: string;
  savedAt: string;
};

export type StructuredJournalEntry = {
  id: string;
  symbol: string;
  timeframe: string;
  setupTag: JournalSetupTag;
  bias: JournalBias;
  checklist: {
    quoteVerified: boolean;
    stopDefined: boolean;
    sessionAligned: boolean;
    spreadChecked: boolean;
  };
  text: string;
  savedAt: string;
};

export type StructureLevelsSummary = {
  sessionHigh: number;
  sessionLow: number;
  prevHigh: number | null;
  prevLow: number | null;
  atr14: number;
  rangePositionPct: number | null;
  lastClose: number;
};

export type BracketSuggestion = {
  entryPrice: string | null;
  stopLoss: string;
  takeProfit: string;
};

export type PriceDistanceSummary = {
  stopDistance: number | null;
  targetDistance: number | null;
  geometryRatio: number | null;
};

export type OrderValidationInput = {
  orderType: OrderType;
  side: OrderSide;
  volume: string;
  limitPrice: string;
  stopPrice: string;
  stopLimitPrice: string;
  ocoBuyPrice: string;
  ocoSellPrice: string;
  stopLoss: string;
  takeProfit: string;
  stopEnabled: boolean;
  targetEnabled: boolean;
  maxDeviation: string;
  validLiveQuote: boolean;
  bid: number | null;
  ask: number | null;
  isReplay: boolean;
};

export type OrderValidationResult = {
  volumeValue: number | null;
  entryPrice: number | null;
  stopPriceValue: number | null;
  targetPriceValue: number | null;
  stopDistanceValid: boolean;
  targetDistanceValid: boolean;
  pendingPriceDirectionInvalid: boolean;
  ocoDirectionInvalid: boolean;
  errors: string[];
  isValid: boolean;
};

export const LIVE_CHART_DEFAULT_HEIGHT = 480;
export const LIVE_CHART_MIN_HEIGHT = 340;
export const LIVE_CHART_MAX_HEIGHT = 860;
export const LIVE_CHART_MIN_WIDTH = 60;
export const LIVE_CHART_MAX_WIDTH = 100;
export const LIVE_CHART_SIZE_STORAGE_KEY = "quantumtrade-live-chart-size-v1";
export const LIVE_ORDER_DRAFT_STORAGE_KEY = "quantumtrade-live-order-draft-v1";
export const LIVE_ORDER_DRAFTS_LIST_STORAGE_KEY = "quantumtrade-live-order-drafts-v1";
export const LIVE_JOURNAL_STORAGE_KEY = "quantumtrade-live-journal-v1";
export const LIVE_JOURNAL_ENTRIES_STORAGE_KEY = "quantumtrade-live-journal-entries-v1";

export function toFiniteNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function clampPriceDigits(digits: unknown): number {
  if (typeof digits !== "number" || !Number.isInteger(digits)) return 2;
  return Math.max(0, Math.min(10, digits));
}

export function clampLiveChartHeight(value: number): number {
  if (!Number.isFinite(value)) return LIVE_CHART_DEFAULT_HEIGHT;
  return Math.max(LIVE_CHART_MIN_HEIGHT, Math.min(LIVE_CHART_MAX_HEIGHT, Math.round(value)));
}

export function clampLiveChartWidth(value: number): number {
  if (!Number.isFinite(value)) return LIVE_CHART_MAX_WIDTH;
  return Math.max(LIVE_CHART_MIN_WIDTH, Math.min(LIVE_CHART_MAX_WIDTH, Math.round(value)));
}

export function formatLivePrice(value: number | null | undefined, digits = 2): string {
  return value !== null && value !== undefined && Number.isFinite(value)
    ? value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : "—";
}

export function formatFixedInputPrice(value: number, digits = 2): string {
  return value.toFixed(clampPriceDigits(digits));
}

export function formatQuoteAge(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "Age unknown";
  }
  if (seconds < 1) return "<1s";
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

export function isLiveQuoteUsable(quote: LiveQuote | null, state: FeedState): boolean {
  if (!quote || state !== "CONNECTED" || quote.state !== "QUOTE_AVAILABLE") return false;
  const bid = toFiniteNumber(quote.bid);
  const ask = toFiniteNumber(quote.ask);
  const age = toFiniteNumber(quote.age_seconds);
  return (
    bid !== null &&
    ask !== null &&
    bid > 0 &&
    ask >= bid &&
    age !== null &&
    age >= 0 &&
    age <= 5
  );
}

export function computeTradePlanRange(bars: MarketBar[]): { min: number; max: number } | null {
  if (!bars.length) return null;
  const lows = bars.map((bar) => Number(bar.low)).filter(Number.isFinite);
  const highs = bars.map((bar) => Number(bar.high)).filter(Number.isFinite);
  if (!lows.length || !highs.length) return null;
  const min = Math.min(...lows);
  const max = Math.max(...highs);
  const padding = Math.max((max - min) * 0.12, 0.00001);
  return { min: min - padding, max: max + padding };
}

export function priceToTopPercent(price: number, range: { min: number; max: number } | null): number {
  if (!range || range.max <= range.min || !Number.isFinite(price)) return 50;
  return Math.max(0, Math.min(100, ((range.max - price) / (range.max - range.min)) * 100));
}

export function topOffsetToPrice(
  offsetY: number,
  containerHeight: number,
  range: { min: number; max: number } | null,
): number | null {
  if (!range || containerHeight <= 0 || !Number.isFinite(offsetY)) return null;
  const fraction = Math.max(0, Math.min(1, offsetY / containerHeight));
  return range.max - fraction * (range.max - range.min);
}

export function stepTradeLevelPrice(current: number, direction: -1 | 1, increment = 0.01): number {
  return Number((current + direction * increment).toFixed(5));
}

export function computeStructureLevels(
  bars: MarketBar[],
  referencePrice: number | null,
): StructureLevelsSummary | null {
  if (!bars.length) return null;
  const parsed = bars
    .map((bar) => ({
      high: Number(bar.high),
      low: Number(bar.low),
      close: Number(bar.close),
    }))
    .filter((bar) => Number.isFinite(bar.high) && Number.isFinite(bar.low) && Number.isFinite(bar.close));

  if (!parsed.length) return null;

  const sessionWindow = parsed.slice(-24);
  const prevWindow = parsed.length > 24 ? parsed.slice(-48, -24) : [];

  const sessionHigh = Math.max(...sessionWindow.map((b) => b.high));
  const sessionLow = Math.min(...sessionWindow.map((b) => b.low));
  const prevHigh = prevWindow.length ? Math.max(...prevWindow.map((b) => b.high)) : null;
  const prevLow = prevWindow.length ? Math.min(...prevWindow.map((b) => b.low)) : null;

  const trValues: number[] = [];
  const atrStart = Math.max(0, parsed.length - 14);
  for (let i = atrStart; i < parsed.length; i += 1) {
    const curr = parsed[i];
    const prevClose = i > 0 ? parsed[i - 1].close : curr.close;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prevClose),
      Math.abs(curr.low - prevClose),
    );
    if (Number.isFinite(tr) && tr >= 0) trValues.push(tr);
  }
  const atr14 = trValues.length ? trValues.reduce((sum, v) => sum + v, 0) / trValues.length : 0;
  const lastClose = parsed[parsed.length - 1].close;
  const ref = referencePrice !== null && Number.isFinite(referencePrice) ? referencePrice : lastClose;
  const span = sessionHigh - sessionLow;
  const rangePositionPct =
    span > 0 ? Math.max(0, Math.min(100, ((ref - sessionLow) / span) * 100)) : null;

  return {
    sessionHigh,
    sessionLow,
    prevHigh,
    prevLow,
    atr14,
    rangePositionPct,
    lastClose,
  };
}

export function suggestBracketFromBars(params: {
  bars: MarketBar[];
  side: OrderSide;
  orderType: OrderType;
  bid: number | null;
  ask: number | null;
  lastClose: number | null;
  digits: number;
}): BracketSuggestion | null {
  const { bars, side, orderType, bid, ask, lastClose, digits } = params;
  const structure = computeStructureLevels(bars, lastClose);
  const anchor = side === "buy" ? ask ?? lastClose ?? structure?.lastClose ?? null : bid ?? lastClose ?? structure?.lastClose ?? null;
  if (anchor === null || !Number.isFinite(anchor) || anchor <= 0) return null;

  const fallbackStep = Math.max(anchor * 0.0025, 0.5);
  const atr = structure && structure.atr14 > 0 ? structure.atr14 : fallbackStep;

  let effectiveEntry = anchor;
  let suggestedEntryString: string | null = null;

  if (orderType === "limit") {
    effectiveEntry = side === "buy" ? anchor - atr * 0.6 : anchor + atr * 0.6;
    suggestedEntryString = formatFixedInputPrice(effectiveEntry, digits);
  } else if (orderType === "stop" || orderType === "stop_limit") {
    effectiveEntry = side === "buy" ? anchor + atr * 0.6 : anchor - atr * 0.6;
    suggestedEntryString = formatFixedInputPrice(effectiveEntry, digits);
  }

  const slPrice = side === "buy" ? effectiveEntry - atr * 1.5 : effectiveEntry + atr * 1.5;
  const tpPrice = side === "buy" ? effectiveEntry + atr * 3.0 : effectiveEntry - atr * 3.0;

  return {
    entryPrice: suggestedEntryString,
    stopLoss: formatFixedInputPrice(Math.max(0.01, slPrice), digits),
    takeProfit: formatFixedInputPrice(Math.max(0.01, tpPrice), digits),
  };
}

export function computePriceDistanceSummary(params: {
  entryPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  stopEnabled: boolean;
  targetEnabled: boolean;
}): PriceDistanceSummary {
  const { entryPrice, stopLoss, takeProfit, stopEnabled, targetEnabled } = params;
  if (entryPrice === null || !Number.isFinite(entryPrice)) {
    return { stopDistance: null, targetDistance: null, geometryRatio: null };
  }
  const stopDistance =
    stopEnabled && stopLoss !== null && Number.isFinite(stopLoss)
      ? Math.abs(entryPrice - stopLoss)
      : null;
  const targetDistance =
    targetEnabled && takeProfit !== null && Number.isFinite(takeProfit)
      ? Math.abs(takeProfit - entryPrice)
      : null;
  const geometryRatio =
    stopDistance !== null && stopDistance > 0 && targetDistance !== null && targetDistance > 0
      ? targetDistance / stopDistance
      : null;

  return { stopDistance, targetDistance, geometryRatio };
}

export function validateOrderDraft(input: OrderValidationInput): OrderValidationResult {
  const {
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
  } = input;

  const marketEntry = side === "buy" ? ask : bid;
  const limitNum = toFiniteNumber(limitPrice);
  const stopNum = toFiniteNumber(stopPrice);
  const stopLimitNum = toFiniteNumber(stopLimitPrice);
  const ocoBuyNum = toFiniteNumber(ocoBuyPrice);
  const ocoSellNum = toFiniteNumber(ocoSellPrice);

  const entryPrice = orderType === "market"
    ? marketEntry
    : orderType === "limit"
      ? limitNum
      : orderType === "stop"
        ? stopNum
        : orderType === "stop_limit"
          ? stopLimitNum
          : null;

  const stopPriceValue = stopEnabled ? toFiniteNumber(stopLoss) : null;
  const targetPriceValue = targetEnabled ? toFiniteNumber(takeProfit) : null;
  const volumeValue = toFiniteNumber(volume);
  const deviationValue = toFiniteNumber(maxDeviation);

  const stopDistanceValid =
    !stopEnabled ||
    stopPriceValue === null ||
    entryPrice === null ||
    (side === "buy" ? stopPriceValue < entryPrice : stopPriceValue > entryPrice);

  const targetDistanceValid =
    !targetEnabled ||
    targetPriceValue === null ||
    entryPrice === null ||
    (side === "buy" ? targetPriceValue > entryPrice : targetPriceValue < entryPrice);

  const pendingPrice = orderType === "limit" ? limitNum : orderType === "stop" ? stopNum : null;
  const pendingPriceDirectionInvalid = Boolean(
    validLiveQuote &&
      pendingPrice !== null &&
      (orderType === "limit"
        ? side === "buy"
          ? pendingPrice >= (ask ?? Number.POSITIVE_INFINITY)
          : pendingPrice <= (bid ?? Number.NEGATIVE_INFINITY)
        : side === "buy"
          ? pendingPrice <= (ask ?? Number.NEGATIVE_INFINITY)
          : pendingPrice >= (bid ?? Number.POSITIVE_INFINITY)),
  );

  const ocoDirectionInvalid = Boolean(
    validLiveQuote &&
      orderType === "oco" &&
      ((ocoBuyNum !== null && ask !== null && ocoBuyNum <= ask) ||
        (ocoSellNum !== null && bid !== null && ocoSellNum >= bid)),
  );

  const errors = [
    !volumeValue || volumeValue <= 0 ? "Enter a positive volume." : "",
    orderType === "market" && !validLiveQuote ? "Market order requires a fresh quote." : "",
    orderType === "limit" && (limitNum === null || limitNum <= 0)
      ? "Enter a valid positive limit price."
      : "",
    orderType === "stop" && (stopNum === null || stopNum <= 0)
      ? "Enter a valid positive stop trigger price."
      : "",
    orderType === "stop_limit" &&
    (stopNum === null || stopNum <= 0 || stopLimitNum === null || stopLimitNum <= 0)
      ? "Enter valid positive stop trigger and limit prices."
      : "",
    orderType === "oco" &&
    (ocoBuyNum === null || ocoBuyNum <= 0 || ocoSellNum === null || ocoSellNum <= 0)
      ? "Enter valid positive prices for both OCO legs."
      : "",
    pendingPriceDirectionInvalid
      ? orderType === "limit"
        ? "Limit price is on the wrong side of the current market."
        : "Stop trigger is on the wrong side of the current market."
      : "",
    ocoDirectionInvalid ? "OCO Buy Stop must be above Ask and Sell Stop must be below Bid." : "",
    deviationValue === null || deviationValue < 0
      ? "Maximum deviation must be zero or a positive number."
      : "",
    !stopDistanceValid ? "Stop Loss is on the wrong side of Entry." : "",
    !targetDistanceValid ? "Take Profit is on the wrong side of Entry." : "",
    stopEnabled && (stopPriceValue === null || stopPriceValue <= 0)
      ? "Stop Loss is enabled but its price is missing or invalid."
      : "",
    targetEnabled && (targetPriceValue === null || targetPriceValue <= 0)
      ? "Take Profit is enabled but its price is missing or invalid."
      : "",
    isReplay ? "Exit Replay before preparing a live order." : "",
  ].filter(Boolean);

  return {
    volumeValue,
    entryPrice,
    stopPriceValue,
    targetPriceValue,
    stopDistanceValid,
    targetDistanceValid,
    pendingPriceDirectionInvalid,
    ocoDirectionInvalid,
    errors,
    isValid: errors.length === 0,
  };
}

export function buildOrderDetails(params: {
  orderType: OrderType;
  entryPrice: number | null;
  bid: number | null;
  ask: number | null;
  spread: number | null;
  limitPrice: string;
  stopPrice: string;
  stopLimitPrice: string;
  ocoBuyPrice: string;
  ocoSellPrice: string;
  digits: number;
}): OrderDetailItem[] {
  const {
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
    digits,
  } = params;

  if (orderType === "market") {
    return [
      { label: "Estimated Fill", value: formatLivePrice(entryPrice, digits) },
      { label: "Bid / Ask", value: `${formatLivePrice(bid, digits)} / ${formatLivePrice(ask, digits)}` },
      { label: "Spread", value: formatLivePrice(spread, digits) },
    ];
  }
  if (orderType === "limit") {
    return [{ label: "Limit Price", value: formatLivePrice(toFiniteNumber(limitPrice), digits) }];
  }
  if (orderType === "stop") {
    return [{ label: "Stop Trigger", value: formatLivePrice(toFiniteNumber(stopPrice), digits) }];
  }
  if (orderType === "stop_limit") {
    return [
      { label: "Stop Trigger", value: formatLivePrice(toFiniteNumber(stopPrice), digits) },
      { label: "Limit Price", value: formatLivePrice(toFiniteNumber(stopLimitPrice), digits) },
    ];
  }
  return [
    { label: "Buy Stop", value: formatLivePrice(toFiniteNumber(ocoBuyPrice), digits) },
    { label: "Sell Stop", value: formatLivePrice(toFiniteNumber(ocoSellPrice), digits) },
  ];
}

export function parseStoredOrderDraft(
  raw: string | null,
  activeSymbol?: string | null,
): Partial<LocalOrderDraft> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.state !== "LOCAL_DRAFT_NOT_SUBMITTED") return null;
    if (typeof parsed.symbol === "string" && activeSymbol && parsed.symbol !== activeSymbol) {
      return null;
    }
    const draft: Partial<LocalOrderDraft> = {};
    if (typeof parsed.id === "string") draft.id = parsed.id;
    if (typeof parsed.symbol === "string") draft.symbol = parsed.symbol;
    if (
      parsed.orderType === "market" ||
      parsed.orderType === "limit" ||
      parsed.orderType === "stop" ||
      parsed.orderType === "stop_limit" ||
      parsed.orderType === "oco"
    ) {
      draft.orderType = parsed.orderType;
    }
    if (parsed.side === "buy" || parsed.side === "sell") draft.side = parsed.side;
    if (typeof parsed.volume === "string") draft.volume = parsed.volume;
    if (typeof parsed.limitPrice === "string") draft.limitPrice = parsed.limitPrice;
    if (typeof parsed.stopPrice === "string") draft.stopPrice = parsed.stopPrice;
    if (typeof parsed.stopLimitPrice === "string") draft.stopLimitPrice = parsed.stopLimitPrice;
    if (typeof parsed.stopLoss === "string") draft.stopLoss = parsed.stopLoss;
    if (typeof parsed.takeProfit === "string") draft.takeProfit = parsed.takeProfit;
    if (typeof parsed.stopEnabled === "boolean") draft.stopEnabled = parsed.stopEnabled;
    if (typeof parsed.targetEnabled === "boolean") draft.targetEnabled = parsed.targetEnabled;
    if (typeof parsed.ocoBuyPrice === "string") draft.ocoBuyPrice = parsed.ocoBuyPrice;
    if (typeof parsed.ocoSellPrice === "string") draft.ocoSellPrice = parsed.ocoSellPrice;
    if (typeof parsed.expiration === "string") draft.expiration = parsed.expiration;
    if (typeof parsed.maxDeviation === "string") draft.maxDeviation = parsed.maxDeviation;
    if (typeof parsed.savedAt === "string") draft.savedAt = parsed.savedAt;
    return draft;
  } catch {
    return null;
  }
}

export function parseStoredDraftList(raw: string | null): LocalOrderDraft[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const results: LocalOrderDraft[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const single = parseStoredOrderDraft(JSON.stringify(item));
      if (!single || !single.orderType || !single.side) continue;
      results.push({
        id: single.id ?? `${single.savedAt ?? Date.now()}-${results.length}`,
        symbol: single.symbol ?? "XAUUSD",
        orderType: single.orderType,
        side: single.side,
        volume: single.volume ?? "0.10",
        limitPrice: single.limitPrice ?? "",
        stopPrice: single.stopPrice ?? "",
        stopLimitPrice: single.stopLimitPrice ?? "",
        stopLoss: single.stopLoss ?? "",
        takeProfit: single.takeProfit ?? "",
        stopEnabled: single.stopEnabled ?? true,
        targetEnabled: single.targetEnabled ?? true,
        ocoBuyPrice: single.ocoBuyPrice ?? "",
        ocoSellPrice: single.ocoSellPrice ?? "",
        expiration: single.expiration ?? "",
        maxDeviation: single.maxDeviation ?? "0",
        savedAt: single.savedAt ?? "",
        state: "LOCAL_DRAFT_NOT_SUBMITTED",
      });
    }
    return results.slice(0, 12);
  } catch {
    return [];
  }
}

export function appendStoredDraft(list: LocalOrderDraft[], draft: LocalOrderDraft): LocalOrderDraft[] {
  const id = draft.id ?? `${draft.savedAt}-${draft.orderType}-${draft.side}`;
  const entry: LocalOrderDraft = { ...draft, id };
  return [entry, ...list.filter((item) => item.id !== id)].slice(0, 12);
}

export function parseStoredJournal(raw: string | null): LocalJournalEntry | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { text?: unknown; savedAt?: unknown };
    if (typeof parsed.text !== "string") return null;
    return {
      text: parsed.text,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : "",
    };
  } catch {
    return null;
  }
}

export function parseStructuredJournalEntries(raw: string | null): StructuredJournalEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is StructuredJournalEntry => {
        if (!item || typeof item !== "object") return false;
        const candidate = item as Record<string, unknown>;
        return typeof candidate.id === "string" && typeof candidate.text === "string" && candidate.text.trim().length > 0;
      })
      .slice(0, 25);
  } catch {
    return [];
  }
}
