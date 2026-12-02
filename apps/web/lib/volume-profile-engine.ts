import type { MarketBar } from "./types";

export type VolumeProfileType = "session" | "daily" | "weekly" | "monthly" | "fixed_range" | "visible_range" | "composite" | "anchored";
export type VolumeProfileSource = "real_volume" | "tick_volume" | "estimated" | "unavailable";
export type VolumeNodeType = "normal" | "hvn" | "lvn";
export type ProfileShape = "D" | "P" | "b" | "B" | "double" | "elongated" | "insufficient";

export type NormalizedVolumeBar = {
  index: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
  volumeSource: "real_volume" | "tick_volume" | null;
};

export type VolumeProfileBin = {
  index: number;
  priceLow: number;
  priceHigh: number;
  price: number;
  volume: number;
  relativeVolume: number;
  percentageOfTotal: number;
  nodeType: VolumeNodeType;
};

export type ValueArea = { low: number; high: number; volume: number; percentage: number; lowIndex: number; highIndex: number };
export type ProfileLevel = { price: number; volume: number; relativeVolume: number; binIndex: number; type: "hvn" | "lvn" };
export type DailyProfilePoint = { date: string; poc: number; vah: number; val: number; volume: number };
export type VolumeProfileResult = {
  bins: VolumeProfileBin[];
  valueArea: ValueArea | null;
  poc: number | null;
  pocVolume: number | null;
  totalVolume: number;
  source: VolumeProfileSource;
  sourceLabel: string;
  marketType: "spot" | "futures" | "unknown";
  barCount: number;
  validVolumeBars: number;
  rowStep: number | null;
  tickSize: number | null;
  hvn: ProfileLevel[];
  lvn: ProfileLevel[];
  shape: ProfileShape;
  shapeLabel: string;
  concentration: number | null;
  currentPrice: number | null;
  pricePosition: "above-poc" | "below-poc" | "at-poc" | "inside-value" | "above-value" | "below-value" | "unavailable";
  calculatedAt: string;
  algorithmVersion: string;
};

export type BuildProfileOptions = {
  type?: VolumeProfileType;
  source?: "real_volume" | "tick_volume" | null;
  valueAreaPercentage?: number;
  rowSizeTicks?: number;
  customRowSize?: number | null;
  targetBins?: number;
  session?: "asia" | "london" | "new-york";
  visibleRange?: { start: number; end: number };
  fixedRange?: { startTime?: string; endTime?: string };
  anchorTime?: string;
  marketType?: "spot" | "futures" | "unknown";
  tickSize?: number | null;
};

const EPSILON = 1e-10;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function normalizeVolumeBars(bars: MarketBar[], preferredSource?: "real_volume" | "tick_volume" | null): NormalizedVolumeBar[] {
  const effectiveSource = preferredSource ?? (bars.some((bar) => (finite(bar.real_volume) ?? 0) > 0) ? "real_volume" : "tick_volume");
  const normalized = bars.map((bar, index): NormalizedVolumeBar | null => {
    const open = finite(bar.open); const high = finite(bar.high); const low = finite(bar.low); const close = finite(bar.close);
    const real = finite(bar.real_volume); const tick = finite(bar.tick_volume);
    const selected: Pick<NormalizedVolumeBar, "volume" | "volumeSource"> = effectiveSource === "real_volume"
      ? (real !== null && real > 0 ? { volume: real, volumeSource: "real_volume" } : { volume: null, volumeSource: null })
      : (tick !== null && tick > 0 ? { volume: tick, volumeSource: "tick_volume" } : { volume: null, volumeSource: null });
    if (open === null || high === null || low === null || close === null || high < low || high < Math.max(open, close) || low > Math.min(open, close)) return null;
    if (!Number.isFinite(new Date(bar.timestamp_utc).getTime())) return null;
    return { index, time: bar.timestamp_utc, open, high, low, close, ...selected };
  });
  return normalized.filter((bar): bar is NormalizedVolumeBar => bar !== null).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}

function utcDateKey(time: string): string {
  const date = new Date(time);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function utcWeekKey(time: string): string {
  const date = new Date(time);
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() - day + 1);
  return utcDateKey(date.toISOString());
}

function groupForType(bar: NormalizedVolumeBar, type: "daily" | "weekly" | "monthly"): string {
  const date = new Date(bar.time);
  if (type === "daily") return utcDateKey(bar.time);
  if (type === "weekly") return utcWeekKey(bar.time);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}


export function filterVolumeProfileBars(bars: NormalizedVolumeBar[], options: BuildProfileOptions = {}): NormalizedVolumeBar[] {
  const type = options.type ?? "visible_range";
  if (!bars.length) return [];
  if (type === "visible_range") {
    const range = options.visibleRange ?? { start: Math.max(0, bars.length - 180), end: bars.length };
    return bars.slice(clamp(Math.floor(range.start), 0, bars.length), clamp(Math.ceil(range.end), 0, bars.length));
  }
  if (type === "fixed_range") {
    if (!options.fixedRange?.startTime || !options.fixedRange.endTime) return [];
    const start = Date.parse(options.fixedRange.startTime); const end = Date.parse(options.fixedRange.endTime);
    return bars.filter((bar) => Date.parse(bar.time) >= Math.min(start, end) && Date.parse(bar.time) <= Math.max(start, end));
  }
  if (type === "anchored") {
    const anchor = options.anchorTime ? Date.parse(options.anchorTime) : Date.parse(bars[Math.max(0, bars.length - 100)].time);
    return bars.filter((bar) => Date.parse(bar.time) >= anchor);
  }
  if (type === "composite") {
    if (!options.fixedRange?.startTime || !options.fixedRange.endTime) return bars;
    const start = Date.parse(options.fixedRange.startTime); const end = Date.parse(options.fixedRange.endTime);
    return bars.filter((bar) => Date.parse(bar.time) >= Math.min(start, end) && Date.parse(bar.time) <= Math.max(start, end));
  }
  if (type === "session") {
    const requested = options.session ?? "london";
    // Anchor session selection to the latest Dataset date. If the requested
    // session has not occurred on that date, return empty instead of silently
    // showing yesterday's session as though it were current.
    const latestDate = utcDateKey(bars[bars.length - 1].time);
    return bars.filter((bar) => {
      if (utcDateKey(bar.time) !== latestDate) return false;
      const hour = new Date(bar.time).getUTCHours();
      return requested === "asia" ? hour >= 0 && hour < 9 : requested === "london" ? hour >= 8 && hour < 17 : hour >= 13 && hour < 22;
    });
  }
  const latestGroup = groupForType(bars[bars.length - 1], type);
  return bars.filter((bar) => groupForType(bar, type) === latestGroup);
}

function inferTickSize(bars: NormalizedVolumeBar[]): number {
  let decimals = 0;
  for (const bar of bars.slice(-500)) {
    for (const value of [bar.open, bar.high, bar.low, bar.close]) {
      const fraction = String(value).split(".")[1] ?? "";
      decimals = Math.max(decimals, fraction.length);
    }
  }
  return 10 ** -Math.min(decimals, 6);
}

function calculateValueArea(bins: VolumeProfileBin[], targetPercentage: number): ValueArea | null {
  if (!bins.length) return null;
  const total = bins.reduce((sum, bin) => sum + bin.volume, 0);
  if (total <= 0) return null;
  let pocIndex = 0;
  for (let i = 1; i < bins.length; i += 1) if (bins[i].volume > bins[pocIndex].volume) pocIndex = i;
  const target = total * clamp(targetPercentage, 0.5, 0.95);
  let low = pocIndex; let high = pocIndex; let accumulated = bins[pocIndex].volume;
  while (accumulated < target && (low > 0 || high < bins.length - 1)) {
    const down = low > 0 ? bins[low - 1].volume : -1;
    const up = high < bins.length - 1 ? bins[high + 1].volume : -1;
    // Stable tie-break: choose the lower adjacent price bin.
    if (down >= up) { low -= 1; accumulated += bins[low].volume; }
    else { high += 1; accumulated += bins[high].volume; }
  }
  return {
    low: bins[low].priceLow,
    high: bins[high].priceHigh,
    volume: accumulated,
    percentage: accumulated / total * 100,
    lowIndex: low,
    highIndex: high,
  };
}

function classifyShape(bins: VolumeProfileBin[], total: number): { shape: ProfileShape; label: string } {
  if (bins.length < 8 || total <= 0) return { shape: "insufficient", label: "داده کافی نیست" };
  const peakIndices: number[] = [];
  for (let i = 1; i < bins.length - 1; i += 1) {
    if (bins[i].volume > bins[i - 1].volume && bins[i].volume >= bins[i + 1].volume && bins[i].relativeVolume >= 0.68) peakIndices.push(i);
  }
  const dominantPeaks = peakIndices.filter((i) => bins[i].relativeVolume >= 0.78);
  if (dominantPeaks.length >= 2) {
    const separated = dominantPeaks.some((left, index) => dominantPeaks.slice(index + 1).some((right) => right - left >= Math.max(4, Math.round(bins.length * 0.18)) && bins.slice(left + 1, right).some((bin) => bin.relativeVolume < 0.45)));
    if (separated) return { shape: "double", label: "دو‌توزیعی" };
    return { shape: "B", label: "دو‌ناحیه‌ای" };
  }
  let weighted = 0;
  bins.forEach((bin, index) => { weighted += bin.volume * (index / Math.max(1, bins.length - 1)); });
  const center = weighted / total;
  const width = bins.filter((bin) => bin.relativeVolume >= 0.3).length / bins.length;
  if (width > 0.72) return { shape: "elongated", label: "کشیده" };
  if (center >= 0.62) return { shape: "P", label: "P شکل" };
  if (center <= 0.38) return { shape: "b", label: "b شکل" };
  const middleStart = Math.floor(bins.length * 0.3);
  const middleEnd = Math.ceil(bins.length * 0.7);
  const middleShare = bins.slice(middleStart, middleEnd).reduce((sum, bin) => sum + bin.volume, 0) / total;
  if (middleShare >= 0.64) return { shape: "D", label: "D شکل متعادل" };
  return { shape: "B", label: "نامتوازن چند‌ناحیه‌ای" };
}

export function buildVolumeProfile(bars: MarketBar[], options: BuildProfileOptions = {}): VolumeProfileResult {
  const normalized = normalizeVolumeBars(bars, options.source);
  const selected = filterVolumeProfileBars(normalized, options);
  const usable = selected.filter((bar): bar is NormalizedVolumeBar & { volume: number; volumeSource: "real_volume" | "tick_volume" } => bar.volume !== null && bar.volume > 0);
  const sourceSet = new Set(usable.map((bar) => bar.volumeSource));
  const source: VolumeProfileSource = !usable.length ? "unavailable" : sourceSet.has("real_volume") ? "real_volume" : sourceSet.has("tick_volume") ? "tick_volume" : "unavailable";
  const sourceLabel = source === "real_volume"
    ? "حجم واقعی گزارش‌شده توسط بروکر؛ تخصیص قیمت برآوردی از OHLC"
    : source === "tick_volume"
      ? "حجم تیک بروکر؛ تخصیص قیمت برآوردی از OHLC — نماینده حجم کل بازار Spot نیست"
      : "حجم سازگار در Dataset موجود نیست";
  const marketType = options.marketType ?? "unknown";
  const empty: VolumeProfileResult = {
    bins: [], valueArea: null, poc: null, pocVolume: null, totalVolume: 0, source, sourceLabel, marketType,
    barCount: selected.length, validVolumeBars: usable.length, rowStep: null, tickSize: null, hvn: [], lvn: [],
    shape: "insufficient", shapeLabel: "داده کافی نیست", concentration: null, currentPrice: selected[selected.length - 1]?.close ?? null,
    pricePosition: "unavailable", calculatedAt: new Date().toISOString(), algorithmVersion: "vp-ohcl-range-allocation/1.0.0",
  };
  if (!usable.length) return empty;

  const minPrice = Math.min(...usable.map((bar) => bar.low));
  const maxPrice = Math.max(...usable.map((bar) => bar.high));
  const suppliedTickSize = finite(options.tickSize);
  const tickSize = suppliedTickSize !== null && suppliedTickSize > 0 ? suppliedTickSize : inferTickSize(usable);
  const rowTicks = Math.max(1, options.rowSizeTicks ?? 4);
  const desiredStep = options.customRowSize && options.customRowSize > 0 ? options.customRowSize : tickSize * rowTicks;
  const targetBins = clamp(Math.floor(options.targetBins ?? 96), 24, 180);
  const step = Math.max(desiredStep, (maxPrice - minPrice || desiredStep) / targetBins);
  const startPrice = Math.floor(minPrice / step) * step;
  const binCount = clamp(Math.ceil((maxPrice - startPrice) / step) + 1, 1, 180);
  const volumes = Array.from({ length: binCount }, () => 0);

  for (const bar of usable) {
    const first = clamp(Math.floor((bar.low - startPrice) / step), 0, binCount - 1);
    const last = clamp(Math.floor((bar.high - startPrice) / step), 0, binCount - 1);
    if (last === first || bar.high - bar.low <= EPSILON) {
      volumes[first] += bar.volume ?? 0;
      continue;
    }
    const span = bar.high - bar.low;
    const allocations: Array<{ index: number; fraction: number }> = [];
    let assigned = 0;
    for (let index = first; index <= last; index += 1) {
      const low = Math.max(bar.low, startPrice + index * step);
      const high = Math.min(bar.high, startPrice + (index + 1) * step);
      const fraction = Math.max(0, high - low) / span;
      if (fraction > 0) { allocations.push({ index, fraction }); assigned += fraction; }
    }
    const volume = bar.volume ?? 0;
    for (const allocation of allocations) volumes[allocation.index] += volume * (allocation.fraction / assigned);
  }

  const totalVolume = volumes.reduce((sum, value) => sum + value, 0);
  if (totalVolume <= 0) return empty;
  const maxVolume = Math.max(...volumes);
  const bins: VolumeProfileBin[] = volumes.map((volume, index) => ({
    index,
    priceLow: startPrice + index * step,
    priceHigh: startPrice + (index + 1) * step,
    price: startPrice + (index + 0.5) * step,
    volume,
    relativeVolume: maxVolume > 0 ? volume / maxVolume : 0,
    percentageOfTotal: volume / totalVolume * 100,
    nodeType: "normal",
  }));
  const hvn: ProfileLevel[] = [];
  const lvn: ProfileLevel[] = [];
  for (let i = 1; i < bins.length - 1; i += 1) {
    const previous = bins[i - 1].volume; const next = bins[i + 1].volume; const local = bins[i].volume;
    if (local > previous && local >= next && bins[i].relativeVolume >= 0.58) {
      bins[i].nodeType = "hvn";
      if (local >= Math.max(previous, next) * 1.2) hvn.push({ price: bins[i].price, volume: local, relativeVolume: bins[i].relativeVolume, binIndex: i, type: "hvn" });
    } else if (local < previous && local <= next && bins[i].relativeVolume <= 0.42 && Math.max(previous, next) > 0) {
      bins[i].nodeType = "lvn";
      lvn.push({ price: bins[i].price, volume: local, relativeVolume: bins[i].relativeVolume, binIndex: i, type: "lvn" });
    }
  }
  const pocIndex = bins.reduce((best, bin, index) => bin.volume > bins[best].volume ? index : best, 0);
  const valueArea = calculateValueArea(bins, (options.valueAreaPercentage ?? 70) / 100);
  const topThreeVolume = [...volumes].sort((a, b) => b - a).slice(0, 3).reduce((sum, value) => sum + value, 0);
  const currentPrice = selected[selected.length - 1]?.close ?? null;
  const poc = bins[pocIndex].price;
  let pricePosition: VolumeProfileResult["pricePosition"] = "unavailable";
  if (currentPrice !== null) {
    if (Math.abs(currentPrice - poc) <= step / 2) pricePosition = "at-poc";
    else if (valueArea && currentPrice > valueArea.high) pricePosition = "above-value";
    else if (valueArea && currentPrice < valueArea.low) pricePosition = "below-value";
    else if (currentPrice > poc) pricePosition = "above-poc";
    else if (currentPrice < poc) pricePosition = "below-poc";
    else pricePosition = "inside-value";
  }
  const shape = classifyShape(bins, totalVolume);
  return {
    bins, valueArea, poc, pocVolume: bins[pocIndex].volume, totalVolume, source, sourceLabel, marketType,
    barCount: selected.length, validVolumeBars: usable.length, rowStep: step, tickSize, hvn: hvn.sort((a, b) => b.volume - a.volume).slice(0, 8),
    lvn: lvn.sort((a, b) => a.volume - b.volume).slice(0, 8), shape: shape.shape, shapeLabel: shape.label,
    concentration: topThreeVolume / totalVolume * 100, currentPrice, pricePosition, calculatedAt: new Date().toISOString(), algorithmVersion: "vp-ohcl-range-allocation/1.0.0",
  };
}

export function buildDailyProfileHistory(bars: MarketBar[], options: Omit<BuildProfileOptions, "type" | "visibleRange"> = {}, days = 30): DailyProfilePoint[] {
  const normalized = normalizeVolumeBars(bars, options.source);
  const keys = [...new Set(normalized.map((bar) => utcDateKey(bar.time)))].slice(-Math.max(1, days));
  return keys.flatMap((date) => {
    const profile = buildVolumeProfile(bars.filter((bar) => utcDateKey(bar.timestamp_utc) === date), { ...options, type: "composite" });
    return profile.poc !== null && profile.valueArea ? [{ date, poc: profile.poc, vah: profile.valueArea.high, val: profile.valueArea.low, volume: profile.totalVolume }] : [];
  });
}

export type TPOProfileResult = { bins: Array<{ priceLow: number; priceHigh: number; price: number; tpoCount: number }>; poc: number | null; vah: number | null; val: number | null; totalTpo: number };

/** TPO counts time brackets touching each price bin; it is never mixed with volume POC. */
export function buildTPOProfile(
  bars: MarketBar[],
  options: { rowSizeTicks?: number; customRowSize?: number | null; tickSize?: number | null; valueAreaPercentage?: number; source?: "real_volume" | "tick_volume" | null; bracketMinutes?: number } = {},
): TPOProfileResult {
  const normalized = normalizeVolumeBars(bars, options.source);
  if (!normalized.length) return { bins: [], poc: null, vah: null, val: null, totalTpo: 0 };
  const suppliedTickSize = finite(options.tickSize);
  const tickSize = suppliedTickSize !== null && suppliedTickSize > 0 ? suppliedTickSize : inferTickSize(normalized);
  const step = Math.max(tickSize, options.customRowSize && options.customRowSize > 0
    ? Math.round(options.customRowSize / tickSize) * tickSize
    : tickSize * Math.max(1, options.rowSizeTicks ?? 4));
  const low = Math.min(...normalized.map((bar) => bar.low));
  const high = Math.max(...normalized.map((bar) => bar.high));
  const start = Math.floor(low / step) * step;
  const count = clamp(Math.ceil((high - start) / step) + 1, 1, 180);
  const bracketMinutes = clamp(Math.floor(options.bracketMinutes ?? 30), 1, 240);
  const bracketMs = bracketMinutes * 60_000;
  const timeBrackets = Array.from({ length: count }, () => new Set<number>());
  for (const bar of normalized) {
    const bracket = Math.floor(Date.parse(bar.time) / bracketMs);
    const first = clamp(Math.floor((bar.low - start) / step), 0, count - 1);
    const last = clamp(Math.floor((bar.high - start) / step), 0, count - 1);
    for (let index = first; index <= last; index += 1) timeBrackets[index].add(bracket);
  }
  // Each price bin is counted once per distinct time bracket, not once per
  // source candle. This keeps M1 data from inflating a 30-minute TPO bracket.
  const tpo = timeBrackets.map((brackets) => brackets.size);
  const bins = tpo.map((tpoCount, index) => ({ priceLow: start + index * step, priceHigh: start + (index + 1) * step, price: start + (index + 0.5) * step, tpoCount }));
  const totalTpo = tpo.reduce((sum, value) => sum + value, 0);
  let pocIndex = 0;
  for (let i = 1; i < tpo.length; i += 1) if (tpo[i] > tpo[pocIndex]) pocIndex = i;
  const target = totalTpo * clamp((options.valueAreaPercentage ?? 70) / 100, .5, .95);
  let left = pocIndex; let right = pocIndex; let accumulated = tpo[pocIndex];
  while (accumulated < target && (left > 0 || right < tpo.length - 1)) {
    const down = left > 0 ? tpo[left - 1] : -1;
    const up = right < tpo.length - 1 ? tpo[right + 1] : -1;
    if (down >= up) { left -= 1; accumulated += tpo[left]; }
    else { right += 1; accumulated += tpo[right]; }
  }
  return { bins, poc: bins[pocIndex].price, vah: bins[right].priceHigh, val: bins[left].priceLow, totalTpo };
}

export function compareVolumeProfiles(profiles: Array<{ label: string; result: VolumeProfileResult }>): Array<{ label: string; totalVolume: number; poc: number | null; vah: number | null; val: number | null; concentration: number | null; normalizedBins: number[] }> {
  const maxTotal = Math.max(0, ...profiles.map((item) => item.result.totalVolume));
  return profiles.map(({ label, result }) => {
    const profilePeak = Math.max(EPSILON, ...result.bins.map((bin) => bin.volume));
    return {
      label, totalVolume: result.totalVolume, poc: result.poc, vah: result.valueArea?.high ?? null, val: result.valueArea?.low ?? null,
      concentration: result.concentration,
      normalizedBins: result.bins.map((bin) => maxTotal > 0 ? bin.volume / profilePeak : 0),
    };
  });
}
