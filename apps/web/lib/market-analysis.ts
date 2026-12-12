import type { MarketBar } from "@/lib/types";

export type VolumeSource = "real_volume" | "tick_volume";

export type CandlePoint = {
  time: string;
  epoch: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
  volumeSource: VolumeSource | null;
  isClosed: boolean | null;
};

export type ProfileBin = { price: number; volume: number; index: number };
export type FvgZone = {
  direction: "bullish" | "bearish";
  lower: number;
  upper: number;
  time: string;
  mitigation: "fresh" | "partial";
};

export type MarketAnalytics = {
  candles: CandlePoint[];
  latest: CandlePoint;
  fast: number | null;
  slow: number | null;
  currentAtr: number | null;
  atrRatio: number | null;
  directionalGap: number | null;
  bias: "Bullish" | "Bearish" | "Consolidation" | "Unavailable";
  strength: number | null;
  momentumShare: number | null;
  trendSpark: number[];
  profileBins: ProfileBin[];
  tpoBins: ProfileBin[];
  volumesAvailable: boolean;
  volumeSource: VolumeSource | null;
  volumeCoveragePct: number;
  relativeVolume: number | null;
  volumeSpark: number[];
  upVolume: number;
  downVolume: number;
  neutralVolume: number;
  bullishShare: number | null;
  bearishShare: number | null;
  neutralShare: number | null;
  buySellShare: number | null;
  deltaWindow: number | null;
  deltaWindowShare: number | null;
  cumulativeDelta: number | null;
  cumulativeDeltaSeries: number[];
  directionalFlow: number[];
  directionalSampleCount: number;
  fvg: FvgZone | null;
  volumeValues: number[];
  positiveBars: number;
};

export type ValueArea = { poc: number; vah: number; val: number; total: number };

type ParsedBar = Omit<CandlePoint, "volume" | "volumeSource"> & {
  realVolume: number | null;
  tickVolume: number | null;
};

export function toFiniteNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function nonNegativeNumber(value: string | number | null | undefined): number | null {
  const parsed = toFiniteNumber(value);
  return parsed !== null && parsed >= 0 ? parsed : null;
}

/**
 * Normalize API bars and select one comparable volume basis for the entire dataset.
 * Real and tick volume are never blended in the same profile or directional proxy.
 */
export function normalizeMarketBars(bars: MarketBar[]): CandlePoint[] {
  const parsed: ParsedBar[] = [];

  for (const bar of bars) {
    const epoch = Date.parse(bar.timestamp_utc);
    const open = toFiniteNumber(bar.open);
    const high = toFiniteNumber(bar.high);
    const low = toFiniteNumber(bar.low);
    const close = toFiniteNumber(bar.close);

    if (!Number.isFinite(epoch) || open === null || high === null || low === null || close === null) continue;
    if (high < Math.max(open, low, close) || low > Math.min(open, high, close)) continue;

    parsed.push({
      time: bar.timestamp_utc,
      epoch,
      open,
      high,
      low,
      close,
      realVolume: nonNegativeNumber(bar.real_volume),
      tickVolume: nonNegativeNumber(bar.tick_volume),
      isClosed: typeof bar.is_closed === "boolean" ? bar.is_closed : null,
    });
  }

  // Canonicalize timestamps before measuring source coverage; duplicate rows must
  // not overweight one feed and change the selected volume basis.
  const uniqueBars = new Map<number, ParsedBar>();
  for (const bar of parsed) uniqueBars.set(bar.epoch, bar);
  const canonicalBars = [...uniqueBars.values()];

  const realCoverage = canonicalBars.filter((bar) => bar.realVolume !== null).length;
  const tickCoverage = canonicalBars.filter((bar) => bar.tickVolume !== null).length;
  const volumeSource: VolumeSource | null = realCoverage === 0 && tickCoverage === 0
    ? null
    : realCoverage >= tickCoverage ? "real_volume" : "tick_volume";

  // Epoch is canonical: equivalent ISO timestamps produce exactly one candle.
  const byEpoch = new Map<number, CandlePoint>();
  for (const bar of canonicalBars) {
    const volume = volumeSource === "real_volume"
      ? bar.realVolume
      : volumeSource === "tick_volume"
        ? bar.tickVolume
        : null;

    byEpoch.set(bar.epoch, {
      time: bar.time,
      epoch: bar.epoch,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume,
      volumeSource: volume === null ? null : volumeSource,
      isClosed: bar.isClosed,
    });
  }

  return [...byEpoch.values()].sort((left, right) => left.epoch - right.epoch);
}

/** Unknown close state is not assumed to be closed for decision-oriented analysis. */
export function closedAnalysisBars(candles: CandlePoint[]): CandlePoint[] {
  return candles.filter((candle) => candle.isClosed === true);
}

export function observedPricePrecision(bars: MarketBar[]): number {
  const precisions = bars.slice(-120).flatMap((bar) => [bar.open, bar.high, bar.low, bar.close]).map((value) => {
    const fraction = String(value ?? "").split(".")[1] ?? "";
    return fraction.length;
  });
  return Math.min(8, Math.max(2, ...precisions));
}

/**
 * EMA series seeded with a full-period SMA. Leading values remain null until
 * enough observations exist, so chart overlays and summary metrics share one
 * reproducible calculation.
 */
export function emaSeries(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = Array.from({ length: values.length }, () => null);
  if (!Number.isInteger(period) || period < 1 || values.length < period || !values.every(Number.isFinite)) return result;

  let current = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = current;
  const alpha = 2 / (period + 1);
  for (let index = period; index < values.length; index += 1) {
    current = values[index] * alpha + current * (1 - alpha);
    result[index] = current;
  }
  return result;
}

/** Latest EMA value; withheld until a full initial period exists. */
export function ema(values: number[], period: number): number | null {
  return emaSeries(values, period).at(-1) ?? null;
}

/** Wilder ATR: first value is the simple average of a complete period. */
export function atrSeries(candles: CandlePoint[], period = 14): number[] {
  if (period < 1 || candles.length < period) return [];
  const ranges = candles.map((candle, index) => {
    const previousClose = candles[index - 1]?.close ?? candle.close;
    return Math.max(
      candle.high - candle.low,
      Math.abs(candle.high - previousClose),
      Math.abs(candle.low - previousClose),
    );
  });

  let average = ranges.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  const result = [average];
  for (let index = period; index < ranges.length; index += 1) {
    average = ((average * (period - 1)) + ranges[index]) / period;
    result.push(average);
  }
  return result;
}

export function median(values: number[]): number | null {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return null;
  const sorted = [...finite].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function pearsonCorrelation(left: number[], right: number[]): number | null {
  if (left.length !== right.length || left.length < 8) return null;
  if (![...left, ...right].every(Number.isFinite)) return null;

  const count = left.length;
  const meanLeft = left.reduce((sum, value) => sum + value, 0) / count;
  const meanRight = right.reduce((sum, value) => sum + value, 0) / count;
  let covariance = 0;
  let varianceLeft = 0;
  let varianceRight = 0;

  for (let index = 0; index < count; index += 1) {
    const leftDelta = left[index] - meanLeft;
    const rightDelta = right[index] - meanRight;
    covariance += leftDelta * rightDelta;
    varianceLeft += leftDelta * leftDelta;
    varianceRight += rightDelta * rightDelta;
  }

  const denominator = Math.sqrt(varianceLeft * varianceRight);
  return denominator > 0 ? Math.max(-1, Math.min(1, covariance / denominator)) : null;
}

export function correlationStrengthLabel(value: number): string {
  const magnitude = Math.abs(value);
  if (magnitude < 0.2) return "Near-zero correlation";
  const strength = magnitude >= 0.6 ? "Strong" : magnitude >= 0.35 ? "Moderate" : "Weak";
  return `${strength} ${value < 0 ? "Negative" : "Positive"}`;
}

export function alignedReturns(left: CandlePoint[], right: CandlePoint[]) {
  type IntervalReturn = { previousEpoch: number; value: number };
  const makeReturns = (candles: CandlePoint[]) => {
    const result = new Map<number, IntervalReturn>();
    for (let index = 1; index < candles.length; index += 1) {
      const previous = candles[index - 1];
      const current = candles[index];
      if (previous.close === 0) continue;
      result.set(current.epoch, {
        previousEpoch: previous.epoch,
        value: (current.close - previous.close) / previous.close,
      });
    }
    return result;
  };

  const leftReturns = makeReturns(left);
  const rightReturns = makeReturns(right);
  const keys = [...leftReturns.keys()]
    .filter((key) => {
      const leftInterval = leftReturns.get(key);
      const rightInterval = rightReturns.get(key);
      return leftInterval !== undefined
        && rightInterval !== undefined
        && leftInterval.previousEpoch === rightInterval.previousEpoch;
    })
    .sort((a, b) => a - b);

  return {
    left: keys.map((key) => leftReturns.get(key)!.value),
    right: keys.map((key) => rightReturns.get(key)!.value),
  };
}

/** OHLC allocation approximation, not exchange-level price-at-volume. */
export function buildProfile(candles: CandlePoint[], binCount = 24, mode: "volume" | "tpo" = "volume"): ProfileBin[] {
  if (!candles.length || !Number.isInteger(binCount) || binCount < 1) return [];
  const minPrice = Math.min(...candles.map((bar) => bar.low));
  const maxPrice = Math.max(...candles.map((bar) => bar.high));
  const span = maxPrice - minPrice;
  if (!Number.isFinite(span)) return [];
  if (span <= 0) {
    const contribution = mode === "tpo" ? candles.length : candles.reduce((sum, candle) => sum + (candle.volume ?? 0), 0);
    return [{ price: minPrice, volume: contribution, index: 0 }];
  }

  const step = span / binCount;
  const bins = Array.from({ length: binCount }, (_, index) => ({
    price: minPrice + (index + 0.5) * step,
    volume: 0,
    index,
  }));

  for (const candle of candles) {
    const firstBin = Math.min(binCount - 1, Math.max(0, Math.floor((candle.low - minPrice) / step)));
    const lastBin = Math.min(binCount - 1, Math.max(0, Math.floor((candle.high - minPrice) / step)));
    const touchedBins = Math.max(1, lastBin - firstBin + 1);
    const contribution = mode === "tpo" ? 1 : (candle.volume ?? 0) / touchedBins;
    for (let index = firstBin; index <= lastBin; index += 1) bins[index].volume += contribution;
  }

  return bins;
}

export function calculateValueArea(bins: ProfileBin[], target = 0.7): ValueArea | null {
  if (!bins.length || target <= 0 || target > 1 || !Number.isFinite(target)) return null;
  const ordered = [...bins].sort((left, right) => left.price - right.price);
  const total = ordered.reduce((sum, bin) => sum + Math.max(0, bin.volume), 0);
  if (total <= 0) return null;

  const pocIndex = ordered.reduce((best, bin, index) => bin.volume > ordered[best].volume ? index : best, 0);
  let low = pocIndex;
  let high = pocIndex;
  let accumulated = Math.max(0, ordered[pocIndex].volume);

  while (accumulated < total * target && (low > 0 || high < ordered.length - 1)) {
    const lowerVolume = low > 0 ? ordered[low - 1].volume : -1;
    const upperVolume = high < ordered.length - 1 ? ordered[high + 1].volume : -1;
    if (upperVolume > lowerVolume) {
      high += 1;
      accumulated += Math.max(0, ordered[high].volume);
    } else {
      low -= 1;
      accumulated += Math.max(0, ordered[low].volume);
    }
  }

  return { poc: ordered[pocIndex].price, vah: ordered[high].price, val: ordered[low].price, total };
}

function findLatestActiveFvg(candles: CandlePoint[], windowSize = 40): FvgZone | null {
  const start = Math.max(2, candles.length - windowSize);
  for (let index = candles.length - 1; index >= start; index -= 1) {
    const current = candles[index];
    const twoBarsBack = candles[index - 2];
    let direction: FvgZone["direction"] | null = null;
    let lower = 0;
    let upper = 0;

    if (current.low > twoBarsBack.high) {
      direction = "bullish";
      lower = twoBarsBack.high;
      upper = current.low;
    } else if (current.high < twoBarsBack.low) {
      direction = "bearish";
      lower = current.high;
      upper = twoBarsBack.low;
    }
    if (!direction || upper <= lower) continue;

    const laterBars = candles.slice(index + 1);
    const fullyMitigated = direction === "bullish"
      ? laterBars.some((bar) => bar.low <= lower)
      : laterBars.some((bar) => bar.high >= upper);
    if (fullyMitigated) continue;

    const partiallyMitigated = direction === "bullish"
      ? laterBars.some((bar) => bar.low < upper)
      : laterBars.some((bar) => bar.high > lower);

    return {
      direction,
      lower,
      upper,
      time: current.time,
      mitigation: partiallyMitigated ? "partial" : "fresh",
    };
  }
  return null;
}

export function calculateMarketAnalytics(candles: CandlePoint[]): MarketAnalytics | null {
  if (!candles.length) return null;

  const closes = candles.map((bar) => bar.close);
  const fast = ema(closes, 9);
  const slow = ema(closes, 21);
  const atrValues = atrSeries(candles, 14);
  const currentAtr = atrValues.at(-1) ?? null;
  const atrMedian = median(atrValues.slice(-80));
  const atrRatio = currentAtr !== null && atrMedian !== null && atrMedian > 0 ? currentAtr / atrMedian : null;
  const directionalGap = fast !== null && slow !== null && currentAtr !== null && currentAtr > 0
    ? Math.abs(fast - slow) / currentAtr
    : null;
  const bias = fast === null || slow === null || currentAtr === null
    ? "Unavailable"
    : Math.abs(fast - slow) <= currentAtr * 0.08
      ? "Consolidation"
      : fast > slow ? "Bullish" : "Bearish";
  const strength = directionalGap === null ? null : Math.min(100, directionalGap * 100);

  const volumeObservations = candles.filter((bar) => bar.volume !== null);
  const volumeSource = volumeObservations[0]?.volumeSource ?? null;
  const positiveVolumeObservations = volumeObservations.filter((bar) => (bar.volume ?? 0) > 0);
  const volumesAvailable = positiveVolumeObservations.length > 0;
  const volumeCoveragePct = candles.length ? (volumeObservations.length / candles.length) * 100 : 0;

  const recent = candles.slice(-80);
  const profileBins = buildProfile(candles, 26, "volume");
  const tpoBins = buildProfile(candles, 26, "tpo");

  // If a volume basis exists, bars without that basis are excluded; count weighting is
  // used only when the dataset has no usable volume series at all.
  const directionalSample = volumesAvailable
    ? recent.filter((bar) => bar.volume !== null && bar.volume > 0)
    : volumeSource === null ? recent : [];
  const weightFor = (bar: CandlePoint) => volumesAvailable ? (bar.volume ?? 0) : 1;

  let upVolume = 0;
  let downVolume = 0;
  let neutralVolume = 0;
  for (const bar of directionalSample) {
    const weight = weightFor(bar);
    if (bar.close > bar.open) upVolume += weight;
    else if (bar.close < bar.open) downVolume += weight;
    else neutralVolume += weight;
  }

  const totalDirectional = upVolume + downVolume + neutralVolume;
  const buySellTotal = upVolume + downVolume;
  const bullishShare = totalDirectional > 0 ? (upVolume / totalDirectional) * 100 : null;
  const bearishShare = totalDirectional > 0 ? (downVolume / totalDirectional) * 100 : null;
  const neutralShare = totalDirectional > 0 ? (neutralVolume / totalDirectional) * 100 : null;
  const buySellShare = buySellTotal > 0 ? (upVolume / buySellTotal) * 100 : null;

  const directionalFlow = directionalSample.map((bar) => {
    const weight = weightFor(bar);
    return bar.close > bar.open ? weight : bar.close < bar.open ? -weight : 0;
  });
  const deltaWindowFlow = directionalFlow.slice(-14);
  const deltaWindow = deltaWindowFlow.length
    ? deltaWindowFlow.reduce((sum, value) => sum + value, 0)
    : null;
  const deltaWindowVolume = deltaWindowFlow.reduce((sum, value) => sum + Math.abs(value), 0);
  const deltaWindowShare = deltaWindowVolume > 0 && deltaWindow !== null
    ? (deltaWindow / deltaWindowVolume) * 100
    : null;
  const cumulativeDeltaSeries = directionalFlow.reduce<number[]>((values, value) => {
    values.push((values.at(-1) ?? 0) + value);
    return values;
  }, []);
  const cumulativeDelta = cumulativeDeltaSeries.length ? cumulativeDeltaSeries.at(-1)! : null;

  const latest = candles[candles.length - 1];
  const fvg = findLatestActiveFvg(candles);
  const volumeValues = recent.map((bar) => bar.volume ?? 0);
  const recentVolumeSamples = recent.filter((bar) => bar.volume !== null && bar.volume > 0).map((bar) => bar.volume!);
  const medianVolume = median(recentVolumeSamples);
  const relativeVolume = latest.volume !== null && medianVolume !== null && medianVolume > 0
    ? (latest.volume / medianVolume) * 100
    : null;
  const positiveBars = recent.filter((bar, index) => index > 0 && bar.close > recent[index - 1].close).length;
  const momentumShare = recent.length > 1 ? (positiveBars / (recent.length - 1)) * 100 : null;
  const trendSpark = recent.slice(-36).map((bar) => bar.close);
  const volumeSpark = recent.slice(-36).map((bar) => bar.volume ?? 0);

  return {
    candles,
    latest,
    fast,
    slow,
    currentAtr,
    atrRatio,
    directionalGap,
    bias,
    strength,
    momentumShare,
    trendSpark,
    profileBins,
    tpoBins,
    volumesAvailable,
    volumeSource,
    volumeCoveragePct,
    relativeVolume,
    volumeSpark,
    upVolume,
    downVolume,
    neutralVolume,
    bullishShare,
    bearishShare,
    neutralShare,
    buySellShare,
    deltaWindow,
    deltaWindowShare,
    cumulativeDelta,
    cumulativeDeltaSeries,
    directionalFlow,
    directionalSampleCount: directionalSample.length,
    fvg,
    volumeValues,
    positiveBars,
  };
}
