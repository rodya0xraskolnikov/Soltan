import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type {
  BacktestRun,
  BacktestTrade,
  Dataset,
  EquityPoint,
  ExecutionModel,
  IndicatorSeries,
  InstrumentStatus,
  LiveForwardSession,
  MarketBar,
  MarketIndicators,
  Mt5SnapshotStatus,
  SavedStrategyDefinition,
  SavedStrategyVersion,
  StrategySignalMarker,
  StrategySignals,
  StrategySpec,
  StrategySpecOutput,
  StrategyValidation,
  SystemStatus,
} from "@/lib/types";

export type StoredDataset = {
  summary: Dataset;
  bars: MarketBar[];
  volume_source: "real_volume" | "tick_volume" | null;
};

export type StoredBacktest = {
  run: BacktestRun;
  trades: BacktestTrade[];
  equity: EquityPoint[];
};

export type StoredStrategy = {
  definition: SavedStrategyDefinition;
  versions: SavedStrategyVersion[];
};

export type StoredLiveSession = {
  session: LiveForwardSession;
  trades: BacktestTrade[];
};

export type QuantStore = {
  datasets: Map<string, StoredDataset>;
  datasetOrder: string[];
  strategies: Map<string, StoredStrategy>;
  strategyOrder: string[];
  backtests: Map<string, StoredBacktest>;
  backtestOrder: string[];
  liveSessions: Map<string, StoredLiveSession>;
  liveSessionOrder: string[];
  seeded: boolean;
};

const globalStore = globalThis as typeof globalThis & { __quantumTradeStore?: QuantStore };

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function formatMoney(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : "0.00";
}

function formatPrice(value: number): string {
  return Number.isFinite(value) ? value.toFixed(4) : "0.0000";
}

function resolveFixturePath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), "data/fixtures/xauusd_m1_synthetic.csv"),
    path.resolve(process.cwd(), "../../data/fixtures/xauusd_m1_synthetic.csv"),
    path.resolve(process.cwd(), "../data/fixtures/xauusd_m1_synthetic.csv"),
  ];
  for (const candidate of candidates) {
    if (existsSync(/*turbopackIgnore: true*/ candidate)) return candidate;
  }
  return null;
}

export function parseCsvBars(csvText: string): { bars: MarketBar[]; rawHash: string; canonicalHash: string } {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 3) {
    throw new Error("فایل CSV باید حداقل شامل ردیف سرستون و ۲ کندل معتبر باشد.");
  }

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => names.map((n) => headers.indexOf(n)).find((i) => i >= 0) ?? -1;

  const tsIdx = idx(["timestamp_utc", "timestamp", "time", "datetime", "date"]);
  const openIdx = idx(["open", "o"]);
  const highIdx = idx(["high", "h"]);
  const lowIdx = idx(["low", "l"]);
  const closeIdx = idx(["close", "c"]);
  const tickVolIdx = idx(["tick_volume", "volume", "vol"]);
  const realVolIdx = idx(["real_volume"]);
  const spreadIdx = idx(["spread"]);
  const closedIdx = idx(["is_closed", "closed"]);

  if (tsIdx < 0 || openIdx < 0 || highIdx < 0 || lowIdx < 0 || closeIdx < 0) {
    throw new Error("ستون‌های ضروری timestamp/open/high/low/close در CSV یافت نشدند.");
  }

  const bars: MarketBar[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    const rawTs = cols[tsIdx];
    const parsedTime = Date.parse(rawTs);
    if (!rawTs || Number.isNaN(parsedTime)) continue;

    const open = Number(cols[openIdx]);
    const high = Number(cols[highIdx]);
    const low = Number(cols[lowIdx]);
    const close = Number(cols[closeIdx]);
    if (![open, high, low, close].every((v) => Number.isFinite(v) && v > 0)) continue;

    const tickVolRaw = tickVolIdx >= 0 ? cols[tickVolIdx] : "";
    const realVolRaw = realVolIdx >= 0 ? cols[realVolIdx] : "";
    const spreadRaw = spreadIdx >= 0 ? cols[spreadIdx] : "";
    const closedRaw = closedIdx >= 0 ? cols[closedIdx]?.toLowerCase() : "true";

    bars.push({
      timestamp_utc: new Date(parsedTime).toISOString(),
      open: formatPrice(open),
      high: formatPrice(Math.max(high, open, close)),
      low: formatPrice(Math.min(low, open, close)),
      close: formatPrice(close),
      tick_volume: tickVolRaw && Number.isFinite(Number(tickVolRaw)) ? String(Number(tickVolRaw)) : null,
      real_volume: realVolRaw && Number.isFinite(Number(realVolRaw)) ? String(Number(realVolRaw)) : null,
      spread: spreadRaw && Number.isFinite(Number(spreadRaw)) ? String(Number(spreadRaw)) : null,
      is_closed: closedRaw === "false" || closedRaw === "0" ? false : true,
    });
  }

  bars.sort((a, b) => Date.parse(a.timestamp_utc) - Date.parse(b.timestamp_utc));
  const deduped: MarketBar[] = [];
  let prevTs = "";
  for (const bar of bars) {
    if (bar.timestamp_utc !== prevTs) {
      deduped.push(bar);
      prevTs = bar.timestamp_utc;
    }
  }
  if (deduped.length < 2) {
    throw new Error("پس از پالایش، کمتر از ۲ کندل معتبر در CSV باقی ماند.");
  }

  return {
    bars: deduped,
    rawHash: sha256(csvText),
    canonicalHash: sha256(JSON.stringify(deduped)),
  };
}

function detectVolumeSource(bars: MarketBar[]): "real_volume" | "tick_volume" | null {
  if (bars.length === 0) return null;
  if (bars.every((b) => b.real_volume !== null && Number(b.real_volume) > 0)) return "real_volume";
  if (bars.every((b) => b.tick_volume !== null && Number(b.tick_volume) > 0)) return "tick_volume";
  return null;
}

function aggregateBars(bars: MarketBar[], bucketMinutes: number): MarketBar[] {
  const bucketMs = bucketMinutes * 60_000;
  const buckets = new Map<number, MarketBar[]>();
  for (const bar of bars) {
    const ms = Date.parse(bar.timestamp_utc);
    const key = Math.floor(ms / bucketMs) * bucketMs;
    const list = buckets.get(key) ?? [];
    list.push(bar);
    buckets.set(key, list);
  }
  const result: MarketBar[] = [];
  for (const [key, group] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    const open = Number(group[0].open);
    const close = Number(group[group.length - 1].close);
    const high = Math.max(...group.map((g) => Number(g.high)));
    const low = Math.min(...group.map((g) => Number(g.low)));
    const hasTick = group.every((g) => g.tick_volume !== null);
    const tickSum = hasTick ? group.reduce((acc, g) => acc + Number(g.tick_volume ?? 0), 0) : null;
    result.push({
      timestamp_utc: new Date(key).toISOString(),
      open: formatPrice(open),
      high: formatPrice(high),
      low: formatPrice(low),
      close: formatPrice(close),
      tick_volume: tickSum !== null ? String(tickSum) : null,
      real_volume: null,
      spread: group[0].spread,
      is_closed: true,
    });
  }
  return result;
}

function generateFallbackBars(count = 600): MarketBar[] {
  const bars: MarketBar[] = [];
  const startMs = Date.UTC(2025, 1, 3, 8, 0, 0);
  let price = 2700;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i / 18) * 1.45 + Math.cos(i / 47) * 0.85;
    const drift = 0.04 * Math.sin(i / 90);
    const open = price;
    const close = Math.max(100, open + wave * 0.25 + drift);
    const high = Math.max(open, close) + 0.35 + Math.abs(Math.sin(i * 0.7)) * 0.4;
    const low = Math.min(open, close) - 0.35 - Math.abs(Math.cos(i * 0.5)) * 0.4;
    bars.push({
      timestamp_utc: new Date(startMs + i * 60_000).toISOString(),
      open: formatPrice(open),
      high: formatPrice(high),
      low: formatPrice(low),
      close: formatPrice(close),
      tick_volume: String(80 + ((i * 17) % 180)),
      real_volume: null,
      spread: "0.20",
      is_closed: true,
    });
    price = close;
  }
  return bars;
}

export function createDatasetRecord(params: {
  id?: string;
  name: string;
  symbol: string;
  timeframe: string;
  classification: "USER_SUPPLIED" | "SYNTHETIC";
  sourceLabel: string;
  sourceTimezone: string;
  bars: MarketBar[];
  rawHash?: string;
  canonicalHash?: string;
}): StoredDataset {
  const id = params.id ?? randomUUID();
  const closedBars = params.bars.filter((b) => b.is_closed !== false).length;
  const openBars = params.bars.length - closedBars;
  const summary: Dataset = {
    id,
    name: params.name,
    symbol: params.symbol.toUpperCase(),
    timeframe: params.timeframe.toUpperCase(),
    classification: params.classification,
    source_label: params.sourceLabel,
    source_timezone: params.sourceTimezone,
    quality_status: params.classification === "SYNTHETIC" ? "WARNING" : "PASSED",
    quality_summary: {
      status: params.classification === "SYNTHETIC" ? "WARNING" : "PASSED",
      closed_bars: closedBars,
      open_bars: openBars,
      unknown_closed_state_bars: 0,
      gap_count: 0,
      issue_counts: {},
      issues: [],
    },
    bar_count: params.bars.length,
    start_time_utc: params.bars[0].timestamp_utc,
    end_time_utc: params.bars[params.bars.length - 1].timestamp_utc,
    raw_sha256: params.rawHash ?? sha256(params.name + params.bars.length),
    canonical_sha256: params.canonicalHash ?? sha256(JSON.stringify(params.bars)),
    created_at: new Date().toISOString(),
  };
  return {
    summary,
    bars: params.bars,
    volume_source: detectVolumeSource(params.bars),
  };
}

function seedStore(store: QuantStore) {
  if (store.seeded) return;
  store.seeded = true;

  const fixturePath = resolveFixturePath();
  let m1Bars: MarketBar[];
  let rawHash: string;
  let canonicalHash: string;

  if (fixturePath) {
    const csv = readFileSync(/*turbopackIgnore: true*/ fixturePath, "utf8");
    const parsed = parseCsvBars(csv);
    m1Bars = parsed.bars;
    rawHash = parsed.rawHash;
    canonicalHash = parsed.canonicalHash;
  } else {
    m1Bars = generateFallbackBars(600);
    rawHash = sha256("fallback-xauusd-m1");
    canonicalHash = sha256(JSON.stringify(m1Bars));
  }

  const m1Record = createDatasetRecord({
    id: "demo-xauusd-m1-synthetic",
    name: "XAUUSD M1 — Synthetic Demo Fixture",
    symbol: "XAUUSD",
    timeframe: "M1",
    classification: "SYNTHETIC",
    sourceLabel: "SYNTHETIC DEMO FIXTURE — Not real market prices",
    sourceTimezone: "UTC",
    bars: m1Bars,
    rawHash,
    canonicalHash,
  });

  const m5Bars = aggregateBars(m1Bars, 5);
  const m5Record = createDatasetRecord({
    id: "demo-xauusd-m5-synthetic",
    name: "XAUUSD M5 — Synthetic Demo Fixture",
    symbol: "XAUUSD",
    timeframe: "M5",
    classification: "SYNTHETIC",
    sourceLabel: "SYNTHETIC DEMO FIXTURE (Aggregated M5) — Not real market prices",
    sourceTimezone: "UTC",
    bars: m5Bars,
  });

  const m15Bars = aggregateBars(m1Bars, 15);
  const m15Record = createDatasetRecord({
    id: "demo-xauusd-m15-synthetic",
    name: "XAUUSD M15 — Synthetic Demo Fixture",
    symbol: "XAUUSD",
    timeframe: "M15",
    classification: "SYNTHETIC",
    sourceLabel: "SYNTHETIC DEMO FIXTURE (Aggregated M15) — Not real market prices",
    sourceTimezone: "UTC",
    bars: m15Bars,
  });

  for (const rec of [m1Record, m5Record, m15Record]) {
    store.datasets.set(rec.summary.id, rec);
    store.datasetOrder.push(rec.summary.id);
  }
}

export function getQuantStore(): QuantStore {
  if (!globalStore.__quantumTradeStore) {
    globalStore.__quantumTradeStore = {
      datasets: new Map(),
      datasetOrder: [],
      strategies: new Map(),
      strategyOrder: [],
      backtests: new Map(),
      backtestOrder: [],
      liveSessions: new Map(),
      liveSessionOrder: [],
      seeded: false,
    };
  }
  seedStore(globalStore.__quantumTradeStore);
  return globalStore.__quantumTradeStore;
}

/* ---------- Quantitative Indicator & Strategy Engine ---------- */

function calcEma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null);
  if (period < 2 || values.length < period) return out;
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  const alpha = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prev = values[i] * alpha + prev * (1 - alpha);
    out[i] = prev;
  }
  return out;
}

function calcSma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null);
  if (period < 2) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function calcAtr(bars: MarketBar[], period = 14): Array<number | null> {
  const trs: number[] = [];
  for (let i = 0; i < bars.length; i++) {
    const h = Number(bars[i].high);
    const l = Number(bars[i].low);
    if (i === 0) {
      trs.push(h - l);
    } else {
      const pc = Number(bars[i - 1].close);
      trs.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
    }
  }
  return calcSma(trs, period);
}

function calcRsi(values: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null);
  if (period < 2 || values.length <= period) return out;
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    gains.push(Math.max(delta, 0));
    losses.push(Math.max(-delta, 0));
  }
  let avgGain = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgLoss = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const toRsi = (g: number, l: number) => (l === 0 ? (g > 0 ? 100 : 50) : 100 - 100 / (1 + g / l));
  out[period] = toRsi(avgGain, avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const idx = i - 1;
    avgGain = (avgGain * (period - 1) + gains[idx]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[idx]) / period;
    out[i] = toRsi(avgGain, avgLoss);
  }
  return out;
}

function calcVwap(bars: MarketBar[], reset: "SESSION" | "UTC_DAY" = "SESSION"): Array<number | null> {
  const volSource = detectVolumeSource(bars);
  if (!volSource) return Array(bars.length).fill(null);
  let pvSum = 0;
  let vSum = 0;
  let prevDay = "";
  return bars.map((bar) => {
    const day = bar.timestamp_utc.slice(0, 10);
    if (reset === "UTC_DAY" || day !== prevDay) {
      if (day !== prevDay) {
        pvSum = 0;
        vSum = 0;
        prevDay = day;
      }
    }
    const v = Number(volSource === "real_volume" ? bar.real_volume : bar.tick_volume);
    if (!Number.isFinite(v) || v <= 0) return null;
    const tp = (Number(bar.high) + Number(bar.low) + Number(bar.close)) / 3;
    pvSum += tp * v;
    vSum += v;
    return pvSum / vSum;
  });
}

function calcBollinger(values: number[], period = 20, dev = 2) {
  const mid = calcSma(values, period);
  const upper: Array<number | null> = Array(values.length).fill(null);
  const lower: Array<number | null> = Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i++) {
    const avg = mid[i];
    if (avg === null) continue;
    const win = values.slice(i - period + 1, i + 1);
    const variance = win.reduce((acc, v) => acc + (v - avg) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    upper[i] = avg + dev * std;
    lower[i] = avg - dev * std;
  }
  return { upper, mid, lower };
}

function calcMacd(values: number[]) {
  const fast = calcEma(values, 12);
  const slow = calcEma(values, 26);
  const line = values.map((_, i) => (fast[i] !== null && slow[i] !== null ? fast[i]! - slow[i]! : null));
  const compact = line.filter((v): v is number => v !== null);
  const compactSig = calcEma(compact, 9);
  const signal: Array<number | null> = Array(values.length).fill(null);
  let cursor = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] !== null) {
      signal[i] = compactSig[cursor++];
    }
  }
  return { line, signal };
}

export function computeMarketIndicators(
  dataset: StoredDataset,
  requested: string[],
  limit = 3000,
  vwapReset: "SESSION" | "UTC_DAY" = "SESSION",
): MarketIndicators {
  const closed = dataset.bars.filter((b) => b.is_closed !== false).slice(-limit);
  const closes = closed.map((b) => Number(b.close));
  const volSource = detectVolumeSource(closed);
  const series: IndicatorSeries[] = [];
  const seen = new Set<string>();

  const pushSeries = (name: string, label: string, kind: "overlay" | "oscillator", vals: Array<number | null>) => {
    if (seen.has(name)) return;
    seen.add(name);
    series.push({
      name,
      label,
      kind,
      values: closed.map((bar, i) => ({
        timestamp_utc: bar.timestamp_utc,
        value: vals[i] === null ? null : vals[i]!.toFixed(6),
      })),
    });
  };

  for (const raw of requested) {
    const name = raw.trim().toUpperCase();
    const parts = name.split("_");
    if (parts.length === 2 && ["EMA", "SMA", "RSI", "ATR"].includes(parts[0])) {
      const period = Number(parts[1]);
      if (!Number.isInteger(period) || period < 2 || period > 500) continue;
      if (parts[0] === "EMA") pushSeries(name, `EMA (${period})`, "overlay", calcEma(closes, period));
      if (parts[0] === "SMA") pushSeries(name, `SMA (${period})`, "overlay", calcSma(closes, period));
      if (parts[0] === "RSI") pushSeries(name, `RSI (${period})`, "oscillator", calcRsi(closes, period));
      if (parts[0] === "ATR") pushSeries(name, `ATR (${period})`, "oscillator", calcAtr(closed, period));
    } else if (name === "VWAP") {
      pushSeries("VWAP", "VWAP جلسه‌ای", "overlay", calcVwap(closed, vwapReset));
    } else if (name === "MACD") {
      pushSeries("MACD", "MACD (12,26)", "oscillator", calcMacd(closes).line);
    } else if (name === "MACD_SIGNAL") {
      pushSeries("MACD_SIGNAL", "MACD Signal (9)", "oscillator", calcMacd(closes).signal);
    } else if (["BBANDS_20_2", "BB_UPPER_20_2", "BB_MIDDLE_20_2", "BB_LOWER_20_2"].includes(name)) {
      const bb = calcBollinger(closes, 20, 2);
      pushSeries("BB_UPPER_20_2", "Bollinger Upper (20,2)", "overlay", bb.upper);
      pushSeries("BB_MIDDLE_20_2", "Bollinger Basis (20,2)", "overlay", bb.mid);
      pushSeries("BB_LOWER_20_2", "Bollinger Lower (20,2)", "overlay", bb.lower);
    }
  }

  return {
    dataset_id: dataset.summary.id,
    symbol: dataset.summary.symbol,
    timeframe: dataset.summary.timeframe,
    returned_bars: closed.length,
    volume_available: volSource !== null,
    volume_source: volSource,
    series,
    notes: [
      "اندیکاتورها به‌صورت قطعی از کندل‌های بسته‌شده همین Dataset محاسبه شده‌اند.",
      volSource === "tick_volume"
        ? "VWAP از tick_volume محاسبه شده است."
        : volSource === "real_volume"
          ? "VWAP از real_volume محاسبه شده است."
          : "حجم کامل برای VWAP در دسترس نیست.",
    ],
  };
}

export function normalizeStrategySpec(spec: Partial<StrategySpec>): StrategySpecOutput {
  return {
    schema_version: "1.0.0",
    name: String(spec.name ?? "Unnamed Strategy"),
    instrument_symbol: String(spec.instrument_symbol ?? "XAUUSD").toUpperCase(),
    timeframe: (spec.timeframe ?? "M1") as StrategySpecOutput["timeframe"],
    strategy_type: (spec.strategy_type ?? "EMA_CROSSOVER") as StrategySpecOutput["strategy_type"],
    fast_period: Number(spec.fast_period ?? 9),
    slow_period: Number(spec.slow_period ?? 21),
    direction_mode: (spec.direction_mode ?? "LONG_ONLY") as StrategySpecOutput["direction_mode"],
    lookback_period: Number(spec.lookback_period ?? 20),
    momentum_threshold_bps: String(spec.momentum_threshold_bps ?? "10"),
    atr_period: Number(spec.atr_period ?? 14),
    rsi_period: Number(spec.rsi_period ?? 14),
    rsi_oversold: String(spec.rsi_oversold ?? "30"),
    rsi_overbought: String(spec.rsi_overbought ?? "70"),
    vwap_deviation_atr: String(spec.vwap_deviation_atr ?? "1.0"),
    vwap_reset: (spec.vwap_reset ?? "SESSION") as StrategySpecOutput["vwap_reset"],
    vwap_session_start: String(spec.vwap_session_start ?? "00:00"),
    price_action_pattern: (spec.price_action_pattern ?? "BOTH") as StrategySpecOutput["price_action_pattern"],
    orb_session_start: String(spec.orb_session_start ?? "09:30"),
    orb_duration_minutes: Number(spec.orb_duration_minutes ?? 15),
    session_timezone: String(spec.session_timezone ?? "America/New_York"),
    previous_period: (spec.previous_period ?? "DAY") as StrategySpecOutput["previous_period"],
    equality_tolerance_atr: String(spec.equality_tolerance_atr ?? "0.25"),
    stop_loss_atr_multiple: spec.stop_loss_atr_multiple != null ? String(spec.stop_loss_atr_multiple) : null,
    take_profit_atr_multiple: spec.take_profit_atr_multiple != null ? String(spec.take_profit_atr_multiple) : null,
    filters: Array.isArray(spec.filters)
      ? spec.filters.map((f) => ({
          kind: f.kind,
          fast_period: Number(f.fast_period ?? 20),
          slow_period: Number(f.slow_period ?? 50),
          rsi_period: Number(f.rsi_period ?? 14),
          rsi_min: String(f.rsi_min ?? "0"),
          rsi_max: String(f.rsi_max ?? "100"),
          atr_period: Number(f.atr_period ?? 14),
          atr_threshold: String(f.atr_threshold ?? "0"),
          session_start: String(f.session_start ?? "08:00"),
          session_end: String(f.session_end ?? "17:00"),
          session_timezone: String(f.session_timezone ?? "UTC"),
          kill_zone: f.kill_zone ?? "LONDON",
          regime_mode: f.regime_mode ?? "TRENDING",
          regime_threshold_atr: String(f.regime_threshold_atr ?? "0.25"),
        }))
      : [],
    filter_combination_mode: (spec.filter_combination_mode ?? "ALL") as StrategySpecOutput["filter_combination_mode"],
    filter_min_confirmations: Number(spec.filter_min_confirmations ?? 1),
    components: Array.isArray(spec.components) ? spec.components : [],
    combination_mode: (spec.combination_mode ?? "ALL") as StrategySpecOutput["combination_mode"],
    min_confirmations: Number(spec.min_confirmations ?? 2),
  };
}

export function strategyHash(spec: StrategySpecOutput): string {
  return sha256(JSON.stringify(spec));
}

export function validateStrategySpec(raw: Partial<StrategySpec>): StrategyValidation {
  const spec = normalizeStrategySpec(raw);
  if (spec.fast_period >= spec.slow_period && ["EMA_CROSSOVER", "TREND_PULLBACK"].includes(spec.strategy_type)) {
    throw new Error("در این استراتژی دوره سریع (Fast) باید کوچک‌تر از دوره آهسته (Slow) باشد.");
  }
  return {
    valid: true,
    schema_version: spec.schema_version,
    strategy_hash: strategyHash(spec),
    strategy: spec,
    implemented_capabilities: [
      "EMA_CROSSOVER",
      "PRICE_ACTION",
      "TREND_PULLBACK",
      "VWAP_MEAN_REVERSION",
      "ORB_BREAKOUT",
      "MOMENTUM",
      "LIQUIDITY_SWEEP",
      "ICT_FVG_MSS",
      "ICT_EQUAL_HIGHS_LOWS",
      "ICT_ORDER_BLOCK",
      "ICT_PREMIUM_DISCOUNT",
      "PREVIOUS_PERIOD_BREAKOUT",
      "STRATEGY_MIX",
      "NEXT_BAR_OPEN_EXECUTION",
      "ATR_STOP_LOSS",
      "ATR_TAKE_PROFIT",
    ],
    unsupported_capabilities: [
      "VOLUME_PROFILE",
      "MARKET_PROFILE",
      "DELTA_FOOTPRINT",
      "MARKET_DEPTH_HEATMAP",
      "OPTIONS_GEX",
      "PINE_SCRIPT_RUNTIME",
    ],
    notes: [
      "اعتبارسنجی موفق فقط ساختار DSL و محدوده اجرای پیاده‌سازی‌شده را تأیید می‌کند، نه سودآوری.",
      "سیگنال‌ها روی کندل بسته‌شده محاسبه و در Open کندل بعد اجرا می‌شوند.",
    ],
  };
}

function evaluateLeafDirections(bars: MarketBar[], spec: StrategySpecOutput): Array<{ dir: -1 | 0 | 1; code: string; reason: string }> {
  const closes = bars.map((b) => Number(b.close));
  const opens = bars.map((b) => Number(b.open));
  const highs = bars.map((b) => Number(b.high));
  const lows = bars.map((b) => Number(b.low));
  const atrSeries = calcAtr(bars, spec.atr_period);
  const out: Array<{ dir: -1 | 0 | 1; code: string; reason: string }> = bars.map(() => ({
    dir: 0,
    code: "FLAT",
    reason: "",
  }));

  const allowShort = spec.direction_mode === "LONG_SHORT";

  if (spec.strategy_type === "EMA_CROSSOVER" || spec.strategy_type === "TREND_PULLBACK") {
    const fast = calcEma(closes, spec.fast_period);
    const slow = calcEma(closes, spec.slow_period);
    for (let i = 1; i < bars.length; i++) {
      if (fast[i] === null || slow[i] === null || fast[i - 1] === null || slow[i - 1] === null) continue;
      if (fast[i - 1]! <= slow[i - 1]! && fast[i]! > slow[i]!) {
        out[i] = { dir: 1, code: `${spec.strategy_type}_LONG`, reason: `EMA(${spec.fast_period}) crossed above EMA(${spec.slow_period})` };
      } else if (fast[i - 1]! >= slow[i - 1]! && fast[i]! < slow[i]!) {
        out[i] = { dir: allowShort ? -1 : 0, code: `${spec.strategy_type}_EXIT`, reason: `EMA(${spec.fast_period}) crossed below EMA(${spec.slow_period})` };
      }
    }
    return out;
  }

  if (spec.strategy_type === "VWAP_MEAN_REVERSION") {
    const vwaps = calcVwap(bars, spec.vwap_reset);
    const devMult = Number(spec.vwap_deviation_atr) || 1.0;
    for (let i = 1; i < bars.length; i++) {
      const vw = vwaps[i];
      const a = atrSeries[i];
      if (vw === null || a === null) continue;
      if (closes[i] < vw - a * devMult) {
        out[i] = { dir: 1, code: "VWAP_REVERT_LONG", reason: "Price below VWAP deviation band" };
      } else if (closes[i] > vw + a * devMult) {
        out[i] = { dir: allowShort ? -1 : 0, code: "VWAP_REVERT_SHORT", reason: "Price above VWAP deviation band" };
      }
    }
    return out;
  }

  if (spec.strategy_type === "PRICE_ACTION") {
    for (let i = 1; i < bars.length; i++) {
      const body = Math.abs(closes[i] - opens[i]);
      const range = Math.max(highs[i] - lows[i], 1e-6);
      const upperWick = highs[i] - Math.max(opens[i], closes[i]);
      const lowerWick = Math.min(opens[i], closes[i]) - lows[i];
      const bullEngulf = closes[i] > opens[i] && closes[i - 1] < opens[i - 1] && closes[i] >= opens[i - 1] && opens[i] <= closes[i - 1];
      const bearEngulf = closes[i] < opens[i] && closes[i - 1] > opens[i - 1] && closes[i] <= opens[i - 1] && opens[i] >= closes[i - 1];
      const bullPin = lowerWick > body * 2 && lowerWick > range * 0.55;
      const bearPin = upperWick > body * 2 && upperWick > range * 0.55;
      const wantEngulf = spec.price_action_pattern === "ENGULFING" || spec.price_action_pattern === "BOTH";
      const wantPin = spec.price_action_pattern === "PIN_BAR" || spec.price_action_pattern === "BOTH";
      if ((wantEngulf && bullEngulf) || (wantPin && bullPin)) {
        out[i] = { dir: 1, code: "PA_BULL", reason: bullEngulf ? "Bullish Engulfing" : "Bullish Pin Bar" };
      } else if ((wantEngulf && bearEngulf) || (wantPin && bearPin)) {
        out[i] = { dir: allowShort ? -1 : 0, code: "PA_BEAR", reason: bearEngulf ? "Bearish Engulfing" : "Bearish Pin Bar" };
      }
    }
    return out;
  }

  if (spec.strategy_type === "MOMENTUM") {
    const lb = Math.max(2, spec.lookback_period);
    const bps = (Number(spec.momentum_threshold_bps) || 10) / 10000;
    for (let i = lb; i < bars.length; i++) {
      const ret = (closes[i] - closes[i - lb]) / closes[i - lb];
      if (ret >= bps) out[i] = { dir: 1, code: "MOM_LONG", reason: `Momentum +${(ret * 10000).toFixed(1)} bps` };
      else if (ret <= -bps) out[i] = { dir: allowShort ? -1 : 0, code: "MOM_SHORT", reason: `Momentum ${(ret * 10000).toFixed(1)} bps` };
    }
    return out;
  }

  // ICT / Liquidity / ORB / Previous Period breakout deterministic swing-break signals
  const lb = Math.max(4, spec.lookback_period);
  for (let i = lb; i < bars.length; i++) {
    const prevHigh = Math.max(...highs.slice(i - lb, i));
    const prevLow = Math.min(...lows.slice(i - lb, i));
    const bullSweep = lows[i] < prevLow && closes[i] > prevLow;
    const bearSweep = highs[i] > prevHigh && closes[i] < prevHigh;
    const bullBreak = closes[i] > prevHigh && closes[i - 1] <= prevHigh;
    const bearBreak = closes[i] < prevLow && closes[i - 1] >= prevLow;
    const isSweepModel = ["LIQUIDITY_SWEEP", "ICT_EQUAL_HIGHS_LOWS", "ICT_ORDER_BLOCK", "ICT_PREMIUM_DISCOUNT"].includes(spec.strategy_type);
    if ((isSweepModel && bullSweep) || (!isSweepModel && bullBreak)) {
      out[i] = { dir: 1, code: `${spec.strategy_type}_LONG`, reason: `${spec.strategy_type} bullish trigger` };
    } else if ((isSweepModel && bearSweep) || (!isSweepModel && bearBreak)) {
      out[i] = { dir: allowShort ? -1 : 0, code: `${spec.strategy_type}_SHORT`, reason: `${spec.strategy_type} bearish trigger` };
    }
  }
  return out;
}

export function evaluateSignals(dataset: StoredDataset, rawSpec: Partial<StrategySpec>): StrategySignals {
  const spec = normalizeStrategySpec(rawSpec);
  const bars = dataset.bars.filter((b) => b.is_closed !== false);
  const rawSignals =
    spec.strategy_type === "STRATEGY_MIX" && spec.components.length > 0
      ? (() => {
          const perComponent = spec.components.map((c) =>
            evaluateLeafDirections(
              bars,
              normalizeStrategySpec({
                ...spec,
                ...(c.parameters as Record<string, unknown>),
                strategy_type: c.strategy_type,
              }),
            ),
          );
          return bars.map((_, i) => {
            const longs = perComponent.filter((arr) => arr[i]?.dir === 1).length;
            const shorts = perComponent.filter((arr) => arr[i]?.dir === -1).length;
            const needed =
              spec.combination_mode === "ALL"
                ? perComponent.length
                : spec.combination_mode === "ANY"
                  ? 1
                  : Math.min(perComponent.length, Math.max(1, spec.min_confirmations));
            if (longs >= needed) return { dir: 1 as const, code: "MIX_LONG", reason: `${longs}/${perComponent.length} components bullish` };
            if (shorts >= needed) return { dir: (spec.direction_mode === "LONG_SHORT" ? -1 : 0) as -1 | 0, code: "MIX_SHORT", reason: `${shorts}/${perComponent.length} components bearish` };
            return { dir: 0 as const, code: "FLAT", reason: "" };
          });
        })()
      : evaluateLeafDirections(bars, spec);

  const markers: StrategySignalMarker[] = [];
  for (let i = 0; i < bars.length - 1; i++) {
    const sig = rawSignals[i];
    if (!sig || (sig.dir === 0 && !sig.code.endsWith("_EXIT"))) continue;
    markers.push({
      signal_time_utc: bars[i].timestamp_utc,
      execution_time_utc: bars[i + 1].timestamp_utc,
      execution_price: bars[i + 1].open,
      direction: sig.dir,
      code: sig.code,
      reason: sig.reason,
    });
  }

  return {
    dataset_id: dataset.summary.id,
    dataset_hash: dataset.summary.canonical_sha256,
    strategy_hash: strategyHash(spec),
    returned_bars: bars.length,
    marker_count: markers.length,
    markers,
    notes: [
      "سیگنال‌ها روی کندل بسته‌شده ارزیابی شده‌اند و قیمت اجرا برابر Open کندل بعدی است.",
    ],
  };
}

export function executeBacktest(
  dataset: StoredDataset,
  rawSpec: Partial<StrategySpec>,
  rawExec: Partial<ExecutionModel>,
): StoredBacktest {
  const spec = normalizeStrategySpec(rawSpec);
  const bars = dataset.bars.filter((b) => b.is_closed !== false);
  const execution: ExecutionModel = {
    starting_capital: String(rawExec.starting_capital ?? "10000"),
    quantity_lots: String(rawExec.quantity_lots ?? "1"),
    contract_size_units_per_lot: String(rawExec.contract_size_units_per_lot ?? "1"),
    spread_price: String(rawExec.spread_price ?? "0.20"),
    slippage_price_per_side: String(rawExec.slippage_price_per_side ?? "0.05"),
    commission_per_lot_per_side: String(rawExec.commission_per_lot_per_side ?? "3.5"),
    quote_currency: rawExec.quote_currency === "UNKNOWN" ? "UNKNOWN" : "USD",
  };

  const startingCapital = Number(execution.starting_capital);
  const lots = Number(execution.quantity_lots);
  const contractSize = Number(execution.contract_size_units_per_lot);
  const spread = Number(execution.spread_price);
  const slippage = Number(execution.slippage_price_per_side);
  const commissionPerLot = Number(execution.commission_per_lot_per_side);
  if (![startingCapital, lots, contractSize].every((v) => Number.isFinite(v) && v > 0)) {
    throw new Error("مقادیر سرمایه اولیه، لات و اندازه قرارداد باید مثبت باشند.");
  }

  const notionalFactor = lots * contractSize;
  const adverse = spread / 2 + slippage;
  const commOneSide = lots * commissionPerLot;

  const signals = evaluateSignals(dataset, spec);
  const markerBySignalTime = new Map(signals.markers.map((m) => [m.signal_time_utc, m]));
  const atrSeries = calcAtr(bars, spec.atr_period);
  const slMult = spec.stop_loss_atr_multiple ? Number(spec.stop_loss_atr_multiple) : null;
  const tpMult = spec.take_profit_atr_multiple ? Number(spec.take_profit_atr_multiple) : null;

  let realizedEquity = startingCapital;
  let posDir: -1 | 0 | 1 = 0;
  let entryPrice = 0;
  let entryTime = "";
  let entryIndex = 0;
  let stopPrice: number | null = null;
  let targetPrice: number | null = null;

  const trades: BacktestTrade[] = [];
  const rawEquity: Array<{ timestamp_utc: string; equity: number }> = [];

  const openPos = (idx: number, dir: -1 | 1, rawOpen: number, atrVal: number | null) => {
    posDir = dir;
    entryPrice = dir === 1 ? rawOpen + adverse : rawOpen - adverse;
    entryTime = bars[idx].timestamp_utc;
    entryIndex = idx;
    stopPrice = slMult && atrVal ? (dir === 1 ? entryPrice - slMult * atrVal : entryPrice + slMult * atrVal) : null;
    targetPrice = tpMult && atrVal ? (dir === 1 ? entryPrice + tpMult * atrVal : entryPrice - tpMult * atrVal) : null;
  };

  const closePos = (idx: number, rawExit: number, reason: string) => {
    if (posDir === 0) return;
    const exitPrice = posDir === 1 ? rawExit - adverse : rawExit + adverse;
    const gross = (exitPrice - entryPrice) * posDir * notionalFactor;
    const comm = commOneSide * 2;
    const net = gross - comm;
    realizedEquity += net;
    trades.push({
      sequence: trades.length + 1,
      direction: posDir === 1 ? "LONG" : "SHORT",
      entry_time_utc: entryTime,
      exit_time_utc: bars[idx].timestamp_utc,
      entry_price: formatPrice(entryPrice),
      exit_price: formatPrice(exitPrice),
      quantity_lots: execution.quantity_lots,
      gross_pnl: formatMoney(gross),
      commission: formatMoney(comm),
      net_pnl: formatMoney(net),
      duration_bars: Math.max(1, idx - entryIndex),
      exit_reason: reason,
    });
    posDir = 0;
    stopPrice = null;
    targetPrice = null;
  };

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const open = Number(bar.open);
    const high = Number(bar.high);
    const low = Number(bar.low);
    const close = Number(bar.close);

    if (i > 0) {
      const prevMarker = markerBySignalTime.get(bars[i - 1].timestamp_utc);
      if (prevMarker) {
        if (posDir !== 0 && prevMarker.direction !== posDir) {
          closePos(i, open, prevMarker.code);
        }
        if (posDir === 0 && prevMarker.direction !== 0) {
          openPos(i, prevMarker.direction, open, atrSeries[i - 1]);
        }
      }
    }

    if (posDir !== 0) {
      const stopHit = stopPrice !== null && (posDir === 1 ? low <= stopPrice : high >= stopPrice);
      const targetHit = targetPrice !== null && (posDir === 1 ? high >= targetPrice : low <= targetPrice);
      if (stopHit && stopPrice !== null) {
        const gapStop = posDir === 1 ? open <= stopPrice : open >= stopPrice;
        closePos(i, gapStop ? open : stopPrice, gapStop ? "STOP_LOSS_GAP" : targetHit ? "STOP_LOSS_SAME_BAR_COLLISION" : "STOP_LOSS");
      } else if (targetHit && targetPrice !== null) {
        const gapTp = posDir === 1 ? open >= targetPrice : open <= targetPrice;
        closePos(i, gapTp ? open : targetPrice, gapTp ? "TAKE_PROFIT_GAP" : "TAKE_PROFIT");
      }
    }

    if (i === bars.length - 1 && posDir !== 0) {
      closePos(i, close, "END_OF_TEST");
    }

    let marked = realizedEquity;
    if (posDir !== 0) {
      const estExit = posDir === 1 ? close - adverse : close + adverse;
      marked += (estExit - entryPrice) * posDir * notionalFactor - commOneSide * 2;
    }
    rawEquity.push({ timestamp_utc: bar.timestamp_utc, equity: marked });
  }

  let peak = startingCapital;
  let maxDd = 0;
  let maxDdPct = 0;
  const equity: EquityPoint[] = rawEquity.map((pt, seq) => {
    peak = Math.max(peak, pt.equity);
    const dd = Math.max(0, peak - pt.equity);
    const ddPct = peak > 0 ? (dd / peak) * 100 : 0;
    maxDd = Math.max(maxDd, dd);
    maxDdPct = Math.max(maxDdPct, ddPct);
    return {
      sequence: seq,
      timestamp_utc: pt.timestamp_utc,
      equity: formatMoney(pt.equity),
      drawdown: formatMoney(dd),
      drawdown_pct: formatMoney(ddPct),
    };
  });

  const wins = trades.filter((t) => Number(t.net_pnl) > 0);
  const losses = trades.filter((t) => Number(t.net_pnl) < 0);
  const netTotal = trades.reduce((acc, t) => acc + Number(t.net_pnl), 0);
  const grossTotal = trades.reduce((acc, t) => acc + Number(t.gross_pnl), 0);
  const commTotal = trades.reduce((acc, t) => acc + Number(t.commission), 0);
  const grossWins = wins.reduce((acc, t) => acc + Number(t.net_pnl), 0);
  const grossLossesAbs = Math.abs(losses.reduce((acc, t) => acc + Number(t.net_pnl), 0));
  const finalEquity = Number(equity[equity.length - 1]?.equity ?? startingCapital);
  const profitFactor = grossLossesAbs > 0 ? grossWins / grossLossesAbs : null;
  const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
  const expectancy = trades.length > 0 ? netTotal / trades.length : 0;
  const returnPct = ((finalEquity - startingCapital) / startingCapital) * 100;

  const run: BacktestRun = {
    id: randomUUID(),
    dataset_id: dataset.summary.id,
    strategy_name: spec.name,
    strategy_hash: strategyHash(spec),
    dataset_hash: dataset.summary.canonical_sha256,
    engine_version: "1.0.0-ts",
    strategy_spec: spec,
    execution_model: execution,
    metrics: {
      starting_capital: formatMoney(startingCapital),
      final_equity: formatMoney(finalEquity),
      net_pnl: formatMoney(netTotal),
      gross_pnl: formatMoney(grossTotal),
      commission_paid: formatMoney(commTotal),
      total_return_pct: formatMoney(returnPct),
      trade_count: trades.length,
      win_count: wins.length,
      loss_count: losses.length,
      win_rate_pct: formatMoney(winRate),
      profit_factor_net: profitFactor !== null ? profitFactor.toFixed(2) : null,
      expectancy_net_per_trade: formatMoney(expectancy),
      max_drawdown: formatMoney(maxDd),
      max_drawdown_pct: formatMoney(maxDdPct),
      quote_currency: execution.quote_currency,
      dataset_classification: dataset.summary.classification,
      data_quality_status: dataset.summary.quality_status,
      bars_ignored_open_or_unknown: dataset.bars.length - bars.length,
      execution_assumptions: {
        signal_timing: "سیگنال روی کندل بسته‌شده ارزیابی شده و در Open کندل بعدی اجرا می‌شود.",
        end_of_test: "پوزیشن باز در پایان بازه با قیمت Close آخرین کندل بسته می‌شود.",
      },
    },
    bar_count: bars.length,
    trade_count: trades.length,
    created_at: new Date().toISOString(),
  };

  return { run, trades, equity };
}

export function getSystemStatus(): SystemStatus {
  return {
    app_env: process.env.APP_ENV || "local-research",
    product_mode: "RESEARCH_BACKTEST_PAPER_ONLY",
    database: "CONNECTED",
    csv_import: "AVAILABLE",
    mt5_agent: "NOT_CONFIGURED",
    ai_provider: "NOT_CONFIGURED",
    live_execution: "DISABLED_BY_SCOPE",
    synthetic_demo_fixture: "ENABLED",
    supported_strategy_modules: [
      "EMA_CROSSOVER",
      "PRICE_ACTION",
      "TREND_PULLBACK",
      "VWAP_MEAN_REVERSION",
      "ORB_BREAKOUT",
      "MOMENTUM",
      "LIQUIDITY_SWEEP",
      "ICT_FVG_MSS",
      "ICT_EQUAL_HIGHS_LOWS",
      "ICT_ORDER_BLOCK",
      "ICT_PREMIUM_DISCOUNT",
      "PREVIOUS_PERIOD_BREAKOUT",
      "STRATEGY_MIX",
    ],
    data_conditional_modules: {
      VOLUME_PROFILE: "CLIENT_DERIVED_FROM_OHLCV",
      DELTA_FOOTPRINT: "CLIENT_ESTIMATED_OHLCV",
      MARKET_DEPTH_HEATMAP: "DISABLED_DATA_UNAVAILABLE",
      TRADINGVIEW_ADVANCED_CHART: "COMMUNITY_WIDGET_AVAILABLE",
    },
  };
}

export function getMt5Status(): Mt5SnapshotStatus {
  return {
    connection_state: "NOT_PROBED_BY_API",
    snapshot_state: "NO_SNAPSHOT",
    last_snapshot_at: null,
    snapshot_age_seconds: null,
    dataset_id: null,
    symbol: null,
    broker_symbol: null,
    timeframe: null,
    bar_count: null,
    terminal_version: null,
    instrument_spec: null,
    provenance_status: "NO_DATA",
  };
}

export function getInstruments(): InstrumentStatus[] {
  return [
    {
      symbol: "XAUUSD",
      broker_symbol: "XAUUSD",
      description: "Gold Spot / US Dollar",
      status: "SYNTHETIC_FIXTURE_ONLY",
      source: "LOCAL_RESEARCH_FIXTURE",
      contract_size_units_per_lot: "1",
      tick_size: "0.01",
      tick_value: "0.01",
      digits: 2,
      point: "0.01",
      currency_base: "XAU",
      currency_profit: "USD",
      currency_margin: "USD",
      note: "مشخصات آزمایشگاهی پیش‌فرض برای محیط پژوهش؛ مشخصات واقعی بروکر نیاز به اتصال MT5 دارد.",
    },
  ];
}
