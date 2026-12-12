import {
  alignedReturns,
  atrSeries,
  calculateMarketAnalytics,
  calculateValueArea,
  closedAnalysisBars,
  correlationStrengthLabel,
  ema,
  emaSeries,
  median,
  normalizeMarketBars,
  observedPricePrecision,
  pearsonCorrelation,
  type CandlePoint,
  type MarketAnalytics,
} from "@/lib/market-analysis";
import { analyzeICTBars, type ICTAnalysis } from "@/lib/ict-analysis";
import { detectConfirmedSwings, toPriceActionCandles, type PriceActionSwing } from "@/lib/price-action-engine";
import { buildTPOProfile, buildVolumeProfile, type TPOProfileResult, type VolumeProfileResult } from "@/lib/volume-profile-engine";
import type { ChartEventMarker, ChartPriceAlert } from "@/components/MarketChart";
import type { VolumeSourceKind } from "@/lib/terminal-analytics";
import type {
  BacktestRun,
  Dataset,
  IndicatorSeries,
  MarketBar,
  Mt5SnapshotStatus,
  StrategySignalMarker,
  SystemStatus,
} from "@/lib/types";

export type ProvenanceKind = "REAL" | "PROXY" | "ESTIMATED" | "SYNTHETIC" | "DISABLED_DATA_UNAVAILABLE";

export type RegimeCode =
  | "TREND_UP"
  | "TREND_DOWN"
  | "BREAKOUT"
  | "RANGE"
  | "HIGH_VOL"
  | "LOW_VOL"
  | "MEAN_REVERTING"
  | "UNCERTAIN";

export type MarketRegimeAssessment = {
  code: RegimeCode;
  titleFa: string;
  titleEn: string;
  tone: "green" | "red" | "cyan" | "gold" | "muted";
  supportingRules: string[];
  contradictions: string[];
  invalidationPrice: number | null;
  invalidationText: string;
  closedBarTimeUtc: string | null;
  sourceClass: ProvenanceKind;
};

export type KeyLevelCategory = "period" | "profile" | "structure" | "round";

export type KeyLevelEntry = {
  id: string;
  category: KeyLevelCategory;
  label: string;
  shortLabel: string;
  price: number;
  bandLow?: number;
  bandHigh?: number;
  sourceKind: ProvenanceKind;
  methodNote: string;
  timeframe: string;
  formedAtUtc: string | null;
  distanceAbs: number | null;
  distancePct: number | null;
  distanceAtr: number | null;
  status: "Active" | "Confirmed" | "Partially Mitigated" | "Reference";
  tone: "green" | "red" | "cyan" | "gold" | "muted";
};

export type CandlestickContextItem = {
  name: string;
  direction: "bullish" | "bearish" | "neutral";
  barTimeUtc: string;
  description: string;
};

export type KillZoneWindow = {
  id: string;
  label: string;
  nyWindow: string;
  utcWindow: string;
  isActive: boolean;
  kind: "session" | "killzone" | "silver-bullet";
};

export type SessionClockSnapshot = {
  referenceUtc: string;
  nyTimeLabel: string;
  londonTimeLabel: string;
  utcTimeLabel: string;
  nyOffsetLabel: string;
  londonOffsetLabel: string;
  windows: KillZoneWindow[];
};

export type StructureIctSynthesis = {
  ict: ICTAnalysis | null;
  swings: PriceActionSwing[];
  latestSwingHigh: PriceActionSwing | null;
  latestSwingLow: PriceActionSwing | null;
  patterns: CandlestickContextItem[];
  oteZone: { lower: number; upper: number; direction: "bullish" | "bearish" } | null;
  equilibriumPrice: number | null;
  priceInDiscount: boolean | null;
  sessionClock: SessionClockSnapshot | null;
};

export type DataQualityReport = {
  totalBars: number;
  closedBars: number;
  unclosedBars: number;
  unknownCloseBars: number;
  duplicateBars: number;
  invalidOhlcBars: number;
  gapCount: number;
  weekendGapCount: number;
  latestClosedUtc: string | null;
  latestBarAgeSeconds: number | null;
  isStale: boolean;
  expectedIntervalSeconds: number | null;
  volumeBasis: "REAL_VOLUME" | "TICK_VOLUME" | "UNAVAILABLE";
  volumeCoveragePct: number;
  classification: ProvenanceKind;
  providerCapabilities: Array<{
    endpoint: string;
    label: string;
    status: "WORKING" | "SYNTHETIC_ONLY" | "DISABLED_DATA_UNAVAILABLE" | "NOT_CONFIGURED";
    detail: string;
  }>;
};

export type MarketIntelligenceBrief = {
  verdictCode: "WAIT_NO_CONFIRMED_SETUP" | "BULLISH_CONTEXT_ALIGNED" | "BEARISH_CONTEXT_ALIGNED" | "DATA_INSUFFICIENT";
  verdictLabel: string;
  verdictSubtitle: string;
  measuredFacts: string[];
  calculatedContext: string[];
  researchHypotheses: string[];
  unavailableInfo: string[];
  rulesMet: string[];
  rulesNotMet: string[];
  invalidationSummary: string;
};

export type CapabilityStatus = "WORKING" | "DESIGNED_ONLY" | "DISABLED_DATA_UNAVAILABLE" | "BLOCKED";

export type CapabilityMatrixRow = {
  capability: string;
  status: CapabilityStatus;
  basis: ProvenanceKind;
  note: string;
};

export const TIMEFRAME_SECONDS: Record<string, number> = {
  M1: 60,
  M5: 300,
  M15: 900,
  M30: 1800,
  H1: 3600,
  H4: 14400,
  D1: 86400,
};

export function displayTimeframeLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const normalized = value.toUpperCase();
  const labels: Record<string, string> = {
    M1: "1M",
    M5: "5M",
    M15: "15M",
    M30: "30M",
    H1: "1H",
    H4: "4H",
    D1: "1D",
  };
  return labels[normalized] ?? value;
}

export function formatPriceValue(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatCompactValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}

export function formatUtcDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return `${date.toISOString().replace("T", " ").slice(0, 19)} UTC`;
}

function getZoneClockParts(date: Date, timeZone: string): { hour: number; minute: number; formatted: string; offsetName: string } {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZoneName: "shortOffset",
  });
  const parts = formatter.formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  const offsetName = parts.find((part) => part.type === "timeZoneName")?.value ?? timeZone;
  return {
    hour,
    minute,
    formatted: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    offsetName,
  };
}

function nyMinutesToUtcString(refDate: Date, nyMinutesOfDay: number): string {
  const nyParts = getZoneClockParts(refDate, "America/New_York");
  const currentNyMinutes = nyParts.hour * 60 + nyParts.minute;
  const targetDate = new Date(refDate.getTime() + (nyMinutesOfDay - currentNyMinutes) * 60_000);
  const utc = getZoneClockParts(targetDate, "UTC");
  return utc.formatted;
}

export function getDstAwareSessionClock(referenceIso: string | null | undefined): SessionClockSnapshot | null {
  if (!referenceIso) return null;
  const refDate = new Date(referenceIso);
  if (Number.isNaN(refDate.getTime())) return null;

  const utc = getZoneClockParts(refDate, "UTC");
  const ny = getZoneClockParts(refDate, "America/New_York");
  const london = getZoneClockParts(refDate, "Europe/London");
  const nyMinutes = ny.hour * 60 + ny.minute;

  const isInRange = (startMin: number, endMin: number) => {
    if (startMin <= endMin) return nyMinutes >= startMin && nyMinutes < endMin;
    return nyMinutes >= startMin || nyMinutes < endMin;
  };

  const specs: Array<{ id: string; label: string; startNyMin: number; endNyMin: number; kind: KillZoneWindow["kind"] }> = [
    { id: "asia", label: "سشن آسیا (Asian Range)", startNyMin: 20 * 60, endNyMin: 24 * 60, kind: "session" },
    { id: "london-kz", label: "کیل‌زون لندن (London Open KZ)", startNyMin: 2 * 60, endNyMin: 5 * 60, kind: "killzone" },
    { id: "london-sb", label: "سیلور بولت لندن", startNyMin: 3 * 60, endNyMin: 4 * 60, kind: "silver-bullet" },
    { id: "ny-am-kz", label: "کیل‌زون نیویورک AM", startNyMin: 7 * 60, endNyMin: 10 * 60, kind: "killzone" },
    { id: "ny-am-sb", label: "سیلور بولت نیویورک AM", startNyMin: 10 * 60, endNyMin: 11 * 60, kind: "silver-bullet" },
    { id: "london-close", label: "کلوز لندن (London Close KZ)", startNyMin: 10 * 60, endNyMin: 12 * 60, kind: "killzone" },
    { id: "ny-pm-sb", label: "سیلور بولت نیویورک PM", startNyMin: 14 * 60, endNyMin: 15 * 60, kind: "silver-bullet" },
  ];

  const fmtRange = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  return {
    referenceUtc: `${utc.formatted} UTC`,
    nyTimeLabel: `${ny.formatted} (${ny.offsetName})`,
    londonTimeLabel: `${london.formatted} (${london.offsetName})`,
    utcTimeLabel: `${utc.formatted} UTC`,
    nyOffsetLabel: ny.offsetName,
    londonOffsetLabel: london.offsetName,
    windows: specs.map((spec) => ({
      id: spec.id,
      label: spec.label,
      nyWindow: `${fmtRange(spec.startNyMin)}–${fmtRange(spec.endNyMin)} NY`,
      utcWindow: `${nyMinutesToUtcString(refDate, spec.startNyMin)}–${nyMinutesToUtcString(refDate, spec.endNyMin)} UTC`,
      isActive: isInRange(spec.startNyMin, spec.endNyMin),
      kind: spec.kind,
    })),
  };
}

export function assessDataQualityAndProvenance(params: {
  rawBars: MarketBar[];
  closedCandles: CandlePoint[];
  dataset: Dataset | null;
  volumeSource: VolumeSourceKind;
  systemStatus: SystemStatus | null;
  mt5Status: Mt5SnapshotStatus | null;
  nowMs?: number;
}): DataQualityReport {
  const { rawBars, closedCandles, dataset, volumeSource, systemStatus, mt5Status, nowMs = Date.now() } = params;
  const epochCounts = new Map<number, number>();
  let invalidOhlcBars = 0;

  for (const bar of rawBars) {
    const epoch = Date.parse(bar.timestamp_utc);
    const o = Number(bar.open);
    const h = Number(bar.high);
    const l = Number(bar.low);
    const c = Number(bar.close);
    if (!Number.isFinite(epoch) || ![o, h, l, c].every(Number.isFinite) || h < Math.max(o, l, c) || l > Math.min(o, h, c)) {
      invalidOhlcBars += 1;
      continue;
    }
    epochCounts.set(epoch, (epochCounts.get(epoch) ?? 0) + 1);
  }

  const duplicateBars = [...epochCounts.values()].reduce((sum, count) => sum + Math.max(0, count - 1), 0);
  const unclosedBars = rawBars.filter((bar) => bar.is_closed === false).length;
  const unknownCloseBars = rawBars.filter((bar) => bar.is_closed == null).length;

  const tfKey = dataset?.timeframe?.toUpperCase() ?? "";
  const expectedIntervalSeconds = TIMEFRAME_SECONDS[tfKey] ?? null;

  let gapCount = 0;
  let weekendGapCount = 0;
  if (expectedIntervalSeconds && closedCandles.length > 1) {
    const expectedMs = expectedIntervalSeconds * 1000;
    for (let i = 1; i < closedCandles.length; i += 1) {
      const delta = closedCandles[i].epoch - closedCandles[i - 1].epoch;
      if (delta > expectedMs * 1.5) {
        if (delta >= 44 * 3600 * 1000) weekendGapCount += 1;
        else gapCount += 1;
      }
    }
  }

  const latestClosed = closedCandles.at(-1) ?? null;
  const latestBarAgeSeconds = latestClosed ? Math.max(0, Math.round((nowMs - latestClosed.epoch) / 1000)) : null;
  const staleThreshold = expectedIntervalSeconds ? Math.max(expectedIntervalSeconds * 4, 900) : 3600;
  const isStale = latestBarAgeSeconds !== null && latestBarAgeSeconds > staleThreshold;

  const volumeCount = closedCandles.filter((c) => c.volume !== null && c.volume > 0).length;
  const volumeCoveragePct = closedCandles.length ? (volumeCount / closedCandles.length) * 100 : 0;

  const classification: ProvenanceKind = !dataset
    ? "DISABLED_DATA_UNAVAILABLE"
    : dataset.classification === "SYNTHETIC"
      ? "SYNTHETIC"
      : "REAL";

  const mt5Connected = mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE" && mt5Status.last_snapshot_at != null;

  return {
    totalBars: rawBars.length,
    closedBars: closedCandles.length,
    unclosedBars,
    unknownCloseBars,
    duplicateBars,
    invalidOhlcBars,
    gapCount,
    weekendGapCount,
    latestClosedUtc: latestClosed?.time ?? null,
    latestBarAgeSeconds,
    isStale,
    expectedIntervalSeconds,
    volumeBasis: volumeSource === "real_volume" ? "REAL_VOLUME" : volumeSource === "tick_volume" ? "TICK_VOLUME" : "UNAVAILABLE",
    volumeCoveragePct,
    classification,
    providerCapabilities: [
      {
        endpoint: "get_instruments",
        label: "مشخصات نماد (Instruments)",
        status: dataset?.classification === "SYNTHETIC" ? "SYNTHETIC_ONLY" : "WORKING",
        detail: mt5Connected ? "پروفایل بروکر از MT5 Agent" : "فیکسچر آزمایشگاهی XAUUSD (بدون اتصال بروکر زنده)",
      },
      {
        endpoint: "get_bars",
        label: "کندل‌های OHLCV تاریخی",
        status: closedCandles.length > 0 ? (dataset?.classification === "SYNTHETIC" ? "SYNTHETIC_ONLY" : "WORKING") : "DISABLED_DATA_UNAVAILABLE",
        detail: `${closedCandles.length} کندل بسته بارگذاری‌شده`,
      },
      {
        endpoint: "get_ticks",
        label: "تیک Bid/Ask دقیق",
        status: "DISABLED_DATA_UNAVAILABLE",
        detail: "خوراک تیک Bid/Ask متصل نیست؛ Footprint و Delta واقعی غیرفعال‌اند",
      },
      {
        endpoint: "get_quote",
        label: "نرخ لحظه‌ای (Live Quote)",
        status: mt5Connected ? "WORKING" : "NOT_CONFIGURED",
        detail: mt5Connected ? "جریان نرخ لحظه‌ای متصل" : "MT5 Read-Only Agent پیکربندی نشده است",
      },
      {
        endpoint: "get_market_depth",
        label: "عمق بازار (Level-2 DOM)",
        status: "DISABLED_DATA_UNAVAILABLE",
        detail: systemStatus?.data_conditional_modules?.MARKET_DEPTH_HEATMAP ?? "DISABLED_DATA_UNAVAILABLE",
      },
      {
        endpoint: "health_check",
        label: "سلامت سرویس پژوهشی",
        status: systemStatus ? "WORKING" : "NOT_CONFIGURED",
        detail: systemStatus ? `حالت ${systemStatus.product_mode}` : "پاسخ سلامت سرویس دریافت نشد",
      },
    ],
  };
}

export function detectMarketRegime(params: {
  candles: CandlePoint[];
  analytics: MarketAnalytics | null;
  swings: PriceActionSwing[];
  classification: ProvenanceKind;
}): MarketRegimeAssessment {
  const { candles, analytics, swings, classification } = params;
  if (!candles.length || !analytics || analytics.fast === null || analytics.slow === null || analytics.currentAtr === null) {
    return {
      code: "UNCERTAIN",
      titleFa: "داده ناکافی برای طبقه‌بندی رژیم",
      titleEn: "UNCERTAIN",
      tone: "muted",
      supportingRules: [],
      contradictions: ["حداقل ۲۱ کندل بسته‌شده با ATR و EMA معتبر در دسترس نیست."],
      invalidationPrice: null,
      invalidationText: "با تکمیل پنجره تاریخی کندل‌های بسته‌شده محاسبه می‌شود.",
      closedBarTimeUtc: candles.at(-1)?.time ?? null,
      sourceClass: classification === "SYNTHETIC" ? "SYNTHETIC" : "PROXY",
    };
  }

  const closes = candles.map((bar) => bar.close);
  const ema50 = ema(closes, 50);
  const latest = analytics.latest;
  const atr = analytics.currentAtr;
  const atrRatio = analytics.atrRatio ?? 1;
  const gap = Math.abs(analytics.fast - analytics.slow);

  const recent20 = candles.slice(-21, -1);
  const prior20High = recent20.length ? Math.max(...recent20.map((b) => b.high)) : latest.high;
  const prior20Low = recent20.length ? Math.min(...recent20.map((b) => b.low)) : latest.low;
  const brokeUp = recent20.length >= 10 && latest.close > prior20High;
  const brokeDown = recent20.length >= 10 && latest.close < prior20Low;

  const recentHighs = swings.filter((s) => s.type === "high").slice(-2);
  const recentLows = swings.filter((s) => s.type === "low").slice(-2);
  const bullishSwings = recentHighs.length === 2 && recentLows.length === 2 && recentHighs[1].price > recentHighs[0].price && recentLows[1].price > recentLows[0].price;
  const bearishSwings = recentHighs.length === 2 && recentLows.length === 2 && recentHighs[1].price < recentHighs[0].price && recentLows[1].price < recentLows[0].price;

  const supportingRules: string[] = [];
  const contradictions: string[] = [];

  if (analytics.fast > analytics.slow) supportingRules.push(`EMA 9 (${analytics.fast.toFixed(2)}) > EMA 21 (${analytics.slow.toFixed(2)})`);
  else if (analytics.fast < analytics.slow) supportingRules.push(`EMA 9 (${analytics.fast.toFixed(2)}) < EMA 21 (${analytics.slow.toFixed(2)})`);

  if (ema50 !== null) {
    if ((analytics.fast > analytics.slow && latest.close > ema50) || (analytics.fast < analytics.slow && latest.close < ema50)) {
      supportingRules.push(`قیمت پایانی هم‌جهت با EMA 50 (${ema50.toFixed(2)})`);
    } else {
      contradictions.push(`قیمت پایانی خلاف شیب EMA 50 (${ema50.toFixed(2)}) است`);
    }
  }

  if (bullishSwings) supportingRules.push("ساختار تاییدشده سوئینگ: HH + HL صعودی");
  if (bearishSwings) supportingRules.push("ساختار تاییدشده سوئینگ: LH + LL نزولی");
  if (!bullishSwings && !bearishSwings && swings.length >= 4) contradictions.push("ساختار سوئینگ‌های تاییدشده یکدست نیست");

  let code: RegimeCode = "RANGE";
  let titleFa = "رنج و تراکم (Range)";
  let tone: MarketRegimeAssessment["tone"] = "cyan";
  let invalidationPrice: number | null = analytics.slow;
  let invalidationText = `شکست قاطع خارج از مرز ${prior20Low.toFixed(2)} – ${prior20High.toFixed(2)}`;

  if (brokeUp || brokeDown) {
    code = "BREAKOUT";
    titleFa = brokeUp ? "شکست صعودی (Breakout Up)" : "شکست نزولی (Breakout Down)";
    tone = brokeUp ? "green" : "red";
    invalidationPrice = brokeUp ? prior20High : prior20Low;
    invalidationText = brokeUp
      ? `بسته‌شدن کندل زیر سطح شکست ${prior20High.toFixed(2)} سناریوی شکست را ابطال می‌کند.`
      : `بسته‌شدن کندل بالای سطح شکست ${prior20Low.toFixed(2)} سناریوی شکست را ابطال می‌کند.`;
    supportingRules.push(brokeUp ? `بسته‌شدن بالای سقف ۲۰ کندل اخیر (${prior20High.toFixed(2)})` : `بسته‌شدن زیر کف ۲۰ کندل اخیر (${prior20Low.toFixed(2)})`);
  } else if (atrRatio >= 1.35) {
    code = "HIGH_VOL";
    titleFa = "رژیم نوسان بالا (High Volatility)";
    tone = "gold";
    supportingRules.push(`نسبت ATR به میانه ۸۰ کندل = ${atrRatio.toFixed(2)}x (>= 1.35x)`);
    invalidationPrice = analytics.slow;
    invalidationText = `بازگشت نسبت نوسان زیر 1.15x همراه با تثبیت داخل رنج`;
  } else if (atrRatio <= 0.72) {
    code = "LOW_VOL";
    titleFa = "فشردگی نوسان (Low Volatility)";
    tone = "cyan";
    supportingRules.push(`نسبت ATR به میانه ۸۰ کندل = ${atrRatio.toFixed(2)}x (<= 0.72x)`);
    invalidationPrice = prior20High;
    invalidationText = `توسعه دامنه بیش از 1.2x ATR یا شکست سقف/کف ۲۰ کندل اخیر`;
  } else if (gap > atr * 0.14 && analytics.fast > analytics.slow && (!ema50 || latest.close >= ema50)) {
    code = "TREND_UP";
    titleFa = "روند صعودی قاعده‌مند (Trend Up)";
    tone = "green";
    invalidationPrice = recentLows.at(-1)?.price ?? analytics.slow;
    invalidationText = `از دست رفتن آخرین کف ساختار تاییدشده یا عبور قیمت و EMA 9 به زیر EMA 21 (${analytics.slow.toFixed(2)})`;
  } else if (gap > atr * 0.14 && analytics.fast < analytics.slow && (!ema50 || latest.close <= ema50)) {
    code = "TREND_DOWN";
    titleFa = "روند نزولی قاعده‌مند (Trend Down)";
    tone = "red";
    invalidationPrice = recentHighs.at(-1)?.price ?? analytics.slow;
    invalidationText = `عبور قیمت بالای آخرین سقف ساختار تاییدشده یا بازگشت EMA 9 بالای EMA 21 (${analytics.slow.toFixed(2)})`;
  } else if (gap <= atr * 0.08) {
    code = "RANGE";
    titleFa = "رنج و تعادل بدون روند غالب (Range)";
    tone = "cyan";
    supportingRules.push(`فاصله نرمال‌شده EMA 9/21 کمتر از 0.08 ATR است`);
  } else {
    code = "MEAN_REVERTING";
    titleFa = "بازگشت به میانگین / نوسان دوطرفه";
    tone = "gold";
    contradictions.push("واگرایی بین شیب کوتاه‌مدت EMA و ساختار میانی وجود دارد");
  }

  return {
    code,
    titleFa,
    titleEn: code,
    tone,
    supportingRules,
    contradictions,
    invalidationPrice,
    invalidationText,
    closedBarTimeUtc: latest.time,
    sourceClass: classification === "SYNTHETIC" ? "SYNTHETIC" : "PROXY",
  };
}

function isoWeekKey(date: Date): string {
  const temp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function buildStructureAndIctSummary(confirmedBars: MarketBar[]): StructureIctSynthesis {
  const ict = confirmedBars.length >= 10 ? analyzeICTBars(confirmedBars, "CURRENT") : null;
  const paCandles = toPriceActionCandles(confirmedBars);
  const swings = detectConfirmedSwings(paCandles, 3);
  const latestSwingHigh = swings.filter((s) => s.type === "high").at(-1) ?? null;
  const latestSwingLow = swings.filter((s) => s.type === "low").at(-1) ?? null;

  const patterns: CandlestickContextItem[] = [];
  if (paCandles.length >= 2) {
    const prev = paCandles[paCandles.length - 2];
    const curr = paCandles[paCandles.length - 1];
    const prevBody = Math.abs(prev.close - prev.open);
    const currBody = Math.abs(curr.close - curr.open);
    const currRange = curr.high - curr.low;
    const upperWick = curr.high - Math.max(curr.open, curr.close);
    const lowerWick = Math.min(curr.open, curr.close) - curr.low;

    if (prev.close < prev.open && curr.close > curr.open && curr.close >= prev.open && curr.open <= prev.close) {
      patterns.push({ name: "Bullish Engulfing", direction: "bullish", barTimeUtc: curr.time, description: "پوشش کامل بدنه کندل نزولی قبلی توسط کندل صعودی بسته" });
    } else if (prev.close > prev.open && curr.close < curr.open && curr.close <= prev.open && curr.open >= prev.close) {
      patterns.push({ name: "Bearish Engulfing", direction: "bearish", barTimeUtc: curr.time, description: "پوشش کامل بدنه کندل صعودی قبلی توسط کندل نزولی بسته" });
    }
    if (currRange > 0 && lowerWick >= currBody * 2 && upperWick <= currRange * 0.22) {
      patterns.push({ name: "Bullish Pin Bar", direction: "bullish", barTimeUtc: curr.time, description: "شدوی پایینی کشیده با رد قیمت از سطوح پایین" });
    } else if (currRange > 0 && upperWick >= currBody * 2 && lowerWick <= currRange * 0.22) {
      patterns.push({ name: "Bearish Pin Bar", direction: "bearish", barTimeUtc: curr.time, description: "شدوی بالایی کشیده با فشار عرضه در سقف کندل" });
    }
    if (curr.high <= prev.high && curr.low >= prev.low) {
      patterns.push({ name: "Inside Bar", direction: "neutral", barTimeUtc: curr.time, description: "محدوده‌سازی نوسان داخل سقف و کف کندل ماقبل" });
    } else if (curr.high > prev.high && curr.low < prev.low && prevBody > 0) {
      patterns.push({ name: "Outside Bar", direction: "neutral", barTimeUtc: curr.time, description: "پوشش کامل سقف و کف کندل قبلی" });
    }
  }

  let oteZone: StructureIctSynthesis["oteZone"] = null;
  let equilibriumPrice: number | null = null;
  let priceInDiscount: boolean | null = null;
  if (latestSwingHigh && latestSwingLow && latestSwingHigh.price > latestSwingLow.price) {
    const span = latestSwingHigh.price - latestSwingLow.price;
    equilibriumPrice = (latestSwingHigh.price + latestSwingLow.price) / 2;
    const latestClose = paCandles.at(-1)?.close ?? null;
    if (latestClose !== null) {
      priceInDiscount = latestClose <= equilibriumPrice;
    }
    const bullishImpulse = latestSwingHigh.index > latestSwingLow.index;
    oteZone = bullishImpulse
      ? { lower: latestSwingHigh.price - span * 0.786, upper: latestSwingHigh.price - span * 0.618, direction: "bullish" }
      : { lower: latestSwingLow.price + span * 0.618, upper: latestSwingLow.price + span * 0.786, direction: "bearish" };
  }

  return {
    ict,
    swings,
    latestSwingHigh,
    latestSwingLow,
    patterns,
    oteZone,
    equilibriumPrice,
    priceInDiscount,
    sessionClock: getDstAwareSessionClock(paCandles.at(-1)?.time ?? null),
  };
}

export function buildKeyLevelsMap(params: {
  closedCandles: CandlePoint[];
  confirmedBars: MarketBar[];
  dataset: Dataset | null;
  volumeSource: VolumeSourceKind;
  atr: number | null;
  structureIct: StructureIctSynthesis;
  vpResult: VolumeProfileResult;
  tpoResult: TPOProfileResult;
}): KeyLevelEntry[] {
  const { closedCandles, dataset, volumeSource, atr, structureIct, vpResult, tpoResult } = params;
  if (!closedCandles.length) return [];

  const latest = closedCandles[closedCandles.length - 1];
  const refPrice = latest.close;
  const tfLabel = displayTimeframeLabel(dataset?.timeframe);
  const baseClass: ProvenanceKind = dataset?.classification === "SYNTHETIC" ? "SYNTHETIC" : "REAL";
  const entries: KeyLevelEntry[] = [];

  const pushLevel = (entry: Omit<KeyLevelEntry, "distanceAbs" | "distancePct" | "distanceAtr">) => {
    if (!Number.isFinite(entry.price)) return;
    const distanceAbs = entry.price - refPrice;
    const distancePct = refPrice !== 0 ? (distanceAbs / refPrice) * 100 : null;
    const distanceAtr = atr && atr > 0 ? distanceAbs / atr : null;
    entries.push({ ...entry, distanceAbs, distancePct, distanceAtr });
  };

  // Previous Day High / Low (strictly requires >= 2 distinct UTC days)
  const byDay = new Map<string, CandlePoint[]>();
  for (const bar of closedCandles) {
    const dayKey = bar.time.slice(0, 10);
    const list = byDay.get(dayKey) ?? [];
    list.push(bar);
    byDay.set(dayKey, list);
  }
  const dayKeys = [...byDay.keys()].sort();
  if (dayKeys.length >= 2) {
    const prevDayBars = byDay.get(dayKeys[dayKeys.length - 2])!;
    const pdh = Math.max(...prevDayBars.map((b) => b.high));
    const pdl = Math.min(...prevDayBars.map((b) => b.low));
    const pdhBar = prevDayBars.find((b) => b.high === pdh);
    const pdlBar = prevDayBars.find((b) => b.low === pdl);
    pushLevel({ id: "pdh", category: "period", label: "سقف روز قبل (PDH)", shortLabel: "PDH", price: pdh, sourceKind: baseClass, methodNote: "بیشینه کندل‌های بسته روز UTC قبل", timeframe: "D1", formedAtUtc: pdhBar?.time ?? null, status: "Reference", tone: "gold" });
    pushLevel({ id: "pdl", category: "period", label: "کف روز قبل (PDL)", shortLabel: "PDL", price: pdl, sourceKind: baseClass, methodNote: "کمینه کندل‌های بسته روز UTC قبل", timeframe: "D1", formedAtUtc: pdlBar?.time ?? null, status: "Reference", tone: "gold" });
  }

  // Previous Week High / Low (strictly requires >= 2 ISO weeks)
  const byWeek = new Map<string, CandlePoint[]>();
  for (const bar of closedCandles) {
    const wk = isoWeekKey(new Date(bar.epoch));
    const list = byWeek.get(wk) ?? [];
    list.push(bar);
    byWeek.set(wk, list);
  }
  const weekKeys = [...byWeek.keys()].sort();
  if (weekKeys.length >= 2) {
    const prevWeekBars = byWeek.get(weekKeys[weekKeys.length - 2])!;
    const pwh = Math.max(...prevWeekBars.map((b) => b.high));
    const pwl = Math.min(...prevWeekBars.map((b) => b.low));
    pushLevel({ id: "pwh", category: "period", label: "سقف هفته قبل (PWH)", shortLabel: "PWH", price: pwh, sourceKind: baseClass, methodNote: "بیشینه هفته ISO قبل", timeframe: "W1", formedAtUtc: prevWeekBars[0]?.time ?? null, status: "Reference", tone: "cyan" });
    pushLevel({ id: "pwl", category: "period", label: "کف هفته قبل (PWL)", shortLabel: "PWL", price: pwl, sourceKind: baseClass, methodNote: "کمینه هفته ISO قبل", timeframe: "W1", formedAtUtc: prevWeekBars[0]?.time ?? null, status: "Reference", tone: "cyan" });
  }

  // Current Session High / Low (last 8 hours or available UTC day)
  const latestDayBars = byDay.get(dayKeys[dayKeys.length - 1] ?? "") ?? closedCandles.slice(-48);
  if (latestDayBars.length >= 2) {
    const sh = Math.max(...latestDayBars.map((b) => b.high));
    const sl = Math.min(...latestDayBars.map((b) => b.low));
    pushLevel({ id: "session-high", category: "period", label: "سقف سشن فعال", shortLabel: "Sess H", price: sh, sourceKind: baseClass, methodNote: "بیشینه روز/سشن جاری از کندل‌های بسته", timeframe: tfLabel, formedAtUtc: latestDayBars.find((b) => b.high === sh)?.time ?? null, status: "Active", tone: "red" });
    pushLevel({ id: "session-low", category: "period", label: "کف سشن فعال", shortLabel: "Sess L", price: sl, sourceKind: baseClass, methodNote: "کمینه روز/سشن جاری از کندل‌های بسته", timeframe: tfLabel, formedAtUtc: latestDayBars.find((b) => b.low === sl)?.time ?? null, status: "Active", tone: "green" });
  }

  // Volume Profile Levels (only when volumeSource exists)
  if (volumeSource && vpResult.poc !== null && vpResult.valueArea) {
    const vpKind: ProvenanceKind = dataset?.classification === "SYNTHETIC" ? "SYNTHETIC" : "PROXY";
    pushLevel({ id: "vp-poc", category: "profile", label: "نقطه کنترل حجم (VP POC)", shortLabel: "VP POC", price: vpResult.poc, sourceKind: vpKind, methodNote: "OHLC range allocation volume proxy", timeframe: tfLabel, formedAtUtc: latest.time, status: "Active", tone: "gold" });
    pushLevel({ id: "vp-vah", category: "profile", label: "حد بالای ارزش (VP VAH)", shortLabel: "VP VAH", price: vpResult.valueArea.high, sourceKind: vpKind, methodNote: "70% Value Area High", timeframe: tfLabel, formedAtUtc: latest.time, status: "Active", tone: "cyan" });
    pushLevel({ id: "vp-val", category: "profile", label: "حد پایین ارزش (VP VAL)", shortLabel: "VP VAL", price: vpResult.valueArea.low, sourceKind: vpKind, methodNote: "70% Value Area Low", timeframe: tfLabel, formedAtUtc: latest.time, status: "Active", tone: "cyan" });
    const topHvn = vpResult.hvn[0];
    if (topHvn) {
      pushLevel({ id: "vp-hvn", category: "profile", label: "گره پرحجم (HVN)", shortLabel: "HVN", price: topHvn.price, sourceKind: vpKind, methodNote: "قله محلی توزیع حجم", timeframe: tfLabel, formedAtUtc: latest.time, status: "Confirmed", tone: "green" });
    }
    const topLvn = vpResult.lvn[0];
    if (topLvn) {
      pushLevel({ id: "vp-lvn", category: "profile", label: "گره کم‌حجم (LVN)", shortLabel: "LVN", price: topLvn.price, sourceKind: vpKind, methodNote: "دره کم‌معامله (عدم تعادل قیمتی)", timeframe: tfLabel, formedAtUtc: latest.time, status: "Reference", tone: "muted" });
    }
  }

  // TPO Levels (explicitly separated from VP)
  if (tpoResult.poc !== null && tpoResult.vah !== null && tpoResult.val !== null) {
    const tpoKind: ProvenanceKind = dataset?.classification === "SYNTHETIC" ? "SYNTHETIC" : "PROXY";
    pushLevel({ id: "tpo-poc", category: "profile", label: "نقطه کنترل زمانی (TPO POC)", shortLabel: "TPO POC", price: tpoResult.poc, sourceKind: tpoKind, methodNote: "شمارش براکت زمانی ۳۰ دقیقه‌ای", timeframe: tfLabel, formedAtUtc: latest.time, status: "Reference", tone: "gold" });
  }

  // Confirmed Swings & ICT Zones
  if (structureIct.latestSwingHigh) {
    const barTime = closedCandles[structureIct.latestSwingHigh.index]?.time ?? null;
    pushLevel({ id: "swing-high", category: "structure", label: `سقف ساختار (${structureIct.latestSwingHigh.label})`, shortLabel: structureIct.latestSwingHigh.label, price: structureIct.latestSwingHigh.price, sourceKind: baseClass, methodNote: "سوئینگ تاییدشده با ۳ کندل راست", timeframe: tfLabel, formedAtUtc: barTime, status: "Confirmed", tone: "red" });
  }
  if (structureIct.latestSwingLow) {
    const barTime = closedCandles[structureIct.latestSwingLow.index]?.time ?? null;
    pushLevel({ id: "swing-low", category: "structure", label: `کف ساختار (${structureIct.latestSwingLow.label})`, shortLabel: structureIct.latestSwingLow.label, price: structureIct.latestSwingLow.price, sourceKind: baseClass, methodNote: "سوئینگ تاییدشده با ۳ کندل راست", timeframe: tfLabel, formedAtUtc: barTime, status: "Confirmed", tone: "green" });
  }

  if (structureIct.ict) {
    const latestZones = structureIct.ict.zones.slice(-4).reverse();
    latestZones.forEach((zone, idx) => {
      const mid = (zone.lower + zone.upper) / 2;
      const breached = zone.direction === "bullish" ? refPrice < zone.lower : refPrice > zone.upper;
      if (breached) return;
      const touched = refPrice >= zone.lower && refPrice <= zone.upper;
      pushLevel({
        id: `ict-${zone.id}-${idx}`,
        category: "structure",
        label: `${zone.kind} ${zone.direction === "bullish" ? "صعودی" : "نزولی"}`,
        shortLabel: `${zone.kind} ${zone.direction === "bullish" ? "Bull" : "Bear"}`,
        price: mid,
        bandLow: zone.lower,
        bandHigh: zone.upper,
        sourceKind: baseClass,
        methodNote: `${zone.kind} در محدوده ${zone.lower.toFixed(2)}–${zone.upper.toFixed(2)}`,
        timeframe: tfLabel,
        formedAtUtc: zone.time,
        status: touched ? "Partially Mitigated" : "Active",
        tone: zone.direction === "bullish" ? "green" : "red",
      });
    });
  }

  // Round psychological levels (adaptive step based on asset magnitude)
  const step = refPrice >= 1000 ? 50 : refPrice >= 100 ? 5 : refPrice >= 10 ? 1 : 0.01;
  const baseRound = Math.round(refPrice / step) * step;
  for (const offset of [-1, 0, 1]) {
    const roundPrice = baseRound + offset * step;
    if (roundPrice > 0) {
      pushLevel({
        id: `round-${roundPrice.toFixed(4)}`,
        category: "round",
        label: `سطح رند روانی ${roundPrice.toFixed(refPrice >= 100 ? 0 : 2)}`,
        shortLabel: `RND ${roundPrice.toFixed(refPrice >= 100 ? 0 : 2)}`,
        price: roundPrice,
        sourceKind: "REAL",
        methodNote: `ضریب رند ${step}`,
        timeframe: tfLabel,
        formedAtUtc: null,
        status: "Reference",
        tone: "muted",
      });
    }
  }

  return entries.sort((a, b) => Math.abs(a.distanceAbs ?? 0) - Math.abs(b.distanceAbs ?? 0));
}

export function buildMarketIntelligenceBrief(params: {
  dataset: Dataset | null;
  analytics: MarketAnalytics | null;
  regime: MarketRegimeAssessment;
  structureIct: StructureIctSynthesis;
  quality: DataQualityReport;
  dxyCorrelation: number | null;
  signalMarkers: StrategySignalMarker[];
}): MarketIntelligenceBrief {
  const { dataset, analytics, regime, structureIct, quality, dxyCorrelation, signalMarkers } = params;

  if (!dataset || !analytics || quality.closedBars < 21) {
    return {
      verdictCode: "DATA_INSUFFICIENT",
      verdictLabel: "DATA_INSUFFICIENT — انتظار برای داده معتبر",
      verdictSubtitle: "حداقل ۲۱ کندل بسته‌شده برای تحلیل ساختار و مومنتوم الزامی است.",
      measuredFacts: [
        dataset ? `مجموعه‌داده: ${dataset.symbol} (${displayTimeframeLabel(dataset.timeframe)})` : "هیچ مجموعه‌داده‌ای انتخاب نشده است.",
        `تعداد کندل بسته معتبر: ${quality.closedBars}`,
      ],
      calculatedContext: [],
      researchHypotheses: [],
      unavailableInfo: [
        "عمق بازار Level-2 و دفتر سفارشات متصل نیست.",
        "جریان تیک Bid/Ask و Footprint واقعی در دسترس نیست.",
      ],
      rulesMet: [],
      rulesNotMet: ["پنجره حداقل ۲۱ کندل بسته‌شده کامل نشده است."],
      invalidationSummary: "پس از بارگذاری داده معتبر و بسته‌شدن کندل‌ها به‌روزرسانی می‌شود.",
    };
  }

  const digits = dataset.symbol.includes("JPY") ? 3 : dataset.symbol.includes("XAU") ? 2 : observedPricePrecision([]);
  const vpArea = calculateValueArea(analytics.profileBins);
  const measuredFacts: string[] = [
    `نماد و بازه: ${dataset.symbol} · ${displayTimeframeLabel(dataset.timeframe)} · طبقه‌بندی ${dataset.classification}`,
    `تعداد کندل بسته در محاسبات: ${quality.closedBars.toLocaleString("en-US")} (کندل‌های نامشخص/باز حذف‌شده: ${quality.unknownCloseBars + quality.unclosedBars})`,
    `آخرین قیمت پایانی تاییدشده: ${formatPriceValue(analytics.latest.close, digits)} در ${formatUtcDateTime(analytics.latest.time)}`,
    `مبنای حجم: ${quality.volumeBasis} (پوشش ${quality.volumeCoveragePct.toFixed(0)}%)`,
    quality.gapCount > 0 || quality.duplicateBars > 0
      ? `تشخیص کیفیت: ${quality.gapCount} گپ زمانی · ${quality.duplicateBars} ردیف تکراری حذف‌شده`
      : "کیفیت سری زمانی: بدون گپ غیرطبیعی یا ردیف تکراری در نمونه فعال",
  ];

  const calculatedContext: string[] = [
    `رژیم تشخیص‌داده‌شده: ${regime.titleFa} (${regime.code})`,
    `میانگین‌های نمایی: EMA 9 = ${formatPriceValue(analytics.fast, digits)} · EMA 21 = ${formatPriceValue(analytics.slow, digits)}`,
    `نوسان واقعی (Wilder ATR 14): ${formatPriceValue(analytics.currentAtr, digits)} (نسبت به میانه ۸۰ کندل: ${analytics.atrRatio != null ? `${analytics.atrRatio.toFixed(2)}x` : "—"})`,
    vpArea
      ? `پروفایل (OHLC Allocation Proxy): POC = ${formatPriceValue(vpArea.poc, digits)} · VAL = ${formatPriceValue(vpArea.val, digits)} · VAH = ${formatPriceValue(vpArea.vah, digits)}`
      : "پروفایل حجم در این پنجره قابل محاسبه نیست.",
    structureIct.ict
      ? `ساختار ICT: روند سوئینگ ${structureIct.ict.trend} · ${structureIct.ict.structureEvents.length} رویداد BOS/CHoCH · ${structureIct.ict.liquiditySweeps.length} جاروی نقدینگی`
      : "رویدادهای ICT در دسترس نیست.",
  ];
  if (dxyCorrelation !== null) {
    calculatedContext.push(`همبستگی بازده هم‌تراز با DXY: ${dxyCorrelation.toFixed(2)} (${correlationStrengthLabel(dxyCorrelation)})`);
  }

  const researchHypotheses: string[] = [];
  if (vpArea && analytics.latest.close > vpArea.vah && regime.code === "TREND_UP") {
    researchHypotheses.push(`فرضیه پژوهشی: قیمت بالای VAH (${vpArea.vah.toFixed(2)}) معامله می‌شود؛ تداوم پذیرش بالای VAH از ساختار صعودی حمایت می‌کند.`);
  } else if (vpArea && analytics.latest.close < vpArea.val && regime.code === "TREND_DOWN") {
    researchHypotheses.push(`فرضیه پژوهشی: قیمت زیر VAL (${vpArea.val.toFixed(2)}) قرار دارد؛ پذیرش زیر ناحیه ارزش فشار عرضه را تایید می‌کند.`);
  } else if (vpArea) {
    researchHypotheses.push(`فرضیه پژوهشی: قیمت نزدیک/داخل ناحیه ارزش (${vpArea.val.toFixed(2)}–${vpArea.vah.toFixed(2)}) است؛ چرخش حول POC (${vpArea.poc.toFixed(2)}) محتمل‌تر از شکست یک‌طرفه بدون حجم تاییدکننده است.`);
  }
  if (analytics.fvg) {
    researchHypotheses.push(`ناحیه عدم تعادل FVG ${analytics.fvg.direction === "bullish" ? "صعودی" : "نزولی"} (${analytics.fvg.lower.toFixed(2)}–${analytics.fvg.upper.toFixed(2)}) در وضعیت ${analytics.fvg.mitigation} می‌تواند ناحیه واکنش باشد.`);
  }

  const unavailableInfo: string[] = [
    "عمق بازار Level-2 (Order Book Heatmap / DOM) به این محیط متصل نیست.",
    "تیک‌های واقعی Bid/Ask برای Delta دقیق، CVD صرافی و Footprint وجود ندارد (محاسبات Order Flow بر پایه پراکسی کندلی است).",
    "خوراک رسمی تقویم اقتصادی و اخبار دارای مجوز متصل نیست.",
    ...(dxyCorrelation === null ? ["همبستگی زنده با DXY به‌دلیل نبود دیتاست هم‌بازه هم‌تراز محاسبه نشده است."] : []),
  ];

  const rulesMet: string[] = [...regime.supportingRules];
  const rulesNotMet: string[] = [...regime.contradictions];

  if (analytics.volumesAvailable) rulesMet.push(`داده حجم (${quality.volumeBasis}) موجود است.`);
  else rulesNotMet.push("داده حجم واقعی/تیک در این پنجره در دسترس نیست.");

  if (signalMarkers.length > 0) rulesMet.push(`${signalMarkers.length} نشانگر سیگنال از موتور استراتژی بارگذاری شده است.`);
  else rulesNotMet.push("هیچ سیگنال تاییدشده‌ای از موتور استراتژی روی این دیتاست فعال نیست.");

  if (dataset.classification === "SYNTHETIC") {
    rulesNotMet.push("مجموعه‌داده از نوع SYNTHETIC (آزمایشگاهی) است و برای تصمیم‌گیری معاملاتی واقعی قابل استناد نیست.");
  }

  const alignedBull =
    regime.code === "TREND_UP" &&
    analytics.bias === "Bullish" &&
    structureIct.ict?.trend === "Uptrend" &&
    rulesNotMet.filter((r) => !r.includes("حجم") && !r.includes("سیگنال")).length === 0 &&
    dataset.classification !== "SYNTHETIC";

  const alignedBear =
    regime.code === "TREND_DOWN" &&
    analytics.bias === "Bearish" &&
    structureIct.ict?.trend === "Downtrend" &&
    rulesNotMet.filter((r) => !r.includes("حجم") && !r.includes("سیگنال")).length === 0 &&
    dataset.classification !== "SYNTHETIC";

  if (alignedBull) {
    return {
      verdictCode: "BULLISH_CONTEXT_ALIGNED",
      verdictLabel: "هم‌گرایی صعودی ساختار و روند (پژوهشی)",
      verdictSubtitle: "EMA، رژیم و ساختار سوئینگ در داده بسته‌شده هم‌جهت هستند؛ این خروجی سیگنال یا دستور معامله نیست.",
      measuredFacts,
      calculatedContext,
      researchHypotheses,
      unavailableInfo,
      rulesMet,
      rulesNotMet,
      invalidationSummary: regime.invalidationText,
    };
  }

  if (alignedBear) {
    return {
      verdictCode: "BEARISH_CONTEXT_ALIGNED",
      verdictLabel: "هم‌گرایی نزولی ساختار و روند (پژوهشی)",
      verdictSubtitle: "EMA، رژیم و ساختار سوئینگ در داده بسته‌شده هم‌جهت هستند؛ این خروجی سیگنال یا دستور معامله نیست.",
      measuredFacts,
      calculatedContext,
      researchHypotheses,
      unavailableInfo,
      rulesMet,
      rulesNotMet,
      invalidationSummary: regime.invalidationText,
    };
  }

  return {
    verdictCode: "WAIT_NO_CONFIRMED_SETUP",
    verdictLabel: "WAIT — NO CONFIRMED SETUP",
    verdictSubtitle: dataset.classification === "SYNTHETIC"
      ? "بافت بازار روی فیکسچر آزمایشگاهی تحلیل شده است؛ هم‌گرایی کاملِ بدون تناقض و داده واقعی وجود ندارد."
      : "شواهد چندگانه (ساختار، رژیم، مومنتوم و حجم) هنوز هم‌گرایی کامل و بدون تناقض را تایید نمی‌کنند.",
    measuredFacts,
    calculatedContext,
    researchHypotheses,
    unavailableInfo,
    rulesMet,
    rulesNotMet,
    invalidationSummary: regime.invalidationText,
  };
}

export function buildCapabilityMatrix(params: {
  dataset: Dataset | null;
  quality: DataQualityReport;
  hasIndicators: boolean;
  hasMtf: boolean;
  hasCorrelation: boolean;
  hasBacktest: boolean;
  systemStatus: SystemStatus | null;
}): CapabilityMatrixRow[] {
  const { dataset, quality, hasIndicators, hasMtf, hasCorrelation, hasBacktest } = params;
  const hasBars = quality.closedBars > 0;
  const hasVolume = quality.volumeBasis !== "UNAVAILABLE";
  const baseSource: ProvenanceKind = dataset?.classification === "SYNTHETIC" ? "SYNTHETIC" : hasBars ? "REAL" : "DISABLED_DATA_UNAVAILABLE";

  return [
    { capability: "OHLC Chart", status: hasBars ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: baseSource, note: "Lightweight Charts مشترک با کنترل نوع نمودار و ابزارهای ترسیم" },
    { capability: "Technical Indicators", status: hasBars && hasIndicators ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: baseSource, note: "محاسبه یکپارچه از کندل‌های بسته‌شده (EMA/SMA/VWAP/BB/RSI/MACD/ATR)" },
    { capability: "Multi-Timeframe", status: hasMtf ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: baseSource, note: "ساختار و روند ۱H / 15M / 1M از دیتاست‌های واقعی موجود" },
    { capability: "Market Structure", status: hasBars ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: baseSource, note: "سوئینگ‌های HH/HL/LH/LL با تایید ۳ کندل راست (بدون Look-Ahead)" },
    { capability: "ICT", status: hasBars ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: baseSource, note: "BOS/CHoCH، جاروی نقدینگی، FVG/OB، OTE و کیل‌زون‌های DST" },
    { capability: "Volume Profile", status: hasBars && hasVolume ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: dataset?.classification === "SYNTHETIC" ? "SYNTHETIC" : "PROXY", note: "برآورد OHLC Range Allocation با POC/VAH/VAL/HVN/LVN" },
    { capability: "TPO", status: hasBars ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: dataset?.classification === "SYNTHETIC" ? "SYNTHETIC" : "PROXY", note: "پروفایل زمانی مبتنی بر براکت ۳۰ دقیقه‌ای، جدا از حجم" },
    { capability: "Delta", status: hasBars ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: "ESTIMATED", note: "پراکسی کندلی جهت‌دار (Bid/Ask واقعی متصل نیست)" },
    { capability: "CVD", status: hasBars ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: "ESTIMATED", note: "تجمع پراکسی کندلی در پنجره تحلیل (نه CVD صرافی)" },
    { capability: "Footprint", status: "DISABLED_DATA_UNAVAILABLE", basis: "DISABLED_DATA_UNAVAILABLE", note: "نیازمند جریان تیک Bid/Ask (متصل نیست)" },
    { capability: "Market Depth", status: "DISABLED_DATA_UNAVAILABLE", basis: "DISABLED_DATA_UNAVAILABLE", note: "نیازمند Level-2 Order Book / DOM (متصل نیست)" },
    { capability: "Correlation", status: hasCorrelation ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: hasCorrelation ? baseSource : "DISABLED_DATA_UNAVAILABLE", note: "همبستگی پیرسون روی بازده بازه‌های هم‌تراز (حداقل ۸ جفت)" },
    { capability: "Macro Data", status: hasCorrelation ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: hasCorrelation ? baseSource : "DISABLED_DATA_UNAVAILABLE", note: "فقط در صورت وجود دیتاست DXY / US10Y / SP500" },
    { capability: "Economic Calendar", status: "DISABLED_DATA_UNAVAILABLE", basis: "DISABLED_DATA_UNAVAILABLE", note: "خوراک رویدادهای دارای مجوز متصل نیست (لینک مرجع رسمی)" },
    { capability: "Strategy Performance", status: hasBacktest ? "WORKING" : "DISABLED_DATA_UNAVAILABLE", basis: baseSource, note: "شاخص‌های بازتولیدپذیر از اجرای بک‌تست ذخیره‌شده روی همین دیتاست" },
  ];
}

export function buildSelectedLevelChartOverlay(
  selectedLevel: KeyLevelEntry | null,
  latestClosedTimeUtc: string | null,
): { alerts: ChartPriceAlert[]; eventMarkers: ChartEventMarker[] } {
  if (!selectedLevel) return { alerts: [], eventMarkers: [] };
  const alerts: ChartPriceAlert[] = [
    {
      id: `selected-level-${selectedLevel.id}`,
      price: selectedLevel.price,
      direction: (selectedLevel.distanceAbs ?? 0) >= 0 ? "above" : "below",
      active: true,
    },
  ];
  const anchorTime = selectedLevel.formedAtUtc ?? latestClosedTimeUtc;
  const eventMarkers: ChartEventMarker[] = anchorTime
    ? [
        {
          time_utc: anchorTime,
          position: (selectedLevel.distanceAbs ?? 0) >= 0 ? "aboveBar" : "belowBar",
          color:
            selectedLevel.tone === "green"
              ? "#36D49B"
              : selectedLevel.tone === "red"
                ? "#E76576"
                : selectedLevel.tone === "cyan"
                  ? "#31C5D7"
                  : "#E8C77C",
          shape: "circle",
          text: `${selectedLevel.shortLabel} @ ${selectedLevel.price.toFixed(2)}`,
        },
      ]
    : [];
  return { alerts, eventMarkers };
}

export function buildOverlayIndicatorSeries(params: {
  confirmedBars: MarketBar[];
  selectedOverlayKeys: string[];
  existingIndicators: IndicatorSeries[];
}): IndicatorSeries[] {
  const { confirmedBars, selectedOverlayKeys, existingIndicators } = params;
  if (!confirmedBars.length || !selectedOverlayKeys.length) return [];
  const existingByName = new Map(existingIndicators.map((item) => [item.name, item]));
  const missingKeys = selectedOverlayKeys.filter((key) => !existingByName.has(key));
  const computed = missingKeys.length ? computeFallbackIndicators(confirmedBars, missingKeys) : [];
  const combined = new Map<string, IndicatorSeries>();
  for (const item of existingIndicators) {
    if (selectedOverlayKeys.includes(item.name) || (selectedOverlayKeys.includes("BBANDS_20_2") && item.name.startsWith("BB_")) || (selectedOverlayKeys.includes("MACD") && item.name.startsWith("MACD"))) {
      combined.set(item.name, item);
    }
  }
  for (const item of computed) combined.set(item.name, item);
  return [...combined.values()];
}

function computeFallbackIndicators(bars: MarketBar[], keys: string[]): IndicatorSeries[] {
  const candles = closedAnalysisBars(normalizeMarketBars(bars));
  if (!candles.length) return [];
  const closes = candles.map((c) => c.close);
  const toSeries = (name: string, label: string, kind: "overlay" | "oscillator", values: Array<number | null>): IndicatorSeries => ({
    name,
    label,
    kind,
    values: candles.map((bar, idx) => ({
      timestamp_utc: bar.time,
      value: values[idx] !== null && Number.isFinite(values[idx]) ? values[idx]!.toFixed(4) : null,
    })),
  });
  const out: IndicatorSeries[] = [];

  for (const key of keys) {
    if (key === "EMA_9") out.push(toSeries("EMA_9", "EMA 9", "overlay", emaSeries(closes, 9)));
    else if (key === "EMA_21") out.push(toSeries("EMA_21", "EMA 21", "overlay", emaSeries(closes, 21)));
    else if (key === "EMA_50") out.push(toSeries("EMA_50", "EMA 50", "overlay", emaSeries(closes, 50)));
    else if (key === "VWAP" && candles.some((bar) => (bar.volume ?? 0) > 0)) {
      let cumPv = 0;
      let cumV = 0;
      let prevDay = "";
      const vwap = candles.map((bar) => {
        const day = bar.time.slice(0, 10);
        if (day !== prevDay) { cumPv = 0; cumV = 0; prevDay = day; }
        const tp = (bar.high + bar.low + bar.close) / 3;
        const vol = bar.volume ?? 0;
        if (vol > 0) {
          cumPv += tp * vol;
          cumV += vol;
        }
        return cumV > 0 ? cumPv / cumV : null;
      });
      out.push(toSeries("VWAP", "VWAP", "overlay", vwap));
    } else if (key === "ATR_14") {
      const atrVals = atrSeries(candles, 14);
      const padded: Array<number | null> = Array.from({ length: candles.length }, () => null);
      const offset = candles.length - atrVals.length;
      atrVals.forEach((v, idx) => { padded[offset + idx] = v; });
      out.push(toSeries("ATR_14", "ATR 14", "oscillator", padded));
    } else if (key === "BBANDS_20_2" && candles.length >= 20) {
      const upper: Array<number | null> = Array.from({ length: candles.length }, () => null);
      const middle: Array<number | null> = Array.from({ length: candles.length }, () => null);
      const lower: Array<number | null> = Array.from({ length: candles.length }, () => null);
      for (let i = 19; i < candles.length; i += 1) {
        const win = closes.slice(i - 19, i + 1);
        const mean = win.reduce((s, v) => s + v, 0) / 20;
        const std = Math.sqrt(win.reduce((s, v) => s + (v - mean) ** 2, 0) / 20);
        middle[i] = mean;
        upper[i] = mean + 2 * std;
        lower[i] = mean - 2 * std;
      }
      out.push(toSeries("BB_UPPER_20_2", "BB Upper", "overlay", upper));
      out.push(toSeries("BB_MIDDLE_20_2", "BB Mid", "overlay", middle));
      out.push(toSeries("BB_LOWER_20_2", "BB Lower", "overlay", lower));
    } else if (key === "RSI_14" && candles.length > 14) {
      const rsi: Array<number | null> = Array.from({ length: candles.length }, () => null);
      let gain = 0;
      let loss = 0;
      for (let i = 1; i <= 14; i += 1) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0) gain += diff;
        else loss -= diff;
      }
      gain /= 14;
      loss /= 14;
      rsi[14] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
      for (let i = 15; i < candles.length; i += 1) {
        const diff = closes[i] - closes[i - 1];
        gain = (gain * 13 + (diff > 0 ? diff : 0)) / 14;
        loss = (loss * 13 + (diff < 0 ? -diff : 0)) / 14;
        rsi[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
      }
      out.push(toSeries("RSI_14", "RSI 14", "oscillator", rsi));
    }
  }
  return out;
}

export type AnalysisConceptFlags = {
  marketStructure: boolean;
  fvg: boolean;
  orderBlocks: boolean;
  liquiditySweep: boolean;
  sessions: boolean;
  killZones: boolean;
  premiumDiscount: boolean;
};

export type LiquidityClusterBucket = {
  index: number;
  priceLow: number;
  priceHigh: number;
  midPrice: number;
  intensity: number;
  side: "buy-side" | "sell-side" | "neutral";
};

export type SessionActivityBand = {
  id: string;
  label: string;
  utcHours: string;
  avgRangeAtrRatio: number | null;
  barCount: number;
  isCurrent: boolean;
  tone: "cyan" | "gold" | "green" | "purple";
};

export type ConfluenceChecklistItem = {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
};

export type VisualStripAnalytics = {
  structureLabel: string;
  fvgBreakdown: {
    bullishFvg: { lower: number; upper: number } | null;
    bearishFvg: { lower: number; upper: number } | null;
    bullishOb: { lower: number; upper: number } | null;
    bearishOb: { lower: number; upper: number } | null;
  };
  liquidityBuckets: LiquidityClusterBucket[];
  nearestLiquiditySide: "buy-side" | "sell-side" | "balanced" | "unavailable";
  liquidityProximityPct: number | null;
  sessionBands: SessionActivityBand[];
  confluence: {
    passedCount: number;
    totalCount: number;
    ratioPct: number | null;
    summaryLabel: string;
    items: ConfluenceChecklistItem[];
  };
};

export function buildVisualStripAnalytics(params: {
  closedCandles: CandlePoint[];
  analytics: MarketAnalytics | null;
  regime: MarketRegimeAssessment;
  structureIct: StructureIctSynthesis;
  vpResult: VolumeProfileResult;
}): VisualStripAnalytics {
  const { closedCandles, analytics, regime, structureIct, vpResult } = params;
  const ict = structureIct.ict;
  const swings = structureIct.swings;
  const latestClose = closedCandles.at(-1)?.close ?? null;
  const atr = analytics?.currentAtr ?? null;

  const recentHighs = swings.filter((s) => s.type === "high").slice(-2);
  const recentLows = swings.filter((s) => s.type === "low").slice(-2);
  const structureLabel =
    recentHighs.length === 2 && recentLows.length === 2
      ? recentHighs[1].price > recentHighs[0].price && recentLows[1].price > recentLows[0].price
        ? "HH / HL صعودی"
        : recentHighs[1].price < recentHighs[0].price && recentLows[1].price < recentLows[0].price
          ? "LH / LL نزولی"
          : "نوسانی / انتقالی"
      : swings.length > 0
        ? `${swings.at(-1)?.label ?? "Pivot"}`
        : "در انتظار سوئینگ";

  const zones = ict?.zones ?? [];
  const latestZone = (kind: "FVG" | "OB", direction: "bullish" | "bearish") => {
    const match = [...zones].reverse().find((z) => z.kind === kind && z.direction === direction);
    return match ? { lower: match.lower, upper: match.upper } : null;
  };

  // OHLC + Wick + Volume Proxy Liquidity Buckets (no Level-2 claim)
  const liquidityBuckets: LiquidityClusterBucket[] = [];
  if (closedCandles.length >= 10) {
    const windowBars = closedCandles.slice(-80);
    const minP = Math.min(...windowBars.map((b) => b.low));
    const maxP = Math.max(...windowBars.map((b) => b.high));
    const span = maxP - minP || 1;
    const bucketCount = 14;
    const step = span / bucketCount;
    const rawScores = Array.from({ length: bucketCount }, () => 0);

    for (const bar of windowBars) {
      const weight = bar.volume && bar.volume > 0 ? Math.log1p(bar.volume) : 1;
      const wickHiIdx = Math.min(bucketCount - 1, Math.max(0, Math.floor((bar.high - minP) / step)));
      const wickLoIdx = Math.min(bucketCount - 1, Math.max(0, Math.floor((bar.low - minP) / step)));
      rawScores[wickHiIdx] += weight;
      rawScores[wickLoIdx] += weight;
    }
    const maxScore = Math.max(...rawScores, 1);
    for (let i = 0; i < bucketCount; i += 1) {
      const priceLow = minP + i * step;
      const priceHigh = priceLow + step;
      const midPrice = (priceLow + priceHigh) / 2;
      const side =
        latestClose === null
          ? "neutral"
          : midPrice > latestClose
            ? "buy-side"
            : midPrice < latestClose
              ? "sell-side"
              : "neutral";
      liquidityBuckets.push({
        index: i,
        priceLow,
        priceHigh,
        midPrice,
        intensity: Math.round((rawScores[i] / maxScore) * 100),
        side,
      });
    }
  }

  let nearestLiquiditySide: VisualStripAnalytics["nearestLiquiditySide"] = "unavailable";
  let liquidityProximityPct: number | null = null;
  if (latestClose !== null && ict?.buySideLiquidity != null && ict?.sellSideLiquidity != null) {
    const distBuy = Math.abs(ict.buySideLiquidity - latestClose);
    const distSell = Math.abs(latestClose - ict.sellSideLiquidity);
    const span = Math.abs(ict.buySideLiquidity - ict.sellSideLiquidity);
    if (span > 0) {
      nearestLiquiditySide = distBuy < distSell * 0.9 ? "buy-side" : distSell < distBuy * 0.9 ? "sell-side" : "balanced";
      const minDist = Math.min(distBuy, distSell);
      liquidityProximityPct = Math.max(0, Math.min(100, Math.round((1 - minDist / span) * 100)));
    }
  }

  // Real session activity profile based on UTC hour of closed bars
  const sessionSpecs: Array<{
    id: string;
    label: string;
    utcHours: string;
    hours: number[];
    tone: SessionActivityBand["tone"];
  }> = [
    { id: "asia", label: "Asia", utcHours: "00–07", hours: [0, 1, 2, 3, 4, 5, 6], tone: "cyan" },
    { id: "london-open", label: "London Open", utcHours: "07–10", hours: [7, 8, 9], tone: "gold" },
    { id: "london", label: "London", utcHours: "10–13", hours: [10, 11, 12], tone: "green" },
    { id: "ny-am", label: "NY AM", utcHours: "13–17", hours: [13, 14, 15, 16], tone: "purple" },
    { id: "ny-pm", label: "NY PM", utcHours: "17–21", hours: [17, 18, 19, 20], tone: "cyan" },
  ];
  const latestHour = closedCandles.at(-1) ? new Date(closedCandles.at(-1)!.epoch).getUTCHours() : null;
  const sessionBands: SessionActivityBand[] = sessionSpecs.map((spec) => {
    const matched = closedCandles.filter((c) => spec.hours.includes(new Date(c.epoch).getUTCHours()));
    const avgRange = matched.length ? matched.reduce((sum, c) => sum + (c.high - c.low), 0) / matched.length : null;
    const avgRangeAtrRatio = avgRange !== null && atr && atr > 0 ? avgRange / atr : null;
    return {
      id: spec.id,
      label: spec.label,
      utcHours: spec.utcHours,
      avgRangeAtrRatio,
      barCount: matched.length,
      isCurrent: latestHour !== null && spec.hours.includes(latestHour),
      tone: spec.tone,
    };
  });

  // Rule-Based Evidence Alignment Checklist (explicit criteria ratio, zero synthetic probability)
  const vpPoc = vpResult.poc;
  const hasTrendRegime = regime.code === "TREND_UP" || regime.code === "TREND_DOWN" || regime.code === "BREAKOUT";
  const hasStructureMatch =
    (regime.code === "TREND_UP" && ict?.trend === "Uptrend") ||
    (regime.code === "TREND_DOWN" && ict?.trend === "Downtrend") ||
    (Boolean(ict?.structureEvents.length) && ict?.trend !== "Consolidation" && ict?.trend !== "Unavailable");
  const hasPocConfirmation =
    latestClose !== null &&
    vpPoc !== null &&
    ((ict?.trend === "Uptrend" && latestClose >= vpPoc) || (ict?.trend === "Downtrend" && latestClose <= vpPoc));
  const hasActiveFvg = zones.some((z) => z.kind === "FVG");
  const hasOrderBlock = zones.some((z) => z.kind === "OB");
  const hasSweepOrBos = Boolean((ict?.liquiditySweeps.length ?? 0) > 0 || (ict?.structureEvents.length ?? 0) > 0);

  const items: ConfluenceChecklistItem[] = [
    {
      id: "trend",
      label: "روند و رژیم هم‌جهت",
      detail: hasTrendRegime ? regime.titleFa : "رژیم فعلی رنج یا نامشخص است",
      passed: hasTrendRegime && hasStructureMatch,
    },
    {
      id: "poc",
      label: "تایید موقعیت نسبت به POC",
      detail: vpPoc !== null ? `POC = ${vpPoc.toFixed(2)}` : "حجم معتبر موجود نیست",
      passed: hasPocConfirmation,
    },
    {
      id: "fvg",
      label: "وجود ناحیه فعال FVG",
      detail: hasActiveFvg ? "شکاف ارزش منصفانه در پنجره فعال شناسایی شد" : "FVG فعال شناسایی نشد",
      passed: hasActiveFvg,
    },
    {
      id: "ob",
      label: "هم‌راستایی Order Block",
      detail: hasOrderBlock ? "ناحیه OB تاییدشده ثبت شده است" : "OB فعال ثبت نشده است",
      passed: hasOrderBlock,
    },
    {
      id: "sweep",
      label: "رویداد BOS/CHoCH یا Sweep",
      detail: hasSweepOrBos ? `${ict?.structureEvents.length ?? 0} رویداد ساختار · ${ict?.liquiditySweeps.length ?? 0} Sweep` : "رویداد ساختاری ثبت نشده",
      passed: hasSweepOrBos,
    },
  ];
  const passedCount = items.filter((item) => item.passed).length;
  const totalCount = items.length;
  const ratioPct = closedCandles.length >= 21 ? Math.round((passedCount / totalCount) * 100) : null;
  const summaryLabel =
    ratioPct === null
      ? "داده ناکافی"
      : passedCount >= 4
        ? "هم‌گرایی بالا (پژوهشی)"
        : passedCount >= 2
          ? "هم‌گرایی متوسط"
          : "شواهد پراکنده";

  return {
    structureLabel,
    fvgBreakdown: {
      bullishFvg: latestZone("FVG", "bullish"),
      bearishFvg: latestZone("FVG", "bearish"),
      bullishOb: latestZone("OB", "bullish"),
      bearishOb: latestZone("OB", "bearish"),
    },
    liquidityBuckets,
    nearestLiquiditySide,
    liquidityProximityPct,
    sessionBands,
    confluence: {
      passedCount,
      totalCount,
      ratioPct,
      summaryLabel,
      items,
    },
  };
}

export function buildConceptAndLevelChartOverlay(params: {
  selectedLevel: KeyLevelEntry | null;
  latestClosedTimeUtc: string | null;
  structureIct: StructureIctSynthesis;
  concepts: AnalysisConceptFlags;
}): { alerts: ChartPriceAlert[]; eventMarkers: ChartEventMarker[] } {
  const { selectedLevel, latestClosedTimeUtc, structureIct, concepts } = params;
  const base = buildSelectedLevelChartOverlay(selectedLevel, latestClosedTimeUtc);
  const alerts: ChartPriceAlert[] = [...base.alerts];
  const eventMarkers: ChartEventMarker[] = [...base.eventMarkers];

  if (concepts.premiumDiscount && structureIct.equilibriumPrice !== null) {
    alerts.push({
      id: "concept-equilibrium-50",
      price: structureIct.equilibriumPrice,
      direction: "above",
      active: true,
    });
  }

  if (concepts.liquiditySweep && structureIct.ict?.liquiditySweeps.length) {
    for (const sweep of structureIct.ict.liquiditySweeps.slice(-4)) {
      eventMarkers.push({
        time_utc: sweep.time,
        position: sweep.side === "buy-side" ? "aboveBar" : "belowBar",
        color: sweep.side === "buy-side" ? "#A855F7" : "#22D3EE",
        shape: "circle",
        text: sweep.side === "buy-side" ? `BSL Sweep ${sweep.price.toFixed(2)}` : `SSL Sweep ${sweep.price.toFixed(2)}`,
      });
    }
  }

  return { alerts, eventMarkers };
}

export {
  alignedReturns,
  atrSeries,
  buildTPOProfile,
  buildVolumeProfile,
  calculateMarketAnalytics,
  calculateValueArea,
  closedAnalysisBars,
  correlationStrengthLabel,
  ema,
  emaSeries,
  median,
  normalizeMarketBars,
  observedPricePrecision,
  pearsonCorrelation,
};
export type { BacktestRun, CandlePoint, MarketAnalytics, TPOProfileResult, VolumeProfileResult };
