import type { IndicatorSeries, MarketBar } from "@/lib/types";

const REFERENCE_ANCHORS = [
  2700.0, 2701.0, 2702.5, 2704.0, 2706.0, 2708.0, 2710.0, 2712.0, 2713.0,
  2714.0, 2712.5, 2710.0, 2707.0, 2703.0, 2700.0, 2698.0, 2696.5, 2698.0,
  2700.5, 2703.0, 2705.0, 2707.0, 2709.0, 2711.0, 2713.0, 2715.0, 2714.0,
  2712.0, 2710.5, 2709.0, 2707.5, 2706.0, 2707.5, 2709.0, 2708.0, 2709.5,
  2711.0,
];

function interpolateAnchors(values: number[], t: number): number {
  const position = Math.max(0, Math.min(1, t)) * (values.length - 1);
  const index = Math.min(values.length - 2, Math.floor(position));
  const local = position - index;
  return values[index] * (1 - local) + values[index + 1] * local;
}

const TIMEFRAME_SECONDS: Record<string, number> = {
  M1: 60,
  M5: 5 * 60,
  M15: 15 * 60,
  M30: 30 * 60,
  H1: 60 * 60,
  H4: 4 * 60 * 60,
  D1: 24 * 60 * 60,
  W1: 7 * 24 * 60 * 60,
  MN1: 30 * 24 * 60 * 60,
};

/**
 * Generates deterministic illustrative OHLCV candles for Reference Preview mode.
 * For H1, the final 70 bars match the exact reference curve and terminate at
 * O: 2709.48, H: 2711.20, L: 2706.95, C: 2710.81 so header, chart & key levels agree.
 */
export function buildPreviewBars(timeframe = "H1"): MarketBar[] {
  const tfKey = timeframe.toUpperCase();
  const stepSeconds = TIMEFRAME_SECONDS[tfKey] ?? 3600;
  const scaleFactor =
    tfKey === "M1" ? 0.24 :
    tfKey === "M5" ? 0.36 :
    tfKey === "M15" ? 0.55 :
    tfKey === "M30" ? 0.74 :
    tfKey === "H1" ? 1.0 :
    tfKey === "H4" ? 1.45 :
    tfKey === "D1" ? 2.1 :
    tfKey === "W1" ? 3.2 : 4.1;

  // Include 50 warm-up bars before the 70-bar primary window so EMA50/BBands/RSI initialize cleanly.
  const warmupCount = 50;
  const mainCount = 70;
  const totalCount = warmupCount + mainCount;
  const endUtcMs = Date.UTC(2026, 11, 9, 14, 0, 0);

  const bars: MarketBar[] = [];
  for (let i = 0; i < totalCount; i += 1) {
    const mainIdx = i - warmupCount;
    const isFinalBar = i === totalCount - 1;
    let open: number;
    let close: number;
    let high: number;
    let low: number;

    if (mainIdx < 0) {
      const preT = (warmupCount + mainIdx) / warmupCount;
      const base = 2692.5 + preT * 7.5 + Math.sin(i * 0.55) * 2.4 * scaleFactor;
      const prevBase = 2692.5 + Math.max(0, (warmupCount + mainIdx - 1) / warmupCount) * 7.5 + Math.sin((i - 1) * 0.55) * 2.4 * scaleFactor;
      open = Number(prevBase.toFixed(2));
      close = Number(base.toFixed(2));
      high = Number((Math.max(open, close) + 0.65 * scaleFactor).toFixed(2));
      low = Number((Math.min(open, close) - 0.58 * scaleFactor).toFixed(2));
    } else {
      const t = mainIdx / (mainCount - 1);
      const sampled = interpolateAnchors(REFERENCE_ANCHORS, t);
      const deltaFromAnchor = sampled - 2710.81;
      const rescaledAnchor = tfKey === "H1" ? sampled : 2710.81 + deltaFromAnchor * Math.min(2.2, Math.max(0.32, scaleFactor));
      const center = rescaledAnchor + (Math.sin(mainIdx * 1.73) * 0.62 + Math.cos(mainIdx * 0.61) * 0.34) * (tfKey === "H1" ? 1 : Math.sqrt(scaleFactor));
      const prevAnchor = interpolateAnchors(REFERENCE_ANCHORS, Math.max(0, (mainIdx - 1) / (mainCount - 1)));
      const prevRescaled = tfKey === "H1" ? prevAnchor : 2710.81 + (prevAnchor - 2710.81) * Math.min(2.2, Math.max(0.32, scaleFactor));
      const previous = mainIdx === 0
        ? center - 0.72 * scaleFactor
        : prevRescaled + (Math.sin((mainIdx - 1) * 1.73) * 0.62 + Math.cos((mainIdx - 1) * 0.61) * 0.34) * (tfKey === "H1" ? 1 : Math.sqrt(scaleFactor));

      const generatedOpen = previous + Math.sin(mainIdx * 2.1) * 0.76 * (tfKey === "H1" ? 1 : Math.sqrt(scaleFactor));
      const generatedClose = center;
      const generatedHigh = Math.max(generatedOpen, generatedClose) + (0.58 + (mainIdx % 4) * 0.16) * (tfKey === "H1" ? 1 : Math.sqrt(scaleFactor));
      const generatedLow = Math.min(generatedOpen, generatedClose) - (0.55 + (mainIdx % 3) * 0.18) * (tfKey === "H1" ? 1 : Math.sqrt(scaleFactor));

      if (isFinalBar && tfKey === "H1") {
        open = 2709.48;
        close = 2710.81;
        high = 2711.20;
        low = 2706.95;
      } else if (isFinalBar) {
        open = Number((2709.48 + (2709.48 - 2710.81) * (Math.sqrt(scaleFactor) - 1)).toFixed(2));
        close = 2710.81;
        high = Number(Math.max(open, close, generatedHigh).toFixed(2));
        low = Number(Math.min(open, close, generatedLow).toFixed(2));
      } else {
        open = Number(generatedOpen.toFixed(2));
        close = Number(generatedClose.toFixed(2));
        high = Number(generatedHigh.toFixed(2));
        low = Number(generatedLow.toFixed(2));
      }
    }

    const volume = Math.round((140 + ((i * 37) % 340) + Math.abs(Math.sin(i * 0.78)) * 185) * Math.max(0.4, scaleFactor));
    const ts = new Date(endUtcMs - (totalCount - 1 - i) * stepSeconds * 1000).toISOString();
    bars.push({
      timestamp_utc: ts,
      open: open.toFixed(2),
      high: high.toFixed(2),
      low: low.toFixed(2),
      close: close.toFixed(2),
      tick_volume: String(volume),
      real_volume: String(volume),
      spread: "35",
      is_closed: true,
    });
  }
  return bars;
}

export function transformToHeikinAshi(bars: MarketBar[]): MarketBar[] {
  if (!bars.length) return [];
  const result: MarketBar[] = [];
  let prevHaOpen = (Number(bars[0].open) + Number(bars[0].close)) / 2;
  let prevHaClose = (Number(bars[0].open) + Number(bars[0].high) + Number(bars[0].low) + Number(bars[0].close)) / 4;

  for (let i = 0; i < bars.length; i += 1) {
    const bar = bars[i];
    const o = Number(bar.open);
    const h = Number(bar.high);
    const l = Number(bar.low);
    const c = Number(bar.close);
    const haClose = (o + h + l + c) / 4;
    const haOpen = i === 0 ? (o + c) / 2 : (prevHaOpen + prevHaClose) / 2;
    const haHigh = Math.max(h, haOpen, haClose);
    const haLow = Math.min(l, haOpen, haClose);
    prevHaOpen = haOpen;
    prevHaClose = haClose;
    result.push({
      ...bar,
      open: haOpen.toFixed(4),
      high: haHigh.toFixed(4),
      low: haLow.toFixed(4),
      close: haClose.toFixed(4),
    });
  }
  return result;
}

function emaValues(closes: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array.from({ length: closes.length }, () => null);
  if (closes.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i += 1) sum += closes[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < closes.length; i += 1) {
    ema = closes[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function smaValues(closes: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array.from({ length: closes.length }, () => null);
  let sum = 0;
  for (let i = 0; i < closes.length; i += 1) {
    sum += closes[i];
    if (i >= period) sum -= closes[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function vwapValues(bars: MarketBar[]): Array<number | null> {
  const out: Array<number | null> = [];
  let cumPV = 0;
  let cumV = 0;
  let prevDay = "";
  for (const bar of bars) {
    const day = bar.timestamp_utc.slice(0, 10);
    if (day !== prevDay) {
      cumPV = 0;
      cumV = 0;
      prevDay = day;
    }
    const tp = (Number(bar.high) + Number(bar.low) + Number(bar.close)) / 3;
    const vol = Math.max(1, Number(bar.real_volume ?? bar.tick_volume ?? 1));
    cumPV += tp * vol;
    cumV += vol;
    out.push(cumV > 0 ? cumPV / cumV : tp);
  }
  return out;
}

function rsiValues(closes: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = Array.from({ length: closes.length }, () => null);
  if (closes.length <= period) return out;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) avgGain += diff;
    else avgLoss -= diff;
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function atrValues(bars: MarketBar[], period = 14): Array<number | null> {
  const out: Array<number | null> = Array.from({ length: bars.length }, () => null);
  if (bars.length <= period) return out;
  const trs: number[] = bars.map((bar, i) => {
    const h = Number(bar.high);
    const l = Number(bar.low);
    const pc = i === 0 ? Number(bar.open) : Number(bars[i - 1].close);
    return Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  });
  let sum = 0;
  for (let i = 1; i <= period; i += 1) sum += trs[i];
  let atr = sum / period;
  out[period] = atr;
  for (let i = period + 1; i < bars.length; i += 1) {
    atr = (atr * (period - 1) + trs[i]) / period;
    out[i] = atr;
  }
  return out;
}

export type IndicatorConfig = {
  period: number;
  stdDev?: number;
  color: string;
  lineWidth?: number;
};

export const DEFAULT_INDICATOR_CONFIGS: Record<string, IndicatorConfig> = {
  EMA_9: { period: 9, color: "#F5C451", lineWidth: 1 },
  EMA_21: { period: 21, color: "#38BDF8", lineWidth: 1 },
  EMA_50: { period: 50, color: "#F472B6", lineWidth: 1 },
  SMA_20: { period: 20, color: "#C084FC", lineWidth: 1 },
  SMA_50: { period: 50, color: "#818CF8", lineWidth: 1 },
  VWAP: { period: 14, color: "#22D3EE", lineWidth: 2 },
  RSI_14: { period: 14, color: "#A78BFA", lineWidth: 1 },
  MACD: { period: 12, color: "#38BDF8", lineWidth: 1 },
  ATR_14: { period: 14, color: "#22D3EE", lineWidth: 1 },
  BBANDS_20_2: { period: 20, stdDev: 2, color: "#64748B", lineWidth: 1 },
};

function clampPeriod(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(2, Math.min(500, Math.round(value)));
}

/**
 * Computes client-side TradingView indicators cleanly when viewing illustrative/preview series
 * or when custom indicator parameters are active.
 */
export function computeLocalIndicators(
  bars: MarketBar[],
  selectedIndicators: string[],
  indicatorConfigs?: Record<string, Partial<IndicatorConfig>>,
): IndicatorSeries[] {
  if (!bars.length || !selectedIndicators.length) return [];
  const closes = bars.map((bar) => Number(bar.close));
  const toSeries = (name: string, label: string, kind: "overlay" | "oscillator", values: Array<number | null>): IndicatorSeries => ({
    name,
    label,
    kind,
    values: bars.map((bar, index) => ({
      timestamp_utc: bar.timestamp_utc,
      value: values[index] !== null && Number.isFinite(values[index]) ? values[index]!.toFixed(4) : null,
    })),
  });

  const series: IndicatorSeries[] = [];
  for (const key of selectedIndicators) {
    const cfg = indicatorConfigs?.[key];
    if (key === "EMA_9") {
      const p = clampPeriod(cfg?.period, 9);
      series.push(toSeries("EMA_9", `EMA ${p}`, "overlay", emaValues(closes, p)));
    } else if (key === "EMA_21") {
      const p = clampPeriod(cfg?.period, 21);
      series.push(toSeries("EMA_21", `EMA ${p}`, "overlay", emaValues(closes, p)));
    } else if (key === "EMA_50") {
      const p = clampPeriod(cfg?.period, 50);
      series.push(toSeries("EMA_50", `EMA ${p}`, "overlay", emaValues(closes, p)));
    } else if (key === "SMA_20") {
      const p = clampPeriod(cfg?.period, 20);
      series.push(toSeries("SMA_20", `SMA ${p}`, "overlay", smaValues(closes, p)));
    } else if (key === "SMA_50") {
      const p = clampPeriod(cfg?.period, 50);
      series.push(toSeries("SMA_50", `SMA ${p}`, "overlay", smaValues(closes, p)));
    } else if (key === "VWAP") {
      series.push(toSeries("VWAP", "VWAP", "overlay", vwapValues(bars)));
    } else if (key === "RSI_14") {
      const p = clampPeriod(cfg?.period, 14);
      series.push(toSeries("RSI_14", `RSI ${p}`, "oscillator", rsiValues(closes, p)));
    } else if (key === "ATR_14") {
      const p = clampPeriod(cfg?.period, 14);
      series.push(toSeries("ATR_14", `ATR ${p}`, "oscillator", atrValues(bars, p)));
    } else if (key === "MACD") {
      const fastPeriod = clampPeriod(cfg?.period, 12);
      const slowPeriod = Math.max(fastPeriod + 4, Math.round(fastPeriod * 2.16));
      const fast = emaValues(closes, fastPeriod);
      const slow = emaValues(closes, slowPeriod);
      const macdLine = closes.map((_, i) => (fast[i] !== null && slow[i] !== null ? fast[i]! - slow[i]! : null));
      const nonNullIndices = macdLine.map((v, i) => (v !== null ? i : -1)).filter((i) => i >= 0);
      const sigRaw = emaValues(nonNullIndices.map((i) => macdLine[i]!), 9);
      const signalLine: Array<number | null> = Array.from({ length: closes.length }, () => null);
      nonNullIndices.forEach((origIdx, k) => { signalLine[origIdx] = sigRaw[k]; });
      series.push(toSeries("MACD", `MACD (${fastPeriod},${slowPeriod},9)`, "oscillator", macdLine));
      series.push(toSeries("MACD_SIGNAL", "MACD Signal", "oscillator", signalLine));
    } else if (key === "BBANDS_20_2") {
      const period = clampPeriod(cfg?.period, 20);
      const mult = typeof cfg?.stdDev === "number" && Number.isFinite(cfg.stdDev) ? Math.max(0.5, Math.min(5, cfg.stdDev)) : 2;
      const mid = smaValues(closes, period);
      const upper: Array<number | null> = Array.from({ length: closes.length }, () => null);
      const lower: Array<number | null> = Array.from({ length: closes.length }, () => null);
      for (let i = period - 1; i < closes.length; i += 1) {
        const windowSlice = closes.slice(i - (period - 1), i + 1);
        const mean = mid[i]!;
        const std = Math.sqrt(windowSlice.reduce((s, v) => s + (v - mean) ** 2, 0) / period);
        upper[i] = mean + mult * std;
        lower[i] = mean - mult * std;
      }
      series.push(toSeries("BB_UPPER_20_2", `BB Upper (${period}, ${mult})`, "overlay", upper));
      series.push(toSeries("BB_MIDDLE_20_2", `BB Basis (${period})`, "overlay", mid));
      series.push(toSeries("BB_LOWER_20_2", `BB Lower (${period}, ${mult})`, "overlay", lower));
    }
  }
  return series;
}

export type TradingSessionBand = {
  id: string;
  session: "Asia" | "London" | "Overlap" | "New York";
  startTimeUtc: string;
  endTimeUtc: string;
};

function classifyUtcSession(hourUtc: number): TradingSessionBand["session"] | null {
  if (hourUtc >= 0 && hourUtc < 7) return "Asia";
  if (hourUtc >= 7 && hourUtc < 12) return "London";
  if (hourUtc >= 12 && hourUtc < 16) return "Overlap";
  if (hourUtc >= 16 && hourUtc < 21) return "New York";
  return null;
}

export function computeSessionWindows(bars: MarketBar[]): TradingSessionBand[] {
  if (bars.length < 2) return [];
  const slice = bars.slice(-220);
  const bands: TradingSessionBand[] = [];
  let activeSession: TradingSessionBand["session"] | null = null;
  let startTimeUtc = "";
  let endTimeUtc = "";

  for (const bar of slice) {
    const dt = new Date(bar.timestamp_utc);
    if (Number.isNaN(dt.getTime())) continue;
    const session = classifyUtcSession(dt.getUTCHours());
    if (session === activeSession) {
      if (activeSession !== null) endTimeUtc = bar.timestamp_utc;
      continue;
    }
    if (activeSession !== null && startTimeUtc && endTimeUtc) {
      bands.push({
        id: `${activeSession}-${startTimeUtc}`,
        session: activeSession,
        startTimeUtc,
        endTimeUtc,
      });
    }
    activeSession = session;
    startTimeUtc = bar.timestamp_utc;
    endTimeUtc = bar.timestamp_utc;
  }

  if (activeSession !== null && startTimeUtc && endTimeUtc) {
    bands.push({
      id: `${activeSession}-${startTimeUtc}`,
      session: activeSession,
      startTimeUtc,
      endTimeUtc,
    });
  }
  return bands;
}

export type ComparisonOverlaySeries = {
  label: string;
  color: string;
  values: Array<{ timestamp_utc: string; value: number }>;
};

/**
 * Builds a timestamp-aligned comparison series either from another loaded MarketBar[] dataset
 * or as a higher-timeframe smoothed anchor derived cleanly from baseBars.
 */
export function buildComparisonSeries(
  baseBars: MarketBar[],
  targetLabel: string,
  targetBars?: MarketBar[] | null,
  color = "#A78BFA",
): ComparisonOverlaySeries | null {
  if (baseBars.length < 4) return null;
  if (targetBars && targetBars.length > 0) {
    const sorted = [...targetBars].sort((a, b) => Date.parse(a.timestamp_utc) - Date.parse(b.timestamp_utc));
    let ptr = 0;
    const values: Array<{ timestamp_utc: string; value: number }> = [];
    for (const bar of baseBars) {
      const ts = Date.parse(bar.timestamp_utc);
      while (ptr + 1 < sorted.length && Date.parse(sorted[ptr + 1].timestamp_utc) <= ts) {
        ptr += 1;
      }
      const val = Number(sorted[ptr]?.close);
      if (Number.isFinite(val)) values.push({ timestamp_utc: bar.timestamp_utc, value: val });
    }
    return values.length ? { label: targetLabel, color, values } : null;
  }

  // Higher-timeframe step-anchor resampling from baseBars
  const tfUpper = targetLabel.toUpperCase();
  const bucketMs =
    tfUpper.includes("D1") || tfUpper === "D" ? 24 * 60 * 60 * 1000 :
    tfUpper.includes("H4") || tfUpper === "4H" ? 4 * 60 * 60 * 1000 :
    tfUpper.includes("H1") || tfUpper === "1H" ? 60 * 60 * 1000 :
    4 * 60 * 60 * 1000;

  const bucketClose = new Map<number, number>();
  for (const bar of baseBars) {
    const ms = Date.parse(bar.timestamp_utc);
    if (!Number.isFinite(ms)) continue;
    const bucket = Math.floor(ms / bucketMs) * bucketMs;
    const closeVal = Number(bar.close);
    if (Number.isFinite(closeVal)) bucketClose.set(bucket, closeVal);
  }

  const values: Array<{ timestamp_utc: string; value: number }> = [];
  for (const bar of baseBars) {
    const ms = Date.parse(bar.timestamp_utc);
    if (!Number.isFinite(ms)) continue;
    const bucket = Math.floor(ms / bucketMs) * bucketMs;
    const v = bucketClose.get(bucket);
    if (v !== undefined) values.push({ timestamp_utc: bar.timestamp_utc, value: v });
  }
  return values.length ? { label: targetLabel, color, values } : null;
}

export interface DetectedZoneBox {
  kind: "fvg" | "order-block";
  direction: "bullish" | "bearish";
  lower: number;
  upper: number;
  startTimeUtc: string;
  endTimeUtc: string;
}

export interface DetectedStructureLine {
  label: "BOS" | "PDH";
  direction: "bullish" | "bearish" | "neutral";
  price: number;
  startTimeUtc: string;
  endTimeUtc: string;
}

export interface DetectedLiquidityLine {
  kind: "BSL" | "SSL";
  price: number;
  startTimeUtc: string;
  endTimeUtc: string;
}

export interface ChartStructureSnapshot {
  zones: DetectedZoneBox[];
  structures: DetectedStructureLine[];
  liquidity: DetectedLiquidityLine[];
}

export function detectChartStructures(bars: MarketBar[]): ChartStructureSnapshot {
  if (bars.length < 25) return { zones: [], structures: [], liquidity: [] };
  const start = Math.max(0, bars.length - 160);
  const endBar = bars[bars.length - 1];
  const fvgBoxes: DetectedZoneBox[] = [];
  const bullishOBs: DetectedZoneBox[] = [];
  const bearishOBs: DetectedZoneBox[] = [];
  const structures: DetectedStructureLine[] = [];
  const lookback = 18;

  for (let index = Math.max(lookback, start + 2); index < bars.length; index += 1) {
    const current = bars[index];
    const twoBack = bars[index - 2];
    const cOpen = Number(current.open);
    const cClose = Number(current.close);
    const cHigh = Number(current.high);
    const cLow = Number(current.low);
    const twoHigh = Number(twoBack.high);
    const twoLow = Number(twoBack.low);

    if (cLow > twoHigh) {
      fvgBoxes.push({
        kind: "fvg",
        direction: "bullish",
        lower: twoHigh,
        upper: cLow,
        startTimeUtc: twoBack.timestamp_utc,
        endTimeUtc: endBar.timestamp_utc,
      });
    } else if (cHigh < twoLow) {
      fvgBoxes.push({
        kind: "fvg",
        direction: "bearish",
        lower: cHigh,
        upper: twoLow,
        startTimeUtc: twoBack.timestamp_utc,
        endTimeUtc: endBar.timestamp_utc,
      });
    }

    const prior = bars.slice(index - lookback, index);
    let priorHigh = -Infinity;
    let priorHighIdx = index - lookback;
    let priorLow = Infinity;
    let priorLowIdx = index - lookback;

    prior.forEach((p, idx) => {
      const h = Number(p.high);
      const l = Number(p.low);
      if (h > priorHigh) { priorHigh = h; priorHighIdx = index - lookback + idx; }
      if (l < priorLow) { priorLow = l; priorLowIdx = index - lookback + idx; }
    });

    if (cClose > priorHigh && cClose > cOpen) {
      let origin = -1;
      for (let k = prior.length - 1; k >= 0; k -= 1) {
        if (Number(prior[k].close) < Number(prior[k].open)) { origin = k; break; }
      }
      if (origin >= 0) {
        const originBar = prior[origin];
        bullishOBs.push({
          kind: "order-block",
          direction: "bullish",
          lower: Number(originBar.low),
          upper: Number(originBar.open),
          startTimeUtc: originBar.timestamp_utc,
          endTimeUtc: bars[Math.min(bars.length - 1, index + 18)].timestamp_utc,
        });
      }
      structures.push({
        label: "BOS",
        direction: "bullish",
        price: priorHigh,
        startTimeUtc: bars[priorHighIdx].timestamp_utc,
        endTimeUtc: current.timestamp_utc,
      });
    } else if (cClose < priorLow && cClose < cOpen) {
      let origin = -1;
      for (let k = prior.length - 1; k >= 0; k -= 1) {
        if (Number(prior[k].close) > Number(prior[k].open)) { origin = k; break; }
      }
      if (origin >= 0) {
        const originBar = prior[origin];
        bearishOBs.push({
          kind: "order-block",
          direction: "bearish",
          lower: Number(originBar.open),
          upper: Number(originBar.high),
          startTimeUtc: originBar.timestamp_utc,
          endTimeUtc: bars[Math.min(bars.length - 1, index + 18)].timestamp_utc,
        });
      }
      structures.push({
        label: "BOS",
        direction: "bearish",
        price: priorLow,
        startTimeUtc: bars[priorLowIdx].timestamp_utc,
        endTimeUtc: current.timestamp_utc,
      });
    }
  }

  const lastWindow = bars.slice(-70);
  const pdhPrice = Math.max(...lastWindow.map((b) => Number(b.high)));
  const pdhOriginBar = lastWindow.find((b) => Number(b.high) === pdhPrice) ?? lastWindow[0];
  structures.push({
    label: "PDH",
    direction: "neutral",
    price: pdhPrice,
    startTimeUtc: pdhOriginBar.timestamp_utc,
    endTimeUtc: endBar.timestamp_utc,
  });

  // Equal highs/lows within recent lookback
  const recentLows = lastWindow.slice(0, -2);
  let minLow = Infinity;
  let minIdx = 0;
  recentLows.forEach((b, idx) => {
    const v = Number(b.low);
    if (v < minLow) { minLow = v; minIdx = idx; }
  });
  let maxHigh = -Infinity;
  let maxIdx = 0;
  recentLows.forEach((b, idx) => {
    const v = Number(b.high);
    if (v > maxHigh) { maxHigh = v; maxIdx = idx; }
  });

  const liquidity: DetectedLiquidityLine[] = [
    {
      kind: "BSL",
      price: maxHigh,
      startTimeUtc: recentLows[Math.max(0, maxIdx - 2)].timestamp_utc,
      endTimeUtc: recentLows[Math.min(recentLows.length - 1, maxIdx + 12)].timestamp_utc,
    },
    {
      kind: "SSL",
      price: minLow,
      startTimeUtc: recentLows[Math.max(0, minIdx - 2)].timestamp_utc,
      endTimeUtc: recentLows[Math.min(recentLows.length - 1, minIdx + 12)].timestamp_utc,
    },
  ];

  const zones: DetectedZoneBox[] = [
    ...fvgBoxes.slice(-2),
    ...bullishOBs.slice(-2),
    ...bearishOBs.slice(-2),
  ];

  return {
    zones,
    structures: structures.slice(-4),
    liquidity,
  };
}
