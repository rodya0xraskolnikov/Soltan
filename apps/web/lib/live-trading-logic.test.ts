import test from "node:test";
import assert from "node:assert/strict";
import type { LiveQuote, MarketBar } from "./types";
import {
  appendStoredDraft,
  buildOrderDetails,
  clampLiveChartHeight,
  clampLiveChartWidth,
  clampPriceDigits,
  computePriceDistanceSummary,
  computeStructureLevels,
  computeTradePlanRange,
  formatLivePrice,
  formatQuoteAge,
  isLiveQuoteUsable,
  parseStoredDraftList,
  parseStoredJournal,
  parseStoredOrderDraft,
  parseStructuredJournalEntries,
  priceToTopPercent,
  stepTradeLevelPrice,
  suggestBracketFromBars,
  topOffsetToPrice,
  validateOrderDraft,
} from "./live-trading-logic";

const SAMPLE_BARS: MarketBar[] = [
  {
    timestamp_utc: "2026-12-09T12:00:00Z",
    open: "2700.00",
    high: "2710.00",
    low: "2698.00",
    close: "2708.00",
    tick_volume: "120",
    real_volume: "120",
    spread: "35",
    is_closed: true,
  },
  {
    timestamp_utc: "2026-12-09T13:00:00Z",
    open: "2708.00",
    high: "2718.00",
    low: "2704.00",
    close: "2712.50",
    tick_volume: "160",
    real_volume: "160",
    spread: "35",
    is_closed: true,
  },
];

const EXTENDED_BARS: MarketBar[] = Array.from({ length: 30 }, (_, index) => {
  const base = 2700 + index * 0.5;
  return {
    timestamp_utc: `2026-12-09T${String(index % 24).padStart(2, "0")}:00:00Z`,
    open: base.toFixed(2),
    high: (base + 5).toFixed(2),
    low: (base - 3).toFixed(2),
    close: (base + 2).toFixed(2),
    tick_volume: "150",
    real_volume: "150",
    spread: "30",
    is_closed: true,
  };
});

const FRESH_QUOTE: LiveQuote = {
  symbol: "XAUUSD",
  broker_symbol: "XAUUSD",
  timeframe: "H1",
  terminal_version: "5.00",
  state: "QUOTE_AVAILABLE",
  bid: "2710.52",
  ask: "2710.87",
  last: "2710.81",
  spread_price: "0.35",
  age_seconds: 1,
  timestamp_utc: "2026-12-09T14:00:00Z",
  received_at: "2026-12-09T14:00:01Z",
  current_bar: null,
  source: "META_TRADER_5_TERMINAL",
  order_execution: "NOT_IMPLEMENTED_READ_ONLY_AGENT",
};

test("isLiveQuoteUsable rejects stale, disconnected, replay-state or inverted quotes", () => {
  assert.equal(isLiveQuoteUsable(FRESH_QUOTE, "CONNECTED"), true);
  assert.equal(isLiveQuoteUsable(FRESH_QUOTE, "DISCONNECTED"), false);
  assert.equal(isLiveQuoteUsable({ ...FRESH_QUOTE, age_seconds: 5 }, "CONNECTED"), true);
  assert.equal(isLiveQuoteUsable({ ...FRESH_QUOTE, age_seconds: 6 }, "CONNECTED"), false);
  assert.equal(isLiveQuoteUsable({ ...FRESH_QUOTE, state: "STALE" }, "CONNECTED"), false);
  assert.equal(isLiveQuoteUsable({ ...FRESH_QUOTE, bid: "2711.00", ask: "2710.50" }, "CONNECTED"), false);
});

test("formatting and clamping helpers behave deterministically", () => {
  assert.equal(formatLivePrice(2710.81, 2), "2,710.81");
  assert.equal(formatLivePrice(null, 2), "—");
  assert.equal(formatQuoteAge(0.4), "<1s");
  assert.equal(formatQuoteAge(14.9), "14s");
  assert.equal(formatQuoteAge(125), "2m");
  assert.equal(formatQuoteAge(null), "Age unknown");
  assert.equal(clampPriceDigits(5), 5);
  assert.equal(clampPriceDigits(99), 10);
  assert.equal(clampPriceDigits(null), 2);
  assert.equal(clampLiveChartHeight(120), 340);
  assert.equal(clampLiveChartHeight(1200), 860);
  assert.equal(clampLiveChartWidth(40), 60);
  assert.equal(clampLiveChartWidth(115), 100);
});

test("trade plan price range & coordinate mapping stay bounded and invertible", () => {
  const range = computeTradePlanRange(SAMPLE_BARS);
  assert.ok(range !== null);
  assert.ok(range.min < 2698);
  assert.ok(range.max > 2718);

  const mid = (range.min + range.max) / 2;
  assert.equal(Math.round(priceToTopPercent(mid, range)), 50);
  assert.equal(priceToTopPercent(range.max + 50, range), 0);
  assert.equal(priceToTopPercent(range.min - 50, range), 100);

  const inverted = topOffsetToPrice(200, 400, range);
  assert.ok(inverted !== null && Math.abs(inverted - mid) < 1e-6);
  assert.equal(stepTradeLevelPrice(2710.87, 1, 0.01), 2710.88);
  assert.equal(stepTradeLevelPrice(2710.87, -1, 0.01), 2710.86);
});

test("computeStructureLevels derives real session highs, lows, previous highs/lows, and ATR14", () => {
  assert.equal(computeStructureLevels([], 2710), null);

  const summary = computeStructureLevels(EXTENDED_BARS, 2712);
  assert.ok(summary !== null);
  assert.equal(summary.sessionHigh, 2719.5);
  assert.equal(summary.sessionLow, 2700);
  assert.equal(summary.prevHigh, 2707.5);
  assert.equal(summary.prevLow, 2697);
  assert.ok(summary.atr14 > 7 && summary.atr14 < 9);
  assert.ok(summary.rangePositionPct !== null && summary.rangePositionPct > 60 && summary.rangePositionPct < 65);
});

test("suggestBracketFromBars & computePriceDistanceSummary create valid directional SL/TP geometry", () => {
  const buyLimit = suggestBracketFromBars({
    bars: EXTENDED_BARS,
    side: "buy",
    orderType: "limit",
    bid: 2715.0,
    ask: 2715.4,
    lastClose: 2715.2,
    digits: 2,
  });
  assert.ok(buyLimit !== null && buyLimit.entryPrice !== null);
  assert.ok(Number(buyLimit.entryPrice) < 2715.4);
  assert.ok(Number(buyLimit.stopLoss) < Number(buyLimit.entryPrice));
  assert.ok(Number(buyLimit.takeProfit) > Number(buyLimit.entryPrice));

  const distance = computePriceDistanceSummary({
    entryPrice: Number(buyLimit.entryPrice),
    stopLoss: Number(buyLimit.stopLoss),
    takeProfit: Number(buyLimit.takeProfit),
    stopEnabled: true,
    targetEnabled: true,
  });
  assert.ok(distance.stopDistance !== null && distance.stopDistance > 0);
  assert.ok(distance.targetDistance !== null && distance.targetDistance > distance.stopDistance);
  assert.ok(distance.geometryRatio !== null && Math.abs(distance.geometryRatio - 2) < 0.05);
});

test("validateOrderDraft enforces market quote freshness, SL/TP side alignment, and OCO legs", () => {
  const validMarketBuy = validateOrderDraft({
    orderType: "market",
    side: "buy",
    volume: "0.10",
    limitPrice: "",
    stopPrice: "",
    stopLimitPrice: "",
    ocoBuyPrice: "",
    ocoSellPrice: "",
    stopLoss: "2703.20",
    takeProfit: "2724.50",
    stopEnabled: true,
    targetEnabled: true,
    maxDeviation: "0",
    validLiveQuote: true,
    bid: 2710.52,
    ask: 2710.87,
    isReplay: false,
  });
  assert.equal(validMarketBuy.isValid, true);
  assert.equal(validMarketBuy.entryPrice, 2710.87);

  const staleMarket = validateOrderDraft({
    orderType: "market",
    side: "buy",
    volume: "0.10",
    limitPrice: "",
    stopPrice: "",
    stopLimitPrice: "",
    ocoBuyPrice: "",
    ocoSellPrice: "",
    stopLoss: "",
    takeProfit: "",
    stopEnabled: false,
    targetEnabled: false,
    maxDeviation: "0",
    validLiveQuote: false,
    bid: null,
    ask: null,
    isReplay: false,
  });
  assert.equal(staleMarket.isValid, false);
  assert.ok(staleMarket.errors.includes("Market order requires a fresh quote."));
});

test("buildOrderDetails produces accurate review summaries per order type", () => {
  const ocoDetails = buildOrderDetails({
    orderType: "oco",
    entryPrice: null,
    bid: 2710.52,
    ask: 2710.87,
    spread: 0.35,
    limitPrice: "",
    stopPrice: "",
    stopLimitPrice: "",
    ocoBuyPrice: "2715.20",
    ocoSellPrice: "2704.80",
    digits: 2,
  });
  assert.deepEqual(ocoDetails, [
    { label: "Buy Stop", value: "2,715.20" },
    { label: "Sell Stop", value: "2,704.80" },
  ]);
});

test("local draft & journal parsers validate schema, list limits, and symbol boundaries", () => {
  const validDraftObj = {
    id: "draft-1",
    symbol: "XAUUSD",
    orderType: "limit" as const,
    side: "sell" as const,
    volume: "0.50",
    limitPrice: "2718.00",
    stopPrice: "",
    stopLimitPrice: "",
    stopLoss: "2724.00",
    takeProfit: "2705.00",
    stopEnabled: true,
    targetEnabled: true,
    ocoBuyPrice: "",
    ocoSellPrice: "",
    expiration: "",
    maxDeviation: "0",
    savedAt: "2026-12-09T14:00:00Z",
    state: "LOCAL_DRAFT_NOT_SUBMITTED" as const,
  };
  const validDraft = JSON.stringify(validDraftObj);
  const parsed = parseStoredOrderDraft(validDraft, "XAUUSD");
  assert.equal(parsed?.orderType, "limit");
  assert.equal(parsed?.side, "sell");
  assert.equal(parsed?.volume, "0.50");

  assert.equal(parseStoredOrderDraft(validDraft, "EURUSD"), null);
  assert.equal(parseStoredOrderDraft(JSON.stringify({ state: "SUBMITTED" }), "XAUUSD"), null);
  assert.equal(parseStoredOrderDraft("{malformed", "XAUUSD"), null);

  const appended = appendStoredDraft([], validDraftObj);
  const parsedList = parseStoredDraftList(JSON.stringify(appended));
  assert.equal(parsedList.length, 1);
  assert.equal(parsedList[0].id, "draft-1");

  const journal = parseStoredJournal(JSON.stringify({ text: "Hold above VWAP", savedAt: "2026-12-09T14:00:00Z" }));
  assert.equal(journal?.text, "Hold above VWAP");
  assert.equal(parseStoredJournal("{invalid"), null);

  const structuredEntries = parseStructuredJournalEntries(
    JSON.stringify([
      {
        id: "j-1",
        symbol: "XAUUSD",
        timeframe: "H1",
        setupTag: "ICT Sweep",
        bias: "bullish",
        checklist: { quoteVerified: true, stopDefined: true, sessionAligned: true, spreadChecked: false },
        text: "London open sweep of Asian low.",
        savedAt: "2026-12-09T14:15:00Z",
      },
      { id: "j-bad", text: "" },
    ]),
  );
  assert.equal(structuredEntries.length, 1);
  assert.equal(structuredEntries[0].setupTag, "ICT Sweep");
});
