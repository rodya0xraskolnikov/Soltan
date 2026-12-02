import type { MarketBar } from "@/lib/types";

export type PriceActionDirection = "bullish" | "bearish" | "neutral";
export type PriceActionCandle = {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed: boolean | null;
};
export type PriceActionSwing = {
  index: number;
  confirmedIndex: number;
  price: number;
  type: "high" | "low";
  label: "HH" | "HL" | "LH" | "LL" | "H" | "L";
};
export type PriceActionTemplate = {
  id: string;
  timeframe: string;
  sourceDatasetId?: string;
  sourceStartTime?: string;
  sourceEndTime?: string;
  template: number[] | null;
  minSimilarity: number;
  name: string;
};
export type PriceActionMatch<T extends PriceActionTemplate = PriceActionTemplate> = {
  pattern: T;
  score: number;
  start: number;
  end: number;
  matchedAt: string;
};

const toFiniteNumber = (value: string | number | null | undefined): number => {
  if (value === null || value === undefined || value === "") return NaN;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : NaN;
};

export function toPriceActionCandles(bars: MarketBar[]): PriceActionCandle[] {
  return bars
    .filter((bar) => bar.is_closed !== false)
    .map((bar) => ({
      time: bar.timestamp_utc,
      open: toFiniteNumber(bar.open),
      high: toFiniteNumber(bar.high),
      low: toFiniteNumber(bar.low),
      close: toFiniteNumber(bar.close),
      volume: toFiniteNumber(bar.real_volume) || toFiniteNumber(bar.tick_volume) || 0,
      isClosed: bar.is_closed,
    }))
    .filter((bar) => [bar.open, bar.high, bar.low, bar.close].every(Number.isFinite) && bar.high >= bar.low && bar.high >= Math.max(bar.open, bar.close) && bar.low <= Math.min(bar.open, bar.close));
}

export function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : NaN;
}

export function calculateATR(candles: PriceActionCandle[], period = 14): number {
  const tail = candles.slice(-(period + 1));
  if (tail.length < period + 1) return NaN;
  const ranges = tail.slice(1).map((bar, index) => Math.max(
    bar.high - bar.low,
    Math.abs(bar.high - tail[index].close),
    Math.abs(bar.low - tail[index].close),
  ));
  return average(ranges);
}

/**
 * A pivot is only emitted after `radius` candles have closed on its right side.
 * This deliberately delays swing labels to avoid repainting / look-ahead.
 */
export function detectConfirmedSwings(candles: PriceActionCandle[], radius = 3): PriceActionSwing[] {
  const pivots: Array<{ index: number; price: number; type: "high" | "low" }> = [];
  if (radius < 1 || candles.length < radius * 2 + 1) return [];
  for (let index = radius; index < candles.length - radius; index += 1) {
    const current = candles[index];
    const left = candles.slice(index - radius, index);
    const right = candles.slice(index + 1, index + radius + 1);
    if (current.high > Math.max(...left.map((item) => item.high)) && current.high >= Math.max(...right.map((item) => item.high))) {
      pivots.push({ index, price: current.high, type: "high" });
    }
    if (current.low < Math.min(...left.map((item) => item.low)) && current.low <= Math.min(...right.map((item) => item.low))) {
      pivots.push({ index, price: current.low, type: "low" });
    }
  }
  let lastHigh: number | null = null;
  let lastLow: number | null = null;
  return pivots.map((pivot) => {
    const label = pivot.type === "high"
      ? lastHigh === null ? "H" : pivot.price > lastHigh ? "HH" : "LH"
      : lastLow === null ? "L" : pivot.price > lastLow ? "HL" : "LL";
    if (pivot.type === "high") lastHigh = pivot.price;
    else lastLow = pivot.price;
    return { ...pivot, confirmedIndex: pivot.index + radius, label };
  });
}

/** Preserve direction while normalizing the price path to a comparable scale. */
export function normalizePriceShape(values: number[]): number[] | null {
  if (values.length < 8) return null;
  const first = values[0];
  if (!Number.isFinite(first) || first === 0) return null;
  const returns = values.map((value) => (value / first) - 1);
  const scale = Math.max(...returns.map(Math.abs));
  if (!Number.isFinite(scale) || scale < 1e-10) return null;
  return returns.map((value) => value / scale);
}

function interpolate(values: number[], count: number): number[] {
  if (!values.length) return [];
  if (values.length === 1) return Array.from({ length: count }, () => values[0]);
  return Array.from({ length: count }, (_, index) => {
    const position = (index / (count - 1)) * (values.length - 1);
    const lowerIndex = Math.floor(position);
    const upperIndex = Math.min(values.length - 1, lowerIndex + 1);
    const weight = position - lowerIndex;
    return values[lowerIndex] * (1 - weight) + values[upperIndex] * weight;
  });
}

export function comparePriceShapes(left: number[], right: number[]): number {
  const a = interpolate(left, 24);
  const b = interpolate(right, 24);
  if (a.length !== b.length || !a.length) return 0;
  const meanA = average(a);
  const meanB = average(b);
  const numerator = a.reduce((sum, value, index) => sum + (value - meanA) * (b[index] - meanB), 0);
  const denominatorA = Math.sqrt(a.reduce((sum, value) => sum + (value - meanA) ** 2, 0));
  const denominatorB = Math.sqrt(b.reduce((sum, value) => sum + (value - meanB) ** 2, 0));
  if (!denominatorA || !denominatorB) return 0;
  return Math.max(0, Math.min(100, ((numerator / (denominatorA * denominatorB)) + 1) * 50));
}

function rangesOverlap(startA: string | undefined, endA: string | undefined, startB: string, endB: string): boolean {
  if (!startA || !endA) return false;
  return new Date(startA).getTime() <= new Date(endB).getTime() && new Date(endA).getTime() >= new Date(startB).getTime();
}

/**
 * Scans loaded historical OHLC windows using shape correlation. The output is a
 * structural-similarity measure only; it is not a win probability or trade signal.
 * The originating sample is excluded so it cannot trivially match itself at 100%.
 */
export function scanHistoricalPriceShapes<T extends PriceActionTemplate>(
  candles: PriceActionCandle[],
  patterns: T[],
  datasetId: string | undefined,
  timeframe: string | undefined,
): Array<PriceActionMatch<T>> {
  const results: Array<PriceActionMatch<T>> = [];
  for (const pattern of patterns) {
    if (!pattern.template || pattern.template.length < 8 || candles.length < pattern.template.length) continue;
    if (timeframe && pattern.timeframe.toUpperCase() !== timeframe.toUpperCase()) continue;
    const windowSize = pattern.template.length;
    let best: PriceActionMatch<T> | null = null;
    const stride = Math.max(1, Math.floor(windowSize / 8));
    const candidateEnds = new Set<number>();
    for (let end = windowSize; end <= candles.length; end += stride) candidateEnds.add(end);
    candidateEnds.add(candles.length);
    for (const end of [...candidateEnds].sort((left, right) => left - right)) {
      const start = end - windowSize;
      const startTime = candles[start].time;
      const endTime = candles[end - 1].time;
      if (pattern.sourceDatasetId === datasetId && rangesOverlap(pattern.sourceStartTime, pattern.sourceEndTime, startTime, endTime)) continue;
      const shape = normalizePriceShape(candles.slice(start, end).map((bar) => bar.close));
      if (!shape) continue;
      const score = comparePriceShapes(pattern.template, shape);
      if (!best || score > best.score) best = { pattern, score, start, end, matchedAt: endTime };
    }
    if (best && best.score >= pattern.minSimilarity) results.push(best);
  }
  return results.sort((left, right) => right.score - left.score).slice(0, 8);
}

export function classifyLastCandle(candles: PriceActionCandle[]): string {
  const current = candles[candles.length - 1];
  const previous = candles[candles.length - 2];
  if (!current || !previous) return "داده کافی نیست";
  const body = Math.abs(current.close - current.open);
  const range = Math.max(1e-9, current.high - current.low);
  const upperWick = current.high - Math.max(current.open, current.close);
  const lowerWick = Math.min(current.open, current.close) - current.low;
  if (body / range < 0.08) return "دوجی";
  if (lowerWick > body * 2.4 && upperWick < body * 0.8) return "چکش / پین‌بار صعودی";
  if (upperWick > body * 2.4 && lowerWick < body * 0.8) return "ستاره ثاقب / پین‌بار نزولی";
  if (current.close > current.open && previous.close < previous.open && current.close >= previous.open && current.open <= previous.close) return "پوشای صعودی";
  if (current.close < current.open && previous.close > previous.open && current.open >= previous.close && current.close <= previous.open) return "پوشای نزولی";
  return current.close >= current.open ? "کندل صعودی" : "کندل نزولی";
}
