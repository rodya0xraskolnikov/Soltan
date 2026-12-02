import type { MarketBar } from "./types";

export type ICTCandle = {
  index: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
};

export type ICTSwing = { index: number; time: string; price: number; kind: "high" | "low" };
export type ICTStructureEvent = { index: number; time: string; price: number; direction: "bullish" | "bearish"; label: "BOS" | "CHoCH" };
export type ICTLiquiditySweep = { index: number; time: string; price: number; direction: "bullish" | "bearish"; side: "buy-side" | "sell-side" };
export type ICTZone = {
  id: string;
  kind: "FVG" | "OB";
  direction: "bullish" | "bearish";
  lower: number;
  upper: number;
  index: number;
  time: string;
  source: "three-candle-gap" | "opposing-candle-before-break";
};
export type ICTProfileBin = { price: number; volume: number; index: number };
export type ICTValueArea = { poc: number; vah: number; val: number; total: number };
export type ICTSetup = {
  id: string;
  kind: "FVG" | "Order Block";
  direction: "Buy" | "Sell";
  lower: number;
  upper: number;
  stopLoss: number | null;
  takeProfit: number | null;
  riskReward: number | null;
  status: "Active" | "Watching" | "Invalidated";
  time: string;
  timeframe: string;
};
export type ICTAnalysis = {
  candles: ICTCandle[];
  swings: ICTSwing[];
  structureEvents: ICTStructureEvent[];
  liquiditySweeps: ICTLiquiditySweep[];
  zones: ICTZone[];
  profile: ICTProfileBin[];
  valueArea: ICTValueArea | null;
  atr: number | null;
  trend: "Uptrend" | "Downtrend" | "Consolidation" | "Unavailable";
  latest: ICTCandle | null;
  swingHigh: number | null;
  swingLow: number | null;
  buySideLiquidity: number | null;
  sellSideLiquidity: number | null;
  volumeAvailable: boolean;
  volumeSource: "real_volume" | "tick_volume" | null;
  setups: ICTSetup[];
  premium: { lower: number; upper: number } | null;
  discount: { lower: number; upper: number } | null;
};

function finiteNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || typeof value === "string" && value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeICTBars(bars: MarketBar[]): ICTCandle[] {
  return bars.map((bar, index) => {
    const realVolume = finiteNumber(bar.real_volume);
    const tickVolume = finiteNumber(bar.tick_volume);
    return {
      index,
      time: bar.timestamp_utc,
      open: finiteNumber(bar.open) ?? Number.NaN,
      high: finiteNumber(bar.high) ?? Number.NaN,
      low: finiteNumber(bar.low) ?? Number.NaN,
      close: finiteNumber(bar.close) ?? Number.NaN,
      volume: realVolume !== null && realVolume > 0 ? realVolume : tickVolume !== null && tickVolume > 0 ? tickVolume : null,
    };
  }).filter((bar) => Number.isFinite(new Date(bar.time).getTime())
    && Number.isFinite(bar.open) && Number.isFinite(bar.high) && Number.isFinite(bar.low) && Number.isFinite(bar.close)
    && bar.high >= bar.low && bar.high >= Math.max(bar.open, bar.close) && bar.low <= Math.min(bar.open, bar.close))
    .sort((left, right) => new Date(left.time).getTime() - new Date(right.time).getTime())
    .map((bar, index) => ({ ...bar, index }));
}

function calculateAtr(candles: ICTCandle[], period = 14): number | null {
  if (candles.length < 2) return null;
  const ranges = candles.map((candle, index) => {
    const previousClose = candles[index - 1]?.close ?? candle.close;
    return Math.max(candle.high - candle.low, Math.abs(candle.high - previousClose), Math.abs(candle.low - previousClose));
  });
  const sample = ranges.slice(-Math.min(period, ranges.length));
  return sample.reduce((sum, value) => sum + value, 0) / sample.length;
}

function findSwings(candles: ICTCandle[], strength = 2): ICTSwing[] {
  const swings: ICTSwing[] = [];
  for (let index = strength; index < candles.length - strength; index += 1) {
    const current = candles[index];
    const neighbors = [...candles.slice(index - strength, index), ...candles.slice(index + 1, index + strength + 1)];
    if (neighbors.every((bar) => current.high > bar.high)) swings.push({ index, time: current.time, price: current.high, kind: "high" });
    if (neighbors.every((bar) => current.low < bar.low)) swings.push({ index, time: current.time, price: current.low, kind: "low" });
  }
  return swings.sort((left, right) => left.index - right.index);
}

function findStructureEvents(candles: ICTCandle[], swings: ICTSwing[]): ICTStructureEvent[] {
  const events: ICTStructureEvent[] = [];
  const broken = new Set<string>();
  let previousDirection: "bullish" | "bearish" | null = null;
  let swingCursor = 0;
  let priorHigh: ICTSwing | undefined;
  let priorLow: ICTSwing | undefined;
  for (let index = 1; index < candles.length; index += 1) {
    // A two-bar swing is not actionable until two candles after its pivot have closed.
    while (swingCursor < swings.length && swings[swingCursor].index <= index - 3) {
      const confirmed = swings[swingCursor++];
      if (confirmed.kind === "high") priorHigh = confirmed;
      else priorLow = confirmed;
    }
    const previous = candles[index - 1];
    const current = candles[index];
    const crossedHigh = priorHigh && previous.close <= priorHigh.price && current.close > priorHigh.price;
    const crossedLow = priorLow && previous.close >= priorLow.price && current.close < priorLow.price;
    if (crossedHigh && priorHigh) {
      const key = `high-${priorHigh.index}`;
      if (!broken.has(key)) {
        broken.add(key);
        const direction = "bullish" as const;
        events.push({ index, time: current.time, price: priorHigh.price, direction, label: previousDirection && previousDirection !== direction ? "CHoCH" : "BOS" });
        previousDirection = direction;
      }
    }
    if (crossedLow && priorLow) {
      const key = `low-${priorLow.index}`;
      if (!broken.has(key)) {
        broken.add(key);
        const direction = "bearish" as const;
        events.push({ index, time: current.time, price: priorLow.price, direction, label: previousDirection && previousDirection !== direction ? "CHoCH" : "BOS" });
        previousDirection = direction;
      }
    }
  }
  return events;
}

function findLiquiditySweeps(candles: ICTCandle[], swings: ICTSwing[]): ICTLiquiditySweep[] {
  const sweeps: ICTLiquiditySweep[] = [];
  const sweptLevels = new Set<string>();
  let swingCursor = 0;
  let priorHigh: ICTSwing | undefined;
  let priorLow: ICTSwing | undefined;
  for (let index = 3; index < candles.length; index += 1) {
    // Only pivots confirmed before the current candle may define a sweep target.
    while (swingCursor < swings.length && swings[swingCursor].index <= index - 3) {
      const confirmed = swings[swingCursor++];
      if (confirmed.kind === "high") priorHigh = confirmed;
      else priorLow = confirmed;
    }
    const candle = candles[index];
    if (priorHigh && candle.high > priorHigh.price && candle.close < priorHigh.price) {
      const key = `buy-${priorHigh.index}`;
      if (!sweptLevels.has(key)) {
        sweptLevels.add(key);
        sweeps.push({ index, time: candle.time, price: priorHigh.price, direction: "bearish", side: "buy-side" });
      }
    }
    if (priorLow && candle.low < priorLow.price && candle.close > priorLow.price) {
      const key = `sell-${priorLow.index}`;
      if (!sweptLevels.has(key)) {
        sweptLevels.add(key);
        sweeps.push({ index, time: candle.time, price: priorLow.price, direction: "bullish", side: "sell-side" });
      }
    }
  }
  return sweeps.slice(-16);
}

function detectZones(candles: ICTCandle[], events: ICTStructureEvent[]): ICTZone[] {
  const zones: ICTZone[] = [];
  for (let index = 2; index < candles.length; index += 1) {
    const first = candles[index - 2];
    const current = candles[index];
    if (current.low > first.high) {
      zones.push({ id: `fvg-bull-${index}`, kind: "FVG", direction: "bullish", lower: first.high, upper: current.low, index, time: current.time, source: "three-candle-gap" });
    }
    if (current.high < first.low) {
      zones.push({ id: `fvg-bear-${index}`, kind: "FVG", direction: "bearish", lower: current.high, upper: first.low, index, time: current.time, source: "three-candle-gap" });
    }
  }
  for (const event of events) {
    const direction = event.direction;
    const opposing = candles.slice(Math.max(0, event.index - 7), event.index).reverse().find((candle) => direction === "bullish" ? candle.close < candle.open : candle.close > candle.open);
    if (!opposing) continue;
    zones.push({
      id: `ob-${event.index}-${direction}`,
      kind: "OB",
      direction,
      lower: opposing.low,
      upper: opposing.high,
      index: opposing.index,
      time: opposing.time,
      source: "opposing-candle-before-break",
    });
  }
  return zones.filter((zone) => zone.upper > zone.lower).sort((left, right) => left.index - right.index).slice(-16);
}

export function buildICTVolumeProfile(candles: ICTCandle[], count = 24): { bins: ICTProfileBin[]; valueArea: ICTValueArea | null } {
  if (!candles.length || !candles.some((candle) => candle.volume !== null)) return { bins: [], valueArea: null };
  const min = Math.min(...candles.map((candle) => candle.low));
  const max = Math.max(...candles.map((candle) => candle.high));
  const step = (max - min) / count;
  if (!(step > 0)) return { bins: [], valueArea: null };
  const bins = Array.from({ length: count }, (_, index) => ({ price: min + (index + 0.5) * step, volume: 0, index }));
  for (const candle of candles) {
    if (candle.volume === null) continue;
    const lowIndex = Math.max(0, Math.min(count - 1, Math.floor((candle.low - min) / step)));
    const highIndex = Math.max(0, Math.min(count - 1, Math.floor((candle.high - min) / step)));
    const touched = Math.max(1, highIndex - lowIndex + 1);
    const share = candle.volume / touched;
    for (let index = lowIndex; index <= highIndex; index += 1) bins[index].volume += share;
  }
  const total = bins.reduce((sum, bin) => sum + bin.volume, 0);
  if (total <= 0) return { bins: [], valueArea: null };
  const pocIndex = bins.reduce((best, bin, index) => bin.volume > bins[best].volume ? index : best, 0);
  let low = pocIndex;
  let high = pocIndex;
  let covered = bins[pocIndex].volume;
  while (covered < total * 0.7 && (low > 0 || high < bins.length - 1)) {
    const lowerVolume = low > 0 ? bins[low - 1].volume : -1;
    const upperVolume = high < bins.length - 1 ? bins[high + 1].volume : -1;
    if (upperVolume > lowerVolume) { high += 1; covered += bins[high].volume; }
    else { low -= 1; covered += bins[low].volume; }
  }
  return {
    bins,
    valueArea: { poc: bins[pocIndex].price, vah: bins[high].price, val: bins[low].price, total },
  };
}

function deriveTrend(swings: ICTSwing[]): ICTAnalysis["trend"] {
  const highs = swings.filter((item) => item.kind === "high").slice(-2);
  const lows = swings.filter((item) => item.kind === "low").slice(-2);
  if (highs.length < 2 || lows.length < 2) return "Unavailable";
  if (highs[1].price > highs[0].price && lows[1].price > lows[0].price) return "Uptrend";
  if (highs[1].price < highs[0].price && lows[1].price < lows[0].price) return "Downtrend";
  return "Consolidation";
}

function buildSetups(zones: ICTZone[], swings: ICTSwing[], candles: ICTCandle[], atr: number | null, timeframe: string): ICTSetup[] {
  const latest = candles.at(-1);
  if (!latest) return [];
  return zones.slice().sort((left, right) => right.index - left.index).slice(0, 8).map((zone) => {
    const bullish = zone.direction === "bullish";
    const stopBuffer = (atr ?? (zone.upper - zone.lower)) * 0.25;
    const targetSwing = swings.filter((swing) => swing.index > zone.index && (bullish ? swing.kind === "high" && swing.price > zone.upper : swing.kind === "low" && swing.price < zone.lower))
      .sort((left, right) => Math.abs(left.index - zone.index) - Math.abs(right.index - zone.index))[0];
    const stopLoss = bullish ? zone.lower - stopBuffer : zone.upper + stopBuffer;
    const takeProfit = targetSwing?.price ?? null;
    const entry = (zone.lower + zone.upper) / 2;
    const risk = Math.abs(entry - stopLoss);
    const reward = takeProfit === null ? null : Math.abs(takeProfit - entry);
    const riskReward = reward !== null && risk > 0 && (bullish ? takeProfit! > entry : takeProfit! < entry) ? reward / risk : null;
    const invalidated = bullish ? latest.close < zone.lower : latest.close > zone.upper;
    const inside = latest.close >= zone.lower && latest.close <= zone.upper;
    return {
      id: zone.id,
      kind: zone.kind === "OB" ? "Order Block" : "FVG",
      direction: bullish ? "Buy" : "Sell",
      lower: zone.lower,
      upper: zone.upper,
      stopLoss,
      takeProfit,
      riskReward,
      status: invalidated ? "Invalidated" : inside ? "Active" : "Watching",
      time: zone.time,
      timeframe,
    };
  });
}

export function analyzeICTBars(bars: MarketBar[], timeframe: string): ICTAnalysis {
  const candles = normalizeICTBars(bars);
  const swings = findSwings(candles);
  const structureEvents = findStructureEvents(candles, swings);
  const liquiditySweeps = findLiquiditySweeps(candles, swings);
  const zones = detectZones(candles, structureEvents);
  const atr = calculateAtr(candles);
  // Keep the value-area scale aligned with the 96-candle window rendered by the chart.
  const profile = buildICTVolumeProfile(candles.slice(-96));
  const highs = swings.filter((swing) => swing.kind === "high");
  const lows = swings.filter((swing) => swing.kind === "low");
  const swingHigh = highs.at(-1)?.price ?? null;
  const swingLow = lows.at(-1)?.price ?? null;
  const rangeHigh = candles.length ? Math.max(...candles.slice(-200).map((bar) => bar.high)) : null;
  const rangeLow = candles.length ? Math.min(...candles.slice(-200).map((bar) => bar.low)) : null;
  const midpoint = rangeHigh !== null && rangeLow !== null ? (rangeHigh + rangeLow) / 2 : null;
  const valueArea = profile.valueArea;
  const volumeSource = bars.some((bar) => finiteNumber(bar.real_volume) !== null && Number(bar.real_volume) > 0) ? "real_volume" : bars.some((bar) => finiteNumber(bar.tick_volume) !== null && Number(bar.tick_volume) > 0) ? "tick_volume" : null;
  return {
    candles,
    swings,
    structureEvents,
    liquiditySweeps,
    zones,
    profile: profile.bins,
    valueArea,
    atr,
    trend: deriveTrend(swings),
    latest: candles.at(-1) ?? null,
    swingHigh,
    swingLow,
    buySideLiquidity: swingHigh,
    sellSideLiquidity: swingLow,
    volumeAvailable: volumeSource !== null,
    volumeSource,
    setups: buildSetups(zones, swings, candles, atr, timeframe),
    premium: midpoint !== null && rangeHigh !== null ? { lower: midpoint, upper: rangeHigh } : null,
    discount: midpoint !== null && rangeLow !== null ? { lower: rangeLow, upper: midpoint } : null,
  };
}

export function formatICTPrice(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatICTTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}
