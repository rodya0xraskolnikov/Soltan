import type { MarketBar } from "@/lib/types";

export type VolumeSourceKind = "real_volume" | "tick_volume" | null;

export interface VolumeProfileBin {
  lower: number;
  upper: number;
  midpoint: number;
  volume: number;
  widthPercent: number;
  isPoc: boolean;
  inValueArea: boolean;
}

export interface VolumeProfileResult {
  bins: VolumeProfileBin[];
  minPrice: number;
  maxPrice: number;
  poc: number;
  vah: number;
  val: number;
}

export interface MarketRegimeResult {
  label: string;
  tone: "bullish" | "bearish" | "neutral" | "unavailable";
  detail: string;
}

export interface LogicalRangeWindow {
  from: number;
  to: number;
}

export function computeVolumeProfile(
  bars: MarketBar[],
  volumeSource: VolumeSourceKind,
  options?: { binCount?: number; maxSampleBars?: number },
): VolumeProfileResult | null {
  if (!volumeSource) return null;
  const binCount = options?.binCount ?? 22;
  const maxSample = options?.maxSampleBars ?? 320;
  const sample = maxSample > 0 && bars.length > maxSample ? bars.slice(-maxSample) : bars;
  if (sample.length < 3 || binCount < 2) return null;

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (const bar of sample) {
    const low = Number(bar.low);
    const high = Number(bar.high);
    if (Number.isFinite(low) && low < minPrice) minPrice = low;
    if (Number.isFinite(high) && high > maxPrice) maxPrice = high;
  }
  if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || maxPrice <= minPrice) return null;

  const step = (maxPrice - minPrice) / binCount;
  const volumes = Array.from({ length: binCount }, () => 0);

  for (const bar of sample) {
    const volume = Number(bar[volumeSource] ?? 0);
    if (!Number.isFinite(volume) || volume <= 0) continue;
    const low = Number(bar.low);
    const high = Number(bar.high);
    if (!Number.isFinite(low) || !Number.isFinite(high)) continue;
    const lowIndex = Math.max(0, Math.min(binCount - 1, Math.floor((low - minPrice) / step)));
    const highIndex = Math.max(0, Math.min(binCount - 1, Math.floor((high - minPrice) / step)));
    const spanCount = Math.max(1, highIndex - lowIndex + 1);
    const share = volume / spanCount;
    for (let index = lowIndex; index <= highIndex; index += 1) {
      volumes[index] += share;
    }
  }

  const peak = Math.max(...volumes);
  const pocIndex = volumes.indexOf(peak);
  if (peak <= 0 || pocIndex < 0) return null;

  const targetVolume = volumes.reduce((sum, value) => sum + value, 0) * 0.7;
  let lowIndex = pocIndex;
  let highIndex = pocIndex;
  let accumulated = volumes[pocIndex];

  while (accumulated < targetVolume && (lowIndex > 0 || highIndex < binCount - 1)) {
    const lowerCandidate = lowIndex > 0 ? volumes[lowIndex - 1] : -1;
    const upperCandidate = highIndex < binCount - 1 ? volumes[highIndex + 1] : -1;
    if (upperCandidate >= lowerCandidate && highIndex < binCount - 1) {
      highIndex += 1;
      accumulated += volumes[highIndex];
    } else if (lowIndex > 0) {
      lowIndex -= 1;
      accumulated += volumes[lowIndex];
    } else {
      break;
    }
  }

  return {
    bins: volumes.map((volume, index) => ({
      lower: minPrice + index * step,
      upper: minPrice + (index + 1) * step,
      midpoint: minPrice + (index + 0.5) * step,
      volume,
      widthPercent: Math.max(2, (volume / peak) * 100),
      isPoc: index === pocIndex,
      inValueArea: index >= lowIndex && index <= highIndex,
    })),
    minPrice,
    maxPrice,
    poc: minPrice + (pocIndex + 0.5) * step,
    vah: minPrice + (highIndex + 1) * step,
    val: minPrice + lowIndex * step,
  };
}

export function computeMarketRegime(bars: MarketBar[]): MarketRegimeResult {
  if (bars.length < 8) {
    return { label: "در انتظار داده", tone: "unavailable", detail: "تاریخچه کافی برای محاسبه روند موجود نیست" };
  }
  const closes = bars.slice(-48).map((bar) => Number(bar.close)).filter((value) => Number.isFinite(value));
  if (closes.length < 8) {
    return { label: "در انتظار داده", tone: "unavailable", detail: "داده قیمت معتبر نیست" };
  }
  const shortSlice = closes.slice(-8);
  const shortAvg = shortSlice.reduce((sum, value) => sum + value, 0) / shortSlice.length;
  const longAvg = closes.reduce((sum, value) => sum + value, 0) / closes.length;
  const latest = closes[closes.length - 1];
  const spreadPct = ((shortAvg - longAvg) / Math.max(1e-6, longAvg)) * 100;
  const priceVsShort = ((latest - shortAvg) / Math.max(1e-6, shortAvg)) * 100;
  const score = spreadPct * 0.7 + priceVsShort * 0.3;

  if (score > 0.04) {
    return { label: "صعودی", tone: "bullish", detail: "میانگین کوتاه‌مدت بالاتر از تعادل" };
  }
  if (score < -0.04) {
    return { label: "نزولی", tone: "bearish", detail: "میانگین کوتاه‌مدت پایین‌تر از تعادل" };
  }
  return { label: "رِنج / متعادل", tone: "neutral", detail: "نوسان متعادل پیرامون میانگین" };
}

export function computeInitialVisibleRange(
  barCount: number,
  maxVisibleCandles = 88,
  rightMarginBars = 4,
): LogicalRangeWindow | null {
  if (!Number.isFinite(barCount) || barCount <= 0) return null;
  const safeCount = Math.floor(barCount);
  const windowSize = Math.max(12, Math.floor(maxVisibleCandles));
  if (safeCount <= windowSize) {
    return { from: -1, to: safeCount + rightMarginBars };
  }
  return {
    from: safeCount - windowSize,
    to: safeCount + rightMarginBars,
  };
}
