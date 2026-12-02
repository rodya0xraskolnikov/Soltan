"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { MarketChart, type ChartDrawingAction, type ChartEventMarker } from "@/components/MarketChart";
import { TerminalIcon, type TerminalIconName } from "./TerminalIcon";
import type { Dataset, IndicatorSeries, MarketBar } from "@/lib/types";
import { average, calculateATR, classifyLastCandle, detectConfirmedSwings, normalizePriceShape, scanHistoricalPriceShapes, toPriceActionCandles, type PriceActionCandle as Candle, type PriceActionDirection as Direction } from "@/lib/price-action-engine";

type Props = {
  datasets: Dataset[];
  dataset: Dataset | null;
  bars: MarketBar[];
  volumeSource: "real_volume" | "tick_volume" | null;
  isLoadingBars: boolean;
  isReadOnly: boolean;
  onSelectDataset: (id: string) => void;
  onSelectTimeframe: (timeframe: string) => void;
  onGoDashboard: () => void;
  storageScope?: string | null;
};

type BuilderMethod = "drawn" | "rule_based" | "example_based";
type SavedPatternVersion = {
  version: number;
  updatedAt: string;
  category: string;
  direction: Direction;
  timeframe: string;
  method: BuilderMethod;
  template: number[] | null;
  minSimilarity: number;
  notes: string;
};
type SavedPattern = {
  id: string;
  name: string;
  category: string;
  direction: Direction;
  timeframe: string;
  method: BuilderMethod;
  version: number;
  createdAt: string;
  updatedAt: string;
  template: number[] | null;
  minSimilarity: number;
  notes: string;
  history: SavedPatternVersion[];
  sourceDatasetId?: string;
  sourceStartTime?: string;
  sourceEndTime?: string;
};

const STORAGE_KEY = "quantumtrade.price-action.patterns.v2";
const LEGACY_STORAGE_KEY = "quantumtrade.price-action.patterns.v1";
const NAV_ITEMS = [
  ["overview", "نمای کلی"], ["structure", "ساختار بازار"], ["trend", "روند و محدوده"],
  ["levels", "حمایت و مقاومت"], ["candles", "الگوهای کندلی"], ["charts", "الگوهای نموداری"],
  ["breakouts", "شکست و بازآزمایی"], ["library", "کتابخانه الگوها"], ["builder", "سازنده الگو"],
  ["matching", "تطبیق الگو"], ["statistics", "آمار و اعتبارسنجی"],
] as const;

const PATTERN_CATALOG: Array<{ name: string; category: string; direction: Direction }> = [
  ...[
    ["دوجی", "خنثی"], ["دوجی سنجاقک", "صعودی"], ["دوجی سنگ‌قبر", "نزولی"], ["چکش", "صعودی"], ["مرد آویزان", "نزولی"],
    ["چکش معکوس", "صعودی"], ["ستاره ثاقب", "نزولی"], ["ماروبوزو", "خنثی"], ["اسپینینگ‌تاپ", "خنثی"],
    ["پوشای صعودی", "صعودی"], ["پوشای نزولی", "نزولی"], ["هارامی صعودی", "صعودی"], ["هارامی نزولی", "نزولی"],
    ["خط نفوذی", "صعودی"], ["ابر سیاه", "نزولی"], ["سقف موچین", "نزولی"], ["کف موچین", "صعودی"],
    ["ستاره صبحگاهی", "صعودی"], ["ستاره شامگاهی", "نزولی"], ["سه سرباز سفید", "صعودی"], ["سه کلاغ سیاه", "نزولی"],
    ["سه روش صعودی", "صعودی"], ["سه روش نزولی", "نزولی"], ["کیکینگ صعودی", "صعودی"], ["کیکینگ نزولی", "نزولی"],
  ].map(([name, direction]) => ({ name, category: "کندلی", direction: direction === "صعودی" ? "bullish" as const : direction === "نزولی" ? "bearish" as const : "neutral" as const })),
  ...[
    ["سقف دوقلو", "بازگشتی", "bearish"], ["کف دوقلو", "بازگشتی", "bullish"], ["سقف سه‌قلو", "بازگشتی", "bearish"], ["کف سه‌قلو", "بازگشتی", "bullish"],
    ["سر و شانه", "بازگشتی", "bearish"], ["سر و شانه معکوس", "بازگشتی", "bullish"], ["سقف گرد", "بازگشتی", "bearish"], ["کف گرد", "بازگشتی", "bullish"],
    ["بازگشت V شکل", "بازگشتی", "neutral"], ["الماس سقف", "بازگشتی", "bearish"], ["الماس کف", "بازگشتی", "bullish"],
    ["مثلث صعودی", "ادامه‌دهنده", "bullish"], ["مثلث نزولی", "ادامه‌دهنده", "bearish"], ["مثلث متقارن", "ادامه‌دهنده", "neutral"],
    ["پرچم صعودی", "ادامه‌دهنده", "bullish"], ["پرچم نزولی", "ادامه‌دهنده", "bearish"], ["پرچم سه‌گوش صعودی", "ادامه‌دهنده", "bullish"], ["پرچم سه‌گوش نزولی", "ادامه‌دهنده", "bearish"],
    ["مستطیل معاملاتی", "رنج", "neutral"], ["کنج صعودی", "هندسی", "bearish"], ["کنج نزولی", "هندسی", "bullish"],
    ["فنجان و دسته", "ادامه‌دهنده", "bullish"], ["فنجان و دسته معکوس", "ادامه‌دهنده", "bearish"], ["الگوی مگافون", "هندسی", "neutral"],
    ["پهن‌شونده", "هندسی", "neutral"], ["موج ولف", "هندسی", "neutral"], ["AB=CD", "هندسی", "neutral"], ["سه حرکت", "هندسی", "neutral"],
    ["حرکت اندازه‌گیری‌شده", "هندسی", "neutral"], ["کانال صعودی", "روند", "bullish"], ["کانال نزولی", "روند", "bearish"],
    ["اسپایک و کانال", "روند", "neutral"], ["شکست و بازآزمایی", "شکست", "neutral"], ["شکست ناموفق", "شکست", "neutral"],
    ["اسپرینگ", "رفتار بازار", "bullish"], ["آپ‌تراست", "رفتار بازار", "bearish"], ["H1 / H2", "ال بروکس", "bullish"], ["L1 / L2", "ال بروکس", "bearish"],
  ].map(([name, category, direction]) => ({ name, category, direction: direction as Direction })),
];

const fmt = (value: number | null | undefined, digits = 2) => value === null || value === undefined || !Number.isFinite(value) ? "—" : new Intl.NumberFormat("fa-IR", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);

function buildIndicatorSeries(candles: Candle[], selected: string[], levels: { support: number | null; resistance: number | null }): IndicatorSeries[] {
  if (candles.length < 2 || selected.length === 0) return [];
  const closes = candles.map((candle) => candle.close);
  const make = (name: string, label: string, kind: IndicatorSeries["kind"], values: Array<number | null>) => ({
    name, label, kind,
    values: candles.flatMap((candle, index) => values[index] === null || !Number.isFinite(values[index] as number) ? [] : [{ timestamp_utc: candle.time, value: values[index] }]),
  });
  const sma = (period: number) => closes.map((_, index) => index + 1 < period ? null : average(closes.slice(index + 1 - period, index + 1)));
  const ema = (period: number) => {
    const output: Array<number | null> = [];
    const alpha = 2 / (period + 1);
    let previous: number | null = null;
    closes.forEach((close, index) => {
      if (index + 1 < period) output.push(null);
      else if (previous === null) {
        previous = average(closes.slice(index + 1 - period, index + 1));
        output.push(previous);
      } else {
        previous = close * alpha + previous * (1 - alpha);
        output.push(previous);
      }
    });
    return output;
  };
  const series: IndicatorSeries[] = [];
  if (selected.includes("PA_RESISTANCE") && levels.resistance !== null) series.push(make("PA_RESISTANCE", "Swing resistance", "overlay", candles.map(() => levels.resistance)));
  if (selected.includes("PA_SUPPORT") && levels.support !== null) series.push(make("PA_SUPPORT", "Swing support", "overlay", candles.map(() => levels.support)));
  if (selected.includes("EMA_9")) series.push(make("EMA_9", "EMA 9", "overlay", ema(9)));
  if (selected.includes("EMA_21")) series.push(make("EMA_21", "EMA 21", "overlay", ema(21)));
  if (selected.includes("SMA_50")) series.push(make("SMA_50", "SMA 50", "overlay", sma(50)));
  if (selected.includes("RSI_14")) {
    const values: Array<number | null> = [];
    for (let index = 0; index < closes.length; index += 1) {
      if (index < 14) { values.push(null); continue; }
      let gains = 0; let losses = 0;
      for (let cursor = index - 13; cursor <= index; cursor += 1) {
        const delta = closes[cursor] - closes[cursor - 1];
        if (delta > 0) gains += delta; else losses -= delta;
      }
      values.push(losses === 0 ? (gains === 0 ? 50 : 100) : 100 - (100 / (1 + gains / losses)));
    }
    series.push(make("RSI_14", "RSI 14", "oscillator", values));
  }
  if (selected.includes("ATR_14")) {
    const values: Array<number | null> = candles.map((candle, index) => {
      if (index < 14) return null;
      const window = candles.slice(index - 13, index + 1);
      return average(window.map((item, offset) => {
        const previous = candles[index - 14 + offset];
        return Math.max(item.high - item.low, Math.abs(item.high - previous.close), Math.abs(item.low - previous.close));
      }));
    });
    series.push(make("ATR_14", "ATR 14", "oscillator", values));
  }
  if (selected.some((name) => name.startsWith("BB_"))) {
    const middle = sma(20);
    const upper = closes.map((_, index) => {
      if (index < 19) return null;
      const window = closes.slice(index - 19, index + 1); const mean = average(window);
      return mean + 2 * Math.sqrt(average(window.map((value) => (value - mean) ** 2)));
    });
    const lower = closes.map((_, index) => {
      if (index < 19) return null;
      const window = closes.slice(index - 19, index + 1); const mean = average(window);
      return mean - 2 * Math.sqrt(average(window.map((value) => (value - mean) ** 2)));
    });
    if (selected.includes("BB_UPPER_20_2")) series.push(make("BB_UPPER_20_2", "BB Upper", "overlay", upper));
    if (selected.includes("BB_MIDDLE_20_2")) series.push(make("BB_MIDDLE_20_2", "BB Middle", "overlay", middle));
    if (selected.includes("BB_LOWER_20_2")) series.push(make("BB_LOWER_20_2", "BB Lower", "overlay", lower));
  }
  if (selected.includes("VWAP")) {
    let cumulativeVolume = 0; let cumulativePriceVolume = 0;
    const values = candles.map((candle) => {
      const volume = Math.max(0, candle.volume);
      if (volume <= 0) return null;
      const typical = (candle.high + candle.low + candle.close) / 3;
      cumulativeVolume += volume; cumulativePriceVolume += typical * volume;
      return cumulativePriceVolume / cumulativeVolume;
    });
    series.push(make("VWAP", "VWAP · بازه بارگذاری‌شده", "overlay", values));
  }
  return series;
}

function readStoredPatterns(storageScope?: string | null): SavedPattern[] {
  try {
    const scopedKey = storageScope ? `${STORAGE_KEY}.${encodeURIComponent(storageScope)}` : STORAGE_KEY;
    const value = window.localStorage.getItem(scopedKey)
      ?? (storageScope ? null : window.localStorage.getItem(LEGACY_STORAGE_KEY));
    if (!value) return [];
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): SavedPattern[] => {
      if (!item || typeof item !== "object") return [];
      const candidate = item as Partial<SavedPattern>;
      if (typeof candidate.id !== "string" || typeof candidate.name !== "string" || typeof candidate.version !== "number") return [];
      if (!candidate.name.trim() || !["bullish", "bearish", "neutral"].includes(candidate.direction ?? "")) return [];
      const now = new Date().toISOString();
      const method: BuilderMethod = candidate.method === "drawn" || candidate.method === "example_based" ? candidate.method : "rule_based";
      const version = Number.isInteger(candidate.version) && candidate.version > 0 ? candidate.version : 1;
      const rawSimilarity = Number(candidate.minSimilarity ?? 78);
      const minSimilarity = Number.isFinite(rawSimilarity) ? Math.max(50, Math.min(99, rawSimilarity)) : 78;
      const validTemplate = Array.isArray(candidate.template)
        ? candidate.template.filter((value): value is number => typeof value === "number" && Number.isFinite(value)).slice(0, 300)
        : null;
      const history = Array.isArray(candidate.history) ? candidate.history.flatMap((entry): SavedPatternVersion[] => {
        if (!entry || typeof entry !== "object") return [];
        const item = entry as Partial<SavedPatternVersion>;
        if (typeof item.version !== "number" || !Number.isInteger(item.version) || item.version < 1 || !["bullish", "bearish", "neutral"].includes(item.direction ?? "")) return [];
        const entryMethod: BuilderMethod = item.method === "drawn" || item.method === "example_based" ? item.method : "rule_based";
        const entrySimilarity = Number(item.minSimilarity ?? 78);
        const entryDate = typeof item.updatedAt === "string" && Number.isFinite(Date.parse(item.updatedAt)) ? item.updatedAt : now;
        return [{
          version: item.version,
          updatedAt: entryDate,
          category: typeof item.category === "string" ? item.category.slice(0, 80) : "سفارشی",
          direction: item.direction as Direction,
          timeframe: typeof item.timeframe === "string" ? item.timeframe.slice(0, 16) : "—",
          method: entryMethod,
          template: Array.isArray(item.template) ? item.template.filter((value): value is number => typeof value === "number" && Number.isFinite(value)).slice(0, 300) : null,
          minSimilarity: Number.isFinite(entrySimilarity) ? Math.max(50, Math.min(99, entrySimilarity)) : 78,
          notes: typeof item.notes === "string" ? item.notes.slice(0, 4000) : "",
        }];
      }).slice(-20) : [];
      return [{
        id: candidate.id.slice(0, 128), name: candidate.name.trim().slice(0, 100),
        category: typeof candidate.category === "string" ? candidate.category.slice(0, 80) : "سفارشی",
        direction: candidate.direction as Direction,
        timeframe: typeof candidate.timeframe === "string" ? candidate.timeframe.slice(0, 16) : "—",
        method, version,
        createdAt: typeof candidate.createdAt === "string" && Number.isFinite(Date.parse(candidate.createdAt)) ? candidate.createdAt : now,
        updatedAt: typeof candidate.updatedAt === "string" && Number.isFinite(Date.parse(candidate.updatedAt)) ? candidate.updatedAt : now,
        template: validTemplate, minSimilarity,
        notes: typeof candidate.notes === "string" ? candidate.notes.slice(0, 4000) : "",
        history,
        sourceDatasetId: typeof candidate.sourceDatasetId === "string" ? candidate.sourceDatasetId.slice(0, 128) : undefined,
        sourceStartTime: typeof candidate.sourceStartTime === "string" && Number.isFinite(Date.parse(candidate.sourceStartTime)) ? candidate.sourceStartTime : undefined,
        sourceEndTime: typeof candidate.sourceEndTime === "string" && Number.isFinite(Date.parse(candidate.sourceEndTime)) ? candidate.sourceEndTime : undefined,
      }];
    });
  } catch { return []; }
}

function TinySpark({ values, color = "#16DDB4" }: { values: number[]; color?: string }) {
  const gradientId = `pa-spark-fill-${useId().replace(/:/g, "")}`;
  const points = values.length > 1 ? values.map((value, index) => `${(index / (values.length - 1)) * 100},${34 - (value - Math.min(...values)) / (Math.max(...values) - Math.min(...values) || 1) * 28}`).join(" ") : "0,20 100,20";
  return <svg className="pa-spark" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28"/><stop offset="1" stopColor={color} stopOpacity="0"/></linearGradient></defs><polygon points={`0,38 ${points} 100,38`} fill={`url(#${gradientId})`}/><polyline points={points} fill="none" stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke"/></svg>;
}
function MetricCard({ title, icon, value, subtitle, tone, spark }: { title: string; icon: TerminalIconName; value: string; subtitle: string; tone: string; spark: number[] }) {
  return <article className={`pa-metric glass-card tone-${tone}`}><div className="pa-metric-icon"><TerminalIcon name={icon} size={23}/></div><div className="pa-metric-copy"><span>{title}</span><strong>{value}</strong><small>{subtitle}</small></div><TinySpark values={spark} color={tone === "red" ? "#FF5267" : tone === "purple" ? "#A855F7" : tone === "blue" ? "#22BCEB" : "#00D6A0"}/></article>;
}

export function PriceActionPage({ datasets, dataset, bars, volumeSource, isLoadingBars, isReadOnly, onSelectDataset, onSelectTimeframe, onGoDashboard, storageScope }: Props) {
  const [activeNav, setActiveNav] = useState<string>("overview");
  const [activePanelTab, setActivePanelTab] = useState<"tools" | "indicators" | "patterns" | "settings">("tools");
  const [patterns, setPatterns] = useState<SavedPattern[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderMethod, setBuilderMethod] = useState<BuilderMethod>("rule_based");
  const [patternName, setPatternName] = useState("");
  const [patternCategory, setPatternCategory] = useState("بازگشتی");
  const [patternDirection, setPatternDirection] = useState<Direction>("bullish");
  const [patternMinSimilarity, setPatternMinSimilarity] = useState(78);
  const [patternNotes, setPatternNotes] = useState("");
  const [patternLength, setPatternLength] = useState(24);
  const [swingRadius, setSwingRadius] = useState(3);
  const [minimumMatchScore, setMinimumMatchScore] = useState(78);
  const [selectedIndicators, setSelectedIndicators] = useState<string[]>(["EMA_9", "EMA_21", "PA_RESISTANCE", "PA_SUPPORT"]);
  const [showStructureMarkers, setShowStructureMarkers] = useState(true);
  const [chartHeight, setChartHeight] = useState(420);
  const [chartWidth, setChartWidth] = useState(100);
  const [drawingCommand, setDrawingCommand] = useState<{ action: ChartDrawingAction; sequence: number } | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("همه");
  const [patternQuery, setPatternQuery] = useState("");
  const [catalogPage, setCatalogPage] = useState(0);
  const [selectedPatternId, setSelectedPatternId] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  useEffect(() => { setPatterns(readStoredPatterns(storageScope)); }, [storageScope]);
  useEffect(() => { setCatalogPage(0); }, [selectedCategory, patternQuery]);
  const savePatterns = useCallback((next: SavedPattern[]) => {
    setPatterns(next);
    try {
      const scopedKey = storageScope ? `${STORAGE_KEY}.${encodeURIComponent(storageScope)}` : STORAGE_KEY;
      window.localStorage.setItem(scopedKey, JSON.stringify(next));
      setToast("الگو در فضای محلی حساب فعلی ذخیره شد.");
    }
    catch { setToast("ذخیره‌سازی در مرورگر در دسترس نیست؛ فضای ذخیره‌سازی را بررسی کنید."); }
  }, [storageScope]);

  const candles = useMemo(() => toPriceActionCandles(bars), [bars]);
  const last = candles[candles.length - 1];
  const swings = useMemo(() => detectConfirmedSwings(candles, swingRadius), [candles, swingRadius]);
  const currentAtr = useMemo(() => calculateATR(candles), [candles]);
  const closes = useMemo(() => candles.map((candle) => candle.close), [candles]);
  const last50 = closes.slice(-50);
  const trendDelta = last50.length > 1 ? last50[last50.length - 1] - last50[0] : null;
  const direction: Direction = trendDelta === null || !Number.isFinite(trendDelta) || Math.abs(trendDelta) < (currentAtr || 0) * 0.35 ? "neutral" : trendDelta > 0 ? "bullish" : "bearish";
  const latestHigh = [...swings].reverse().find((point) => point.type === "high");
  const latestLow = [...swings].reverse().find((point) => point.type === "low");
  const candlePattern = classifyLastCandle(candles);
  const averageRange = useMemo(() => average(candles.slice(-20).map((bar) => bar.high - bar.low)), [candles]);
  const dailyRange = useMemo(() => candles.length ? candles.slice(-24).reduce((range, bar) => ({ high: Math.max(range.high, bar.high), low: Math.min(range.low, bar.low) }), { high: -Infinity, low: Infinity }) : { high: NaN, low: NaN }, [candles]);
  const trendSpark = closes.slice(-28);
  const matches = useMemo(() => scanHistoricalPriceShapes(candles, patterns, dataset?.id, dataset?.timeframe).filter((match) => match.score >= minimumMatchScore), [candles, patterns, dataset?.id, dataset?.timeframe, minimumMatchScore]);
  const nearestSupport = latestLow?.price ?? null;
  const nearestResistance = latestHigh?.price ?? null;
  const chartIndicators = useMemo(() => buildIndicatorSeries(candles, selectedIndicators, { support: nearestSupport, resistance: nearestResistance }), [candles, selectedIndicators, nearestSupport, nearestResistance]);
  const structureEventMarkers = useMemo<ChartEventMarker[]>(() => showStructureMarkers ? swings.flatMap((swing) => {
    const confirmationCandle = candles[swing.confirmedIndex];
    if (!confirmationCandle) return [];
    const marker: ChartEventMarker = {
      time_utc: confirmationCandle.time,
      position: swing.type === "high" ? "aboveBar" : "belowBar",
      color: swing.type === "high" ? "#FFB547" : "#00D6A0",
      shape: "circle",
      text: swing.label,
    };
    return [marker];
  }) : [], [candles, swings, showStructureMarkers]);
  const dataReady = candles.length >= 10;

  const openBuilder = (method: BuilderMethod = "rule_based") => {
    if (isReadOnly) { setToast("دسترسی فقط‌خواندنی است؛ ساخت الگو غیرفعال است."); return; }
    setBuilderMethod(method); setPatternName(""); setPatternNotes(""); setBuilderOpen(true);
  };
  const savePattern = () => {
    const cleanName = patternName.trim();
    if (!cleanName) { setToast("نام الگو را وارد کنید."); return; }
    if (patternLength < 8 || patternLength > 300) { setToast("طول نمونه باید بین ۸ تا ۳۰۰ کندل باشد."); return; }
    if (builderMethod === "example_based" && candles.length < patternLength) { setToast("تعداد کندل‌های Dataset برای نمونه انتخابی کافی نیست."); return; }
    const now = new Date().toISOString();
    const previousPattern = patterns.find((pattern) => pattern.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase());
    const sampleCandles = builderMethod === "example_based" ? candles.slice(-patternLength) : [];
    const template = builderMethod === "example_based" ? normalizePriceShape(sampleCandles.map((bar) => bar.close)) : null;
    if (builderMethod === "example_based" && !template) { setToast("نمونه انتخاب‌شده برای استخراج شکل قیمت کافی نیست."); return; }
    const previousSnapshot: SavedPatternVersion | null = previousPattern ? {
      version: previousPattern.version, updatedAt: previousPattern.updatedAt, category: previousPattern.category,
      direction: previousPattern.direction, timeframe: previousPattern.timeframe, method: previousPattern.method,
      template: previousPattern.template, minSimilarity: previousPattern.minSimilarity, notes: previousPattern.notes,
    } : null;
    const nextPattern: SavedPattern = {
      id: previousPattern?.id ?? (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `pa-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`),
      name: cleanName, category: patternCategory, direction: patternDirection,
      timeframe: dataset?.timeframe ?? "—", method: builderMethod, version: (previousPattern?.version ?? 0) + 1,
      createdAt: previousPattern?.createdAt ?? now, updatedAt: now, template, minSimilarity: patternMinSimilarity, notes: patternNotes.trim(),
      history: previousSnapshot ? [...(previousPattern?.history ?? []), previousSnapshot] : [],
      sourceDatasetId: builderMethod === "example_based" ? dataset?.id : undefined,
      sourceStartTime: sampleCandles[0]?.time, sourceEndTime: sampleCandles[sampleCandles.length - 1]?.time,
    };
    const next = [nextPattern, ...patterns.filter((pattern) => pattern.id !== nextPattern.id)];
    savePatterns(next); setSelectedPatternId(nextPattern.id); setBuilderOpen(false);
  };
  const issueDrawing = (action: ChartDrawingAction) => setDrawingCommand((current) => ({ action, sequence: (current?.sequence ?? 0) + 1 }));
  const goToNav = (id: string) => {
    setActiveNav(id);
    if (id === "builder") { openBuilder(); return; }
    const targetMap: Record<string, string> = { overview: "pa-overview", structure: "pa-analytics", trend: "pa-analytics", levels: "pa-analytics", candles: "pa-pattern-library", charts: "pa-pattern-library", breakouts: "pa-analytics", library: "pa-pattern-library", matching: "pa-matching", statistics: "pa-statistics" };
    const target = document.getElementById(targetMap[id] ?? "pa-overview");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const filteredCatalog = PATTERN_CATALOG.filter((pattern) => (selectedCategory === "همه" || pattern.category === selectedCategory) && pattern.name.includes(patternQuery));
  const catalogPageSize = 12;
  const catalogPageCount = Math.max(1, Math.ceil(filteredCatalog.length / catalogPageSize));
  const visibleCatalog = filteredCatalog.slice(catalogPage * catalogPageSize, (catalogPage + 1) * catalogPageSize);
  const selectedSavedPattern = patterns.find((pattern) => pattern.id === selectedPatternId) ?? null;

  return (
    <section className="price-action-page" dir="rtl" aria-label="محیط تحلیل رفتار قیمت">
      <div className="pa-page-shell">
        <header className="pa-page-header glass-panel">
          <div className="pa-page-title"><button type="button" className="pa-icon-button" onClick={onGoDashboard} aria-label="بازگشت به داشبورد"><TerminalIcon name="dashboard" size={17}/></button><div><span className="pa-eyebrow">موتور هوشمند رفتار قیمت · XAUUSD</span><h1>تحلیل رفتار قیمت</h1></div><span className="pa-live-chip"><i/> تحلیل بر اساس Dataset</span></div>
          <div className="pa-header-actions"><span className="pa-dataset-label">{dataset?.name ?? "بدون Dataset انتخاب‌شده"}</span><span className="pa-header-instrument">{dataset?.symbol ?? "XAUUSD"} · {dataset?.timeframe ?? "—"}</span></div>
        </header>

        <nav className="pa-section-nav glass-panel" aria-label="ناوبری رفتار قیمت">
          <div className="pa-nav-scroll">{NAV_ITEMS.map(([id, label]) => <button key={id} type="button" className={activeNav === id ? "is-active" : ""} onClick={() => goToNav(id)}>{label}</button>)}</div>
          <button type="button" className="pa-nav-create" onClick={() => openBuilder()} disabled={isReadOnly}><TerminalIcon name="plus-circle" size={15}/> الگوی جدید</button>
        </nav>

        <div className="pa-overview-grid" id="pa-overview">
          <MetricCard title="جهت ساختار بازار" icon="analytics" value={direction === "bullish" ? "صعودی" : direction === "bearish" ? "نزولی" : "خنثی"} subtitle={`${swings.length.toLocaleString("fa-IR")} نقطه نوسان تأییدشده`} tone={direction === "bearish" ? "red" : "green"} spark={trendSpark}/>
          <MetricCard title="قدرت روند" icon="trend" value={trendDelta === null ? "—" : `${trendDelta >= 0 ? "+" : "−"}${fmt(Math.abs(trendDelta), 2)}`} subtitle={`تغییر ${last50.length} کندل اخیر · ATR ${fmt(currentAtr, 2)}`} tone="purple" spark={trendSpark}/>
          <MetricCard title="سطوح کلیدی" icon="layers" value={nearestResistance === null ? "—" : fmt(nearestResistance)} subtitle={`حمایت نزدیک: ${fmt(nearestSupport)}`} tone="blue" spark={closes.slice(-24)}/>
          <MetricCard title="نوسان بازار" icon="wave" value={fmt(currentAtr)} subtitle={`میانگین دامنه: ${fmt(averageRange)} · دامنه: ${fmt(dailyRange.high - dailyRange.low)}`} tone="amber" spark={candles.slice(-24).map((bar) => bar.high - bar.low)}/>
        </div>

        <div className="pa-main-workspace">
          <section className="pa-chart-column">
            <div className="pa-chart-toolbar glass-panel" dir="rtl">
              <div className="pa-chart-asset"><strong>{dataset?.symbol ?? "XAUUSD"}</strong><span>{dataset?.timeframe ?? "—"}</span></div>
              <label className="pa-select-label"><span>مجموعه‌داده</span><select value={dataset?.id ?? ""} onChange={(event) => onSelectDataset(event.target.value)} aria-label="انتخاب مجموعه‌داده"><option value="" disabled>انتخاب کنید</option>{datasets.filter((item) => item.symbol === (dataset?.symbol ?? "XAUUSD")).map((item) => <option key={item.id} value={item.id}>{item.symbol} · {item.timeframe} · {item.name}</option>)}</select></label>
              <div className="pa-timeframes">{["H1", "M15", "M1"].map((frame) => <button key={frame} type="button" className={dataset?.timeframe.toUpperCase() === frame ? "is-active" : ""} onClick={() => onSelectTimeframe(frame)}>{frame === "H1" ? "۱س" : frame === "M15" ? "۱۵د" : "۱د"}</button>)}</div>
              <div className="pa-drawing-tools" dir="ltr" aria-label="ابزارهای نمودار">
                {([ ["select", "crosshair", "انتخاب"], ["trendline", "trendline", "خط روند"], ["channel", "channels", "کانال"], ["fibonacci", "pitchfork", "فیبوناچی"], ["range", "rectangle", "محدوده"], ["annotation", "text", "یادداشت"], ["fit", "maximize", "نمایش کامل"], ["zoom-in", "zoom-in", "بزرگ‌نمایی"], ["zoom-out", "search", "کوچک‌نمایی"] ] as Array<[ChartDrawingAction, TerminalIconName, string]>).map(([action, icon, label]) => <button key={action} type="button" onClick={() => issueDrawing(action)} title={label} aria-label={label}><TerminalIcon name={icon} size={16}/></button>)}
              </div>
            </div>
            <div className="pa-chart-frame glass-panel" id="pa-main-chart">
              <div className="pa-chart-heading"><div><strong>نمودار قیمت و ساختار بازار</strong><span>{dataReady ? `${candles.length.toLocaleString("fa-IR")} کندل قابل‌تحلیل` : "داده کافی برای تحلیل وجود ندارد"} · محور و ابزارها LTR</span></div><div className="pa-chart-legend"><span><i className="bull"/> صعودی</span><span><i className="bear"/> نزولی</span><span><i className="swing"/> Swing تأییدشده</span></div></div>
              <div className="pa-chart-chart-area" dir="ltr" style={{ height: chartHeight }}>
                {isLoadingBars ? <div className="pa-chart-state">در حال دریافت داده‌های بازار…</div> : bars.length ? (
                  <div className="chart-shell pa-market-chart-shell" style={{ width: `${chartWidth}%`, height: "100%", minWidth: 320, maxWidth: "100%", marginInline: "auto" }}>
                    <MarketChart bars={bars} volumeSource={volumeSource} ariaLabel="نمودار کندلی رفتار قیمت" hasMoreHistory={false} isLoadingOlderHistory={false} onLoadOlderHistory={() => undefined} indicators={chartIndicators} signalMarkers={[]} trades={[]} eventMarkers={structureEventMarkers} height={chartHeight} widthPercent={chartWidth} onHeightChange={setChartHeight} onWidthChange={setChartWidth} drawingCommand={drawingCommand}/>
                  </div>
                ) : <div className="pa-chart-state"><TerminalIcon name="chart" size={28}/><strong>داده‌ای برای نمایش نمودار وجود ندارد</strong><span>یک Dataset معتبر انتخاب کنید.</span></div>}
              </div>
              <div className="pa-chart-footnote"><span>منبع حجم: {volumeSource === "real_volume" ? "حجم واقعی" : volumeSource === "tick_volume" ? "حجم تیک" : "در دسترس نیست"}</span><span>آخرین کندل: {last ? new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(last.time)) : "—"}</span><span>ابزار رسم در موتور نمودار موجود</span></div>
            </div>
          </section>

          <aside className="pa-intelligence-panel glass-panel">
            <div className="pa-panel-tabs">{([["tools", "ابزارها"], ["indicators", "اندیکاتورها"], ["patterns", "الگوها"], ["settings", "تنظیمات"]] as const).map(([key, label]) => <button type="button" key={key} className={activePanelTab === key ? "is-active" : ""} onClick={() => setActivePanelTab(key)}>{label}</button>)}</div>
            {activePanelTab === "tools" ? <div className="pa-panel-content">
              <div className="pa-panel-section"><div className="pa-section-heading"><strong>ساختار بازار</strong><span className="pa-status-dot"/></div><div className="pa-data-rows"><div><span>جهت</span><b className={direction}>{direction === "bullish" ? "صعودی" : direction === "bearish" ? "نزولی" : "خنثی"}</b></div><div><span>آخرین سقف نوسانی</span><b className="numeric-ltr">{fmt(latestHigh?.price)}</b></div><div><span>آخرین کف نوسانی</span><b className="numeric-ltr">{fmt(latestLow?.price)}</b></div><div><span>الگوی کندل اخیر</span><b>{candlePattern}</b></div><div><span>دامنه واقعی میانگین</span><b className="numeric-ltr">{fmt(currentAtr)}</b></div></div></div>
              <div className="pa-panel-section"><div className="pa-section-heading"><strong>نمایش روی نمودار</strong><small>کنترل واقعی Overlayها</small></div><label className="pa-layer-toggle"><span>برچسب Swingهای تأییدشده</span><input type="checkbox" checked={showStructureMarkers} onChange={(event) => setShowStructureMarkers(event.target.checked)}/><i/></label><label className="pa-layer-toggle"><span>آخرین حمایت نوسانی</span><input type="checkbox" checked={selectedIndicators.includes("PA_SUPPORT")} disabled={!nearestSupport} onChange={(event) => setSelectedIndicators((current) => event.target.checked ? [...current, "PA_SUPPORT"] : current.filter((item) => item !== "PA_SUPPORT"))}/><i/></label><label className="pa-layer-toggle"><span>آخرین مقاومت نوسانی</span><input type="checkbox" checked={selectedIndicators.includes("PA_RESISTANCE")} disabled={!nearestResistance} onChange={(event) => setSelectedIndicators((current) => event.target.checked ? [...current, "PA_RESISTANCE"] : current.filter((item) => item !== "PA_RESISTANCE"))}/><i/></label></div><div className="pa-panel-section"><div className="pa-section-heading"><strong>لایه‌های تحلیل موجود</strong><small>بر پایه داده فعلی</small></div><div className="pa-capability-list">{[["Swing High / Low", swings.length > 0], ["HH / HL / LH / LL", swings.some((item) => item.label.length > 1)], ["حمایت و مقاومت Pivot", Boolean(latestHigh && latestLow)], ["روند و محدوده", dataReady], ["شکست و بازآزمایی", false], ["الگوهای کندلی", candles.length > 1]].map(([label, available]) => <div className="pa-capability-row" key={String(label)}><span>{String(label)}</span><b className={available ? "is-ready" : "is-pending"}>{available ? "داده موجود" : "نیازمند موتور اختصاصی"}</b></div>)}</div></div>
              <div className="pa-panel-section"><div className="pa-section-heading"><strong>ابزار سریع</strong></div><button type="button" className="pa-secondary-button" onClick={() => openBuilder("drawn")}>ساخت الگو از روی نمودار <TerminalIcon name="pencil" size={14}/></button></div>
            </div> : null}
            {activePanelTab === "indicators" ? <div className="pa-panel-content"><div className="pa-panel-section"><div className="pa-section-heading"><strong>اندیکاتورهای تکنیکال</strong></div>{([ ["EMA_9", "میانگین متحرک نمایی ۹"], ["EMA_21", "میانگین متحرک نمایی ۲۱"], ["SMA_50", "میانگین متحرک ساده ۵۰"], ["RSI_14", "شاخص قدرت نسبی · ۱۴"], ["ATR_14", "دامنه واقعی میانگین · ۱۴"], ["BB_UPPER_20_2", "باند بالایی بولینگر"], ["BB_MIDDLE_20_2", "میانگین بولینگر"], ["BB_LOWER_20_2", "باند پایینی بولینگر"], ["VWAP", "قیمت میانگین موزون حجم"] ] as Array<[string, string]>).map(([key, label]) => <label className="pa-layer-toggle" key={key}><span>{label}</span><input type="checkbox" checked={selectedIndicators.includes(key)} disabled={key === "VWAP" && !volumeSource} onChange={(event) => setSelectedIndicators((current) => event.target.checked ? [...current, key] : current.filter((item) => item !== key))}/><i/></label>)}</div><div className="pa-data-note">اندیکاتورهای انتخاب‌شده مستقیماً روی نمودار اعمال می‌شوند. RSI و ATR در پنل مستقل نمودار قرار می‌گیرند. VWAP بر اساس حجم موجود در بازه بارگذاری‌شده محاسبه می‌شود.</div></div> : null}
            {activePanelTab === "patterns" ? <div className="pa-panel-content"><div className="pa-panel-section"><div className="pa-section-heading"><strong>الگوهای شناسایی‌شده</strong><span>{matches.length.toLocaleString("fa-IR")}</span></div>{matches.length ? matches.map((match) => <button key={match.pattern.id} type="button" className="pa-match-row" onClick={() => { setSelectedPatternId(match.pattern.id); setActiveNav("matching"); document.getElementById("pa-matching")?.scrollIntoView({ behavior: "smooth" }); }}><span>{match.pattern.name}</span><b>{fmt(match.score, 0)}٪</b></button>) : <div className="pa-empty-inline">برای تطبیق، یک الگوی نمونه‌محور ذخیره کنید.</div>}</div></div> : null}
            {activePanelTab === "settings" ? <div className="pa-panel-content"><div className="pa-panel-section"><div className="pa-section-heading"><strong>تنظیمات تحلیل</strong></div><label className="pa-field">شعاع تشخیص Swing<select value={swingRadius} onChange={(event) => setSwingRadius(Number(event.target.value))}><option value="2">۲ کندل</option><option value="3">۳ کندل</option><option value="4">۴ کندل</option><option value="5">۵ کندل</option></select></label><label className="pa-field">حداقل شباهت تطبیق<select value={minimumMatchScore} onChange={(event) => setMinimumMatchScore(Number(event.target.value))}><option value="65">۶۵٪</option><option value="70">۷۰٪</option><option value="78">۷۸٪</option><option value="85">۸۵٪</option><option value="90">۹۰٪</option></select></label><div className="pa-data-note">Swingها با تأخیر تأیید می‌شوند تا از نگاه به آینده جلوگیری شود. نتیجه، تحلیل Dataset است و سیگنال ورود محسوب نمی‌شود.</div></div></div> : null}
          </aside>
        </div>

        <section className="pa-analytics-grid" id="pa-analytics">
          <article className="pa-analytics-card glass-card"><div className="pa-card-title"><h2>ساختار بازار</h2><span>{swings.length.toLocaleString("fa-IR")} Swing</span></div><div className="pa-structure-sequence">{swings.slice(-6).map((swing, index) => <span key={`${swing.index}-${swing.type}`} className={swing.type === "high" ? "high" : "low"}><b>{swing.label}</b><small>{fmt(swing.price)}</small>{index < Math.min(5, swings.slice(-6).length - 1) ? <i/> : null}</span>)}</div><div className="pa-stat-pairs"><div><span>ساختار غالب</span><b className={direction}>{direction === "bullish" ? "سقف/کف بالاتر" : direction === "bearish" ? "سقف/کف پایین‌تر" : "ساختار خنثی"}</b></div><div><span>آخرین Swing High</span><b className="numeric-ltr">{fmt(latestHigh?.price)}</b></div><div><span>آخرین Swing Low</span><b className="numeric-ltr">{fmt(latestLow?.price)}</b></div></div></article>
          <article className="pa-analytics-card glass-card"><div className="pa-card-title"><h2>سطوح کلیدی</h2><span>بر پایه Pivotهای تأییدشده</span></div><div className="pa-level-list"><div><i className="resistance"/><span>مقاومت نزدیک</span><b className="numeric-ltr">{fmt(nearestResistance)}</b></div><div><i className="support"/><span>حمایت نزدیک</span><b className="numeric-ltr">{fmt(nearestSupport)}</b></div><div><i className="pivot"/><span>قیمت پایانی آخرین کندل</span><b className="numeric-ltr">{fmt(last?.close)}</b></div></div><div className="pa-data-note">سطوح روزانه/هفتگی تنها در صورت بارگذاری تاریخچه‌ی متناظر قابل محاسبه‌اند.</div></article>
          <article className="pa-analytics-card glass-card"><div className="pa-card-title"><h2>نوسان و دامنه</h2><span>۲۰ کندل اخیر</span></div><div className="pa-volatility-bars">{candles.slice(-16).map((bar, index) => <i key={`${bar.time}-${index}`} style={{ height: `${Math.max(8, (bar.high - bar.low) / (Math.max(...candles.slice(-16).map((item) => item.high - item.low)) || 1) * 72)}%` }} className={bar.close >= bar.open ? "bull" : "bear"}/>)}</div><div className="pa-stat-pairs"><div><span>ATR ۱۴</span><b>{fmt(currentAtr)}</b></div><div><span>میانگین دامنه</span><b>{fmt(averageRange)}</b></div><div><span>دامنه پنجره اخیر</span><b>{fmt(dailyRange.high - dailyRange.low)}</b></div></div></article>
          <article className="pa-analytics-card glass-card"><div className="pa-card-title"><h2>الگوهای اخیر</h2><span>کندل پایانی</span></div><div className="pa-recent-pattern"><span className="pa-pattern-icon"><TerminalIcon name="chart" size={19}/></span><div><strong>{candlePattern}</strong><small>{dataset?.timeframe ?? "—"} · صرفاً شکل کندل آخر</small></div></div><div className="pa-recent-pattern"><span className="pa-pattern-icon is-purple"><TerminalIcon name="layers" size={19}/></span><div><strong>{matches[0]?.pattern.name ?? "تطابق نمونه ثبت نشده"}</strong><small>{matches[0] ? `شباهت ساختاری ${fmt(matches[0].score, 0)}٪` : "برای شروع، نمونه‌ی تاریخی بسازید"}</small></div></div></article>
        </section>

        <section className="pa-bottom-grid">
          <article className="pa-library-panel glass-panel" id="pa-pattern-library"><div className="pa-section-header"><div><span className="pa-eyebrow">PATTERN CATALOG</span><h2>کتابخانه الگوها</h2></div><button className="pa-secondary-button" type="button" onClick={() => openBuilder()}>ایجاد الگوی اختصاصی <TerminalIcon name="plus-circle" size={14}/></button></div><div className="pa-library-controls"><input type="search" placeholder="جست‌وجوی الگو…" value={patternQuery} onChange={(event) => setPatternQuery(event.target.value)}/><select value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}><option>همه</option><option>کندلی</option><option>بازگشتی</option><option>ادامه‌دهنده</option><option>هندسی</option><option>رنج</option><option>روند</option><option>شکست</option><option>رفتار بازار</option><option>ال بروکس</option></select></div><div className="pa-pattern-grid">{visibleCatalog.map((pattern) => <button type="button" className="pa-pattern-card" key={pattern.name} onClick={() => { openBuilder("rule_based"); setPatternName(pattern.name); setPatternDirection(pattern.direction); setPatternCategory(pattern.category); }}><span className={`pa-pattern-glyph ${pattern.direction}`}><i/><i/><i/></span><strong>{pattern.name}</strong><small>{pattern.category} · {pattern.direction === "bullish" ? "صعودی" : pattern.direction === "bearish" ? "نزولی" : "خنثی"}</small><span className="pa-pattern-action">تعریف قواعد <TerminalIcon name="chevron" size={12}/></span></button>)}</div><div className="pa-catalog-pagination"><span>{filteredCatalog.length.toLocaleString("fa-IR")} الگو · صفحه { (catalogPage + 1).toLocaleString("fa-IR") } از {catalogPageCount.toLocaleString("fa-IR")}</span><div><button type="button" disabled={catalogPage === 0} onClick={() => setCatalogPage((page) => Math.max(0, page - 1))}>قبلی</button><button type="button" disabled={catalogPage + 1 >= catalogPageCount} onClick={() => setCatalogPage((page) => Math.min(catalogPageCount - 1, page + 1))}>بعدی</button></div></div><div className="pa-custom-patterns"><div className="pa-card-title"><h3>الگوهای اختصاصی ذخیره‌شده</h3><span>{patterns.length.toLocaleString("fa-IR")}</span></div>{patterns.length ? <div className="pa-saved-pattern-list">{patterns.map((pattern) => <div key={pattern.id} className={selectedPatternId === pattern.id ? "is-selected" : ""}><button type="button" onClick={() => setSelectedPatternId(pattern.id)}><strong>{pattern.name}</strong><small>نسخه {pattern.version} · {pattern.method === "example_based" ? "نمونه‌محور" : pattern.method === "drawn" ? "رسمی" : "قاعده‌محور"}</small></button><span>{pattern.template ? "قابل تطبیق" : "تعریف ذخیره‌شده"} · {pattern.history.length.toLocaleString("fa-IR")} نسخه قبلی</span><button type="button" aria-label={`حذف ${pattern.name}`} disabled={isReadOnly} onClick={() => savePatterns(patterns.filter((item) => item.id !== pattern.id))}>×</button></div>)}</div> : <div className="pa-empty-inline">هنوز الگوی اختصاصی ذخیره نشده است. می‌توانید با روش قاعده‌محور یا نمونه‌محور شروع کنید.</div>}{selectedSavedPattern ? <details className="pa-version-history"><summary>تاریخچه نسخه‌های «{selectedSavedPattern.name}» · نسخه جاری {selectedSavedPattern.version.toLocaleString("fa-IR")}</summary>{selectedSavedPattern.history.length ? <ol>{[...selectedSavedPattern.history].reverse().map((item) => <li key={`${selectedSavedPattern.id}-${item.version}`}><strong>نسخه {item.version.toLocaleString("fa-IR")}</strong><span>{new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.updatedAt))}</span><small>{item.method === "example_based" ? "نمونه‌محور" : item.method === "drawn" ? "رسمی" : "قاعده‌محور"} · حداقل شباهت {item.minSimilarity.toLocaleString("fa-IR")}٪</small></li>)}</ol> : <p>این اولین نسخه‌ی ذخیره‌شده‌ی این الگو است.</p>}</details> : null}</div></article>

          <article className="pa-matching-panel glass-panel" id="pa-matching"><div className="pa-section-header"><div><span className="pa-eyebrow">STRUCTURAL MATCHING</span><h2>موتور تطبیق الگو</h2></div><span className="pa-engine-chip">تحلیل محلی OHLC</span></div><div className="pa-matching-summary"><div><strong>{matches.length.toLocaleString("fa-IR")}</strong><span>تطبیق بالاتر از آستانه</span></div><div><strong>{patterns.filter((pattern) => pattern.template).length.toLocaleString("fa-IR")}</strong><span>الگوی نمونه‌محور</span></div></div>{matches.length ? <div className="pa-match-list">{matches.map((match) => <div className="pa-match-card" key={match.pattern.id}><div><strong>{match.pattern.name}</strong><small>{match.pattern.timeframe} · {new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short" }).format(new Date(match.matchedAt))}</small></div><b>{fmt(match.score, 0)}٪</b><div className="pa-match-meter"><i style={{ width: `${match.score}%` }}/></div><small>امتیاز شباهت ساختاری؛ نه احتمال موفقیت معامله</small></div>)}</div> : <div className="pa-empty-state"><TerminalIcon name="target" size={25}/><strong>هنوز تطبیق قابل گزارش وجود ندارد</strong><p>یک Pattern از روش نمونه‌محور ذخیره کنید. موتور، توالی نرمال‌شده قیمت را در پنجره‌های تاریخی Dataset مقایسه می‌کند.</p><button type="button" className="pa-primary-button" onClick={() => openBuilder("example_based")} disabled={isReadOnly}>ساخت الگوی نمونه‌محور</button></div>}<div className="pa-data-note">این نسخه روی تاریخچه‌ی Dataset فعلی اسکن می‌کند؛ تطبیق زنده از طریق WebSocket و الگوریتم Python هنوز در Backend پروژه موجود نیست.</div></article>
        </section>

        <section className="pa-statistics glass-panel" id="pa-statistics"><div className="pa-section-header"><div><span className="pa-eyebrow">VALIDATION WORKSPACE</span><h2>آمار و اعتبارسنجی الگوها</h2></div><span className="pa-engine-chip">بدون ادعای Win Rate</span></div><div className="pa-statistics-grid"><div><span>الگوهای اختصاصی</span><strong>{patterns.length.toLocaleString("fa-IR")}</strong></div><div><span>نمونه‌های قابل تطبیق</span><strong>{patterns.filter((pattern) => pattern.template).length.toLocaleString("fa-IR")}</strong></div><div><span>تطبیق‌های فعلی</span><strong>{matches.length.toLocaleString("fa-IR")}</strong></div><div><span>معاملات بک‌تست‌شده الگو</span><strong>—</strong></div><div><span>Win Rate / Expectancy</span><strong>—</strong></div></div><p className="pa-validation-note">آمار سودآوری، Profit Factor، Expectancy، MFE و MAE تا زمانی که بک‌تست اختصاصی با قواعد ورود/خروج، Spread، Commission، Slippage و داده‌ی Out-of-Sample متصل نشده باشد نمایش داده نمی‌شود. Similarity فقط شباهت شکل قیمت را اندازه می‌گیرد.</p></section>

        {toast ? <div className="pa-toast" role="status"><span>{toast}</span><button type="button" onClick={() => setToast("")} aria-label="بستن">×</button></div> : null}
      </div>

      {builderOpen ? <div className="pa-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setBuilderOpen(false); }}><section className="pa-builder-modal" role="dialog" aria-modal="true" aria-labelledby="pa-builder-title" dir="rtl"><header><div><span className="pa-eyebrow">PATTERN ENGINEERING</span><h2 id="pa-builder-title">سازنده الگوی اختصاصی</h2></div><button type="button" className="pa-icon-button" onClick={() => setBuilderOpen(false)} aria-label="بستن">×</button></header><div className="pa-builder-methods">{([["drawn", "رسم روی نمودار", "نقاط Swing و محدوده را با ابزارهای رسم مشخص کنید."], ["rule_based", "تعریف قواعد", "شرط‌های تشکیل، تأیید و ابطال را تعریف کنید."], ["example_based", "یادگیری از نمونه", "آخرین بازه‌ی قیمت Dataset به‌عنوان Template ذخیره می‌شود."]] as Array<[BuilderMethod, string, string]>).map(([method, label, description]) => <button type="button" key={method} className={builderMethod === method ? "is-active" : ""} onClick={() => setBuilderMethod(method)}><strong>{label}</strong><small>{description}</small></button>)}</div><div className="pa-builder-fields"><label>نام الگو<input value={patternName} onChange={(event) => setPatternName(event.target.value)} placeholder="مثلاً کف دوقلو اختصاصی" autoFocus/></label><label>گروه الگو<select value={patternCategory} onChange={(event) => setPatternCategory(event.target.value)}><option>بازگشتی</option><option>ادامه‌دهنده</option><option>کندلی</option><option>هندسی</option><option>رنج</option><option>روند</option><option>شکست</option><option>رفتار بازار</option><option>ال بروکس</option><option>سفارشی</option></select></label><label>جهت مورد انتظار<select value={patternDirection} onChange={(event) => setPatternDirection(event.target.value as Direction)}><option value="bullish">صعودی</option><option value="bearish">نزولی</option><option value="neutral">خنثی</option></select></label><label>حداقل شباهت<input type="number" min="50" max="99" value={patternMinSimilarity} onChange={(event) => setPatternMinSimilarity(Math.max(50, Math.min(99, Number(event.target.value) || 50)))}/></label>{builderMethod === "example_based" ? <label>طول نمونه بر حسب کندل<input type="number" min="8" max="300" value={patternLength} onChange={(event) => setPatternLength(Math.max(8, Math.min(300, Number(event.target.value) || 8)))}/></label> : null}<label className="pa-builder-notes">قواعد / توضیحات<textarea rows={3} value={patternNotes} onChange={(event) => setPatternNotes(event.target.value)} placeholder="شرط تشکیل، تأیید، حد ابطال و Context الگو را بنویسید…"/></label></div>{builderMethod === "drawn" ? <div className="pa-data-note">در این نسخه ابزارهای رسم روی نمودار در دسترس‌اند، اما تبدیل خودکار هندسه‌ی ترسیم‌شده به Rule و Version الگو هنوز به API اختصاصی نیاز دارد؛ برای تطبیق عددی از روش نمونه‌محور استفاده کنید.</div> : builderMethod === "rule_based" ? <div className="pa-data-note">تعریف قواعد و نسخه‌ی الگو ذخیره می‌شود. اجرای Rule Engine سفارشی برای هر شرط، مرحله‌ی Backend جداگانه می‌خواهد و در این نسخه به‌عنوان تطبیق خودکار گزارش نمی‌شود.</div> : <div className="pa-data-note">نمونه از {patternLength.toLocaleString("fa-IR")} کندل پایانی Dataset {dataset?.symbol ?? "—"} / {dataset?.timeframe ?? "—"} استخراج می‌شود. شکل قیمت نرمال می‌شود؛ نتیجه احتمال سود نیست.</div>}<footer><button type="button" className="pa-secondary-button" onClick={() => setBuilderOpen(false)}>انصراف</button><button type="button" className="pa-primary-button" onClick={savePattern} disabled={isReadOnly}>ذخیره نسخه الگو</button></footer></section></div> : null}
    </section>
  );
}
