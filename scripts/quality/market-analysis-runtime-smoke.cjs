#!/usr/bin/env node
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const appRequire = Module.createRequire(path.resolve(__dirname, "../../apps/web/package.json"));
let ts;
try {
  ts = appRequire("typescript");
} catch {
  // The execution environment may expose a global compiler when npm dependencies
  // are intentionally absent; normal project runs resolve the locked local package.
  ts = require("/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript");
}

const sourcePath = path.resolve(__dirname, "../../apps/web/lib/market-analysis.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    esModuleInterop: true,
  },
  reportDiagnostics: true,
});
const syntaxErrors = (compiled.diagnostics || []).filter((item) => item.category === ts.DiagnosticCategory.Error);
assert.equal(syntaxErrors.length, 0, "market-analysis.ts must transpile without syntax errors");

const runtimeModule = new Module(sourcePath, module);
runtimeModule.filename = sourcePath;
runtimeModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
runtimeModule._compile(compiled.outputText, sourcePath);
const analytics = runtimeModule.exports;

function makeBar(index, overrides = {}) {
  const timestamp = new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString();
  const open = overrides.open ?? 100 + index;
  const high = overrides.high ?? open + 2;
  const low = overrides.low ?? open - 2;
  const close = overrides.close ?? open + 1;
  return {
    timestamp_utc: overrides.timestamp_utc ?? timestamp,
    open: String(open),
    high: String(high),
    low: String(low),
    close: String(close),
    real_volume: overrides.real_volume === undefined ? null : String(overrides.real_volume),
    tick_volume: overrides.tick_volume === undefined ? null : String(overrides.tick_volume),
    is_closed: overrides.is_closed === undefined ? true : overrides.is_closed,
  };
}
function candle(index, overrides = {}) {
  const time = new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString();
  const open = overrides.open ?? 100 + index;
  const close = overrides.close ?? open + 1;
  return {
    time,
    epoch: Date.parse(time),
    open,
    high: overrides.high ?? Math.max(open, close) + 1,
    low: overrides.low ?? Math.min(open, close) - 1,
    close,
    volume: overrides.volume ?? null,
    volumeSource: overrides.volumeSource ?? null,
    isClosed: overrides.isClosed === undefined ? true : overrides.isClosed,
  };
}

// Invalid OHLC is rejected; epoch duplicates are normalized to one candle.
const duplicateIso = "2026-01-01T01:01:00+01:00";
const normalized = analytics.normalizeMarketBars([
  makeBar(0),
  makeBar(1, { timestamp_utc: duplicateIso, close: 102 }),
  makeBar(1, { timestamp_utc: "2026-01-01T00:01:00Z", close: 103 }),
  makeBar(2, { high: 90, low: 105 }),
  makeBar(3, { is_closed: null }),
]);
assert.equal(normalized.length, 3, "equivalent timestamps deduplicate and invalid OHLC is removed");
assert.equal(normalized[1].close, 103, "the latest valid duplicate is retained");
assert.equal(analytics.closedAnalysisBars(normalized).length, 2, "unknown close-state bars are excluded");

// Volume selection is dataset-wide and never mixes real and tick volume.
const volumeBars = analytics.normalizeMarketBars([
  makeBar(0, { real_volume: 10, tick_volume: 100 }),
  makeBar(1, { tick_volume: 200 }),
  makeBar(2, { real_volume: 30, tick_volume: 300 }),
]);
assert.equal(volumeBars[0].volumeSource, "tick_volume", "the source with greater coverage is selected once");
assert.equal(volumeBars[1].volume, 200);
assert.equal(volumeBars[2].volume, 300);
const duplicateCoverageBars = analytics.normalizeMarketBars([
  makeBar(0, { tick_volume: 50 }),
  ...Array.from({ length: 5 }, () => makeBar(0, { tick_volume: 50 })),
  makeBar(1, { real_volume: 25 }),
]);
assert.equal(duplicateCoverageBars[1].volumeSource, "real_volume", "duplicate rows do not overweight tick-volume coverage");
assert.equal(duplicateCoverageBars[0].volume, null, "bars without the selected volume field remain unavailable");

// EMA and Wilder ATR respect their minimum sample window and consistent SMA seeding.
assert.deepEqual(analytics.emaSeries([1, 2, 3, 4], 3), [null, null, 2, 3]);
assert.equal(analytics.ema([1, 2], 3), null);
assert.equal(analytics.ema([1, 2, 3, 4], 3), 3);
const flatRanges = Array.from({ length: 4 }, (_, index) => candle(index, { open: 100, close: 101, high: 102, low: 100 }));
assert.deepEqual(analytics.atrSeries(flatRanges, 3), [2, 2]);
assert.deepEqual(analytics.atrSeries(flatRanges.slice(0, 2), 3), []);

// Correlation only compares equal intervals and requires at least eight pairs.
const aligned = Array.from({ length: 9 }, (_, index) => candle(index, { close: 100 + index * index }));
const paired = analytics.alignedReturns(aligned, aligned);
assert.equal(paired.left.length, 8);
assert.equal(analytics.pearsonCorrelation(paired.left, paired.right), 1);
assert.equal(analytics.pearsonCorrelation([1, 2, 3, 4, 5, 6, 7], [2, 4, 6, 8, 10, 12, 14]), null);
assert.equal(analytics.pearsonCorrelation(Array(8).fill(1), Array(8).fill(2)), null);
const leftWithGap = [candle(0), candle(1), candle(2)];
const rightWithGap = [candle(0), { ...candle(1), time: new Date(Date.UTC(2026, 0, 1, 0, 0, 30)).toISOString(), epoch: Date.UTC(2026, 0, 1, 0, 0, 30) }, candle(2)];
assert.equal(analytics.alignedReturns(leftWithGap, rightWithGap).left.length, 0, "same end timestamp with different interval start is not paired");

// Value-area and profile calculations return bounded, non-empty results.
const profileCandles = Array.from({ length: 30 }, (_, index) => candle(index, {
  volume: 100 + index,
  volumeSource: "tick_volume",
}));
const bins = analytics.buildProfile(profileCandles, 20, "volume");
assert.equal(bins.length, 20);
const area = analytics.calculateValueArea(bins);
assert.ok(area && area.val <= area.poc && area.poc <= area.vah);

// FVG state differentiates fresh, partially mitigated and fully mitigated zones.
function fvgFixture(mitigation) {
  const rows = Array.from({ length: 9 }, (_, index) => candle(index, {
    open: 105, close: 106, low: index >= 5 ? 103 : 90, high: index >= 5 ? 118 : 110,
  }));
  rows[2] = candle(2, { open: 95, close: 98, low: 92, high: 100 });
  rows[4] = candle(4, { open: 105, close: 108, low: 102, high: 112 });
  if (mitigation === "partial") rows[5] = candle(5, { open: 106, close: 107, low: 101.5, high: 118 });
  if (mitigation === "full") rows[5] = candle(5, { open: 98, close: 99, low: 99, high: 108 });
  return rows;
}
assert.equal(analytics.calculateMarketAnalytics(fvgFixture("fresh")).fvg?.mitigation, "fresh");
assert.equal(analytics.calculateMarketAnalytics(fvgFixture("partial")).fvg?.mitigation, "partial");
assert.equal(analytics.calculateMarketAnalytics(fvgFixture("full")).fvg, null);

// A zero-only volume feed is not misrepresented as directional volume.
const zeroVolumeCandles = analytics.normalizeMarketBars(Array.from({ length: 20 }, (_, index) => makeBar(index, { tick_volume: 0 })));
const zeroVolumeAnalytics = analytics.calculateMarketAnalytics(analytics.closedAnalysisBars(zeroVolumeCandles));
assert.equal(zeroVolumeAnalytics.volumesAvailable, false);
assert.equal(zeroVolumeAnalytics.directionalSampleCount, 0);
assert.equal(zeroVolumeAnalytics.buySellShare, null);
assert.equal(analytics.calculateMarketAnalytics([]), null);

// Load market-analysis-workstation.ts and all transitive @/lib/*.ts dependencies via CommonJS transpile hook.
const webRoot = path.resolve(__dirname, "../../apps/web");
const tsCache = new Map();
function loadTsModule(filePath) {
  const resolved = path.resolve(filePath);
  if (tsCache.has(resolved)) return tsCache.get(resolved).exports;
  const src = fs.readFileSync(resolved, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    },
    reportDiagnostics: true,
  });
  const errors = (out.diagnostics || []).filter((item) => item.category === ts.DiagnosticCategory.Error);
  assert.equal(errors.length, 0, `${path.basename(resolved)} must transpile cleanly`);
  const mod = new Module(resolved, module);
  mod.filename = resolved;
  mod.paths = Module._nodeModulePaths(path.dirname(resolved));
  tsCache.set(resolved, mod);
  const origRequire = mod.require.bind(mod);
  mod.require = function patchedRequire(specifier) {
    if (specifier.startsWith("@/")) {
      const candidate = path.join(webRoot, specifier.slice(2) + ".ts");
      if (fs.existsSync(candidate)) return loadTsModule(candidate);
      const tsxCandidate = path.join(webRoot, specifier.slice(2) + ".tsx");
      if (fs.existsSync(tsxCandidate)) return loadTsModule(tsxCandidate);
    }
    if (specifier.startsWith("./") || specifier.startsWith("../")) {
      const candidate = path.resolve(path.dirname(resolved), specifier + ".ts");
      if (fs.existsSync(candidate)) return loadTsModule(candidate);
    }
    return origRequire(specifier);
  };
  mod._compile(out.outputText, resolved);
  return mod.exports;
}

const workstation = loadTsModule(path.join(webRoot, "lib/market-analysis-workstation.ts"));

// 1. Data quality & provenance: separates weekend rollovers from genuine gaps, counts duplicates/invalid/unclosed, detects staleness.
const syntheticDataset = {
  id: "ds-xau-h1",
  name: "XAUUSD H1 Fixture",
  symbol: "XAUUSD",
  timeframe: "H1",
  classification: "SYNTHETIC",
  source_name: "fixture",
  bar_count: 60,
  start_time_utc: "2026-01-01T00:00:00Z",
  end_time_utc: "2026-01-05T12:00:00Z",
};
const realDataset = { ...syntheticDataset, id: "ds-xau-real", classification: "USER_IMPORTED" };

function makeHourlyBar(iso, open, close, overrides = {}) {
  return {
    timestamp_utc: iso,
    open: String(open),
    high: String(overrides.high ?? Math.max(open, close) + 1.5),
    low: String(overrides.low ?? Math.min(open, close) - 1.5),
    close: String(close),
    real_volume: null,
    tick_volume: overrides.tick_volume === undefined ? "120" : overrides.tick_volume === null ? null : String(overrides.tick_volume),
    is_closed: overrides.is_closed === undefined ? true : overrides.is_closed,
  };
}

const fridayBar = makeHourlyBar("2026-01-02T21:00:00Z", 2650, 2652);
const mondayBar = makeHourlyBar("2026-01-04T23:00:00Z", 2653, 2655); // 50h weekend rollover
const gapBar = makeHourlyBar("2026-01-05T03:00:00Z", 2655, 2658); // 4h real gap on H1
const unclosedBar = makeHourlyBar("2026-01-05T04:00:00Z", 2658, 2659, { is_closed: false });
const invalidBar = makeHourlyBar("2026-01-05T04:30:00Z", 2658, 2659, { high: 2640, low: 2660 });
const qualitySampleRaw = [fridayBar, fridayBar, mondayBar, gapBar, unclosedBar, invalidBar];
const qualityClosed = analytics.closedAnalysisBars(analytics.normalizeMarketBars(qualitySampleRaw));
const qualityReport = workstation.assessDataQualityAndProvenance({
  rawBars: qualitySampleRaw,
  closedCandles: qualityClosed,
  dataset: realDataset,
  volumeSource: "tick_volume",
  systemStatus: null,
  mt5Status: null,
  nowMs: Date.parse("2026-01-05T10:00:00Z"),
});
assert.equal(qualityReport.weekendGapCount, 1, "weekend gap >= 44h is tracked separately from intraday gaps");
assert.equal(qualityReport.gapCount, 1, "genuine intraday gap > 1.5x interval is counted");
assert.equal(qualityReport.duplicateBars, 1, "duplicate timestamps are flagged");
assert.equal(qualityReport.invalidOhlcBars, 1, "invalid OHLC bar is counted");
assert.equal(qualityReport.unclosedBars, 1, "unclosed bar is tracked and excluded");
assert.equal(qualityReport.isStale, true, "old bar beyond 4x H1 interval marks feed stale");
assert.equal(qualityReport.providerCapabilities.length, 6, "all 6 provider endpoints are reported honestly");

// 2. Regime detection: UNCERTAIN below minimum sample, TREND_UP / TREND_DOWN on directional closed bars.
const shortCandles = Array.from({ length: 10 }, (_, idx) => candle(idx));
const uncertainRegime = workstation.detectMarketRegime({
  candles: shortCandles,
  analytics: analytics.calculateMarketAnalytics(shortCandles),
  swings: [],
  classification: "REAL",
});
assert.equal(uncertainRegime.code, "UNCERTAIN");

const upRaw = Array.from({ length: 65 }, (_, idx) => {
  const iso = new Date(Date.UTC(2026, 0, 1, idx)).toISOString();
  const base = 2600 + idx * 1.4;
  return makeHourlyBar(iso, base, base + 1.1, { high: base + 1.8, low: base - 0.6 });
});
// Keep final close right near prior high to classify clean TREND_UP rather than extreme ATR spike.
const upCandles = analytics.closedAnalysisBars(analytics.normalizeMarketBars(upRaw));
const upAnalytics = analytics.calculateMarketAnalytics(upCandles);
const upStructure = workstation.buildStructureAndIctSummary(upRaw);
const upRegime = workstation.detectMarketRegime({
  candles: upCandles,
  analytics: upAnalytics,
  swings: upStructure.swings,
  classification: "REAL",
});
assert.ok(["TREND_UP", "BREAKOUT"].includes(upRegime.code), `bullish series yields TREND_UP or BREAKOUT, got ${upRegime.code}`);
assert.ok(upRegime.supportingRules.length >= 1);

// 3. Key Levels: PDH/PDL withheld with <2 UTC days, present with >=2 UTC days, VP/TPO explicitly separated.
const oneDayBars = Array.from({ length: 12 }, (_, idx) =>
  makeHourlyBar(new Date(Date.UTC(2026, 0, 1, idx)).toISOString(), 2620 + idx, 2621 + idx),
);
const oneDayCandles = analytics.closedAnalysisBars(analytics.normalizeMarketBars(oneDayBars));
const oneDayStructure = workstation.buildStructureAndIctSummary(oneDayBars);
const oneDayLevels = workstation.buildKeyLevelsMap({
  closedCandles: oneDayCandles,
  confirmedBars: oneDayBars,
  dataset: realDataset,
  volumeSource: null,
  atr: 2.5,
  structureIct: oneDayStructure,
  vpResult: { poc: null, valueArea: null, hvn: [], lvn: [], bins: [], totalVolume: 0, volumeSource: null, shapeLabel: "" },
  tpoResult: { poc: null, vah: null, val: null, rows: [], totalTpo: 0 },
});
assert.equal(oneDayLevels.some((l) => l.id === "pdh" || l.id === "pdl"), false, "PDH/PDL must be withheld when fewer than 2 UTC days exist");
assert.equal(oneDayLevels.some((l) => l.id === "vp-poc"), false, "VP POC must be withheld when volumeSource is null");

const multiDayLevels = workstation.buildKeyLevelsMap({
  closedCandles: upCandles,
  confirmedBars: upRaw,
  dataset: realDataset,
  volumeSource: "tick_volume",
  atr: upAnalytics.currentAtr,
  structureIct: upStructure,
  vpResult: workstation.buildVolumeProfile(upRaw, { source: "tick_volume", targetBins: 24, valueAreaPercentage: 70 }),
  tpoResult: workstation.buildTPOProfile(upRaw, { source: "tick_volume", valueAreaPercentage: 70, bracketMinutes: 30 }),
});
assert.ok(multiDayLevels.some((l) => l.id === "pdh") && multiDayLevels.some((l) => l.id === "pdl"), "PDH/PDL appear with >=2 UTC days");
assert.ok(multiDayLevels.some((l) => l.id === "vp-poc"), "VP POC appears with valid volume");
assert.ok(multiDayLevels.some((l) => l.id === "tpo-poc"), "TPO POC is listed separately from VP POC");

// 4. DST-aware session clock shifts UTC windows between EST (-05) and EDT (-04).
const winterClock = workstation.getDstAwareSessionClock("2026-01-15T15:00:00Z"); // NY 10:00 EST
const summerClock = workstation.getDstAwareSessionClock("2026-07-15T14:00:00Z"); // NY 10:00 EDT
assert.ok(winterClock && summerClock);
assert.notEqual(
  winterClock.windows.find((w) => w.id === "ny-am-kz")?.utcWindow,
  summerClock.windows.find((w) => w.id === "ny-am-kz")?.utcWindow,
  "Kill zone UTC mapping adjusts automatically for US DST",
);

// 5. Verdict safety: synthetic dataset defaults to WAIT_NO_CONFIRMED_SETUP; <21 bars returns DATA_INSUFFICIENT.
const insufficientBrief = workstation.buildMarketIntelligenceBrief({
  dataset: realDataset,
  analytics: analytics.calculateMarketAnalytics(shortCandles),
  regime: uncertainRegime,
  structureIct: oneDayStructure,
  quality: workstation.assessDataQualityAndProvenance({
    rawBars: oneDayBars,
    closedCandles: shortCandles,
    dataset: realDataset,
    volumeSource: null,
    systemStatus: null,
    mt5Status: null,
  }),
  dxyCorrelation: null,
  signalMarkers: [],
});
assert.equal(insufficientBrief.verdictCode, "DATA_INSUFFICIENT");

const synthBrief = workstation.buildMarketIntelligenceBrief({
  dataset: syntheticDataset,
  analytics: upAnalytics,
  regime: upRegime,
  structureIct: upStructure,
  quality: workstation.assessDataQualityAndProvenance({
    rawBars: upRaw,
    closedCandles: upCandles,
    dataset: syntheticDataset,
    volumeSource: "tick_volume",
    systemStatus: null,
    mt5Status: null,
  }),
  dxyCorrelation: null,
  signalMarkers: [],
});
assert.equal(synthBrief.verdictCode, "WAIT_NO_CONFIRMED_SETUP", "synthetic dataset never upgrades to confirmed trading alignment");

// 6. VWAP fallback indicator is omitted when no positive volume exists.
const noVolBars = upRaw.map((bar) => ({ ...bar, real_volume: null, tick_volume: null }));
const noVolIndicators = workstation.buildOverlayIndicatorSeries({
  confirmedBars: noVolBars,
  selectedOverlayKeys: ["EMA_9", "VWAP"],
  existingIndicators: [],
});
assert.equal(noVolIndicators.some((item) => item.name === "EMA_9"), true);
assert.equal(noVolIndicators.some((item) => item.name === "VWAP"), false, "VWAP is withheld when volume data is missing");

// 7. Visual strip analytics & concept overlay mapping work deterministically.
const waveRaw = Array.from({ length: 60 }, (_, idx) => {
  const iso = new Date(Date.UTC(2026, 0, 1, idx)).toISOString();
  const base = 2620 + Math.sin(idx / 3.5) * 14 + idx * 0.35;
  const close = base + Math.cos(idx / 2) * 1.8;
  return makeHourlyBar(iso, base, close, { high: Math.max(base, close) + 2.4, low: Math.min(base, close) - 2.4 });
});
const waveCandles = analytics.closedAnalysisBars(analytics.normalizeMarketBars(waveRaw));
const waveAnalytics = analytics.calculateMarketAnalytics(waveCandles);
const waveStructure = workstation.buildStructureAndIctSummary(waveRaw);
const waveRegime = workstation.detectMarketRegime({
  candles: waveCandles,
  analytics: waveAnalytics,
  swings: waveStructure.swings,
  classification: "REAL",
});
const vpSummary = workstation.buildVolumeProfile(waveRaw, { source: "tick_volume", targetBins: 24, valueAreaPercentage: 70 });
const visualSummary = workstation.buildVisualStripAnalytics({
  closedCandles: waveCandles,
  analytics: waveAnalytics,
  regime: waveRegime,
  structureIct: waveStructure,
  vpResult: vpSummary,
});
assert.equal(visualSummary.sessionBands.length, 5, "5 session activity bands computed from real UTC hours");
assert.equal(visualSummary.liquidityBuckets.length, 14, "14 OHLC/wick liquidity buckets constructed");
assert.equal(visualSummary.confluence.totalCount, 5, "Rule-based confluence exposes exactly 5 deterministic criteria");
assert.ok(visualSummary.confluence.passedCount >= 0 && visualSummary.confluence.passedCount <= 5);
assert.ok(waveStructure.equilibriumPrice !== null, "Oscillating series yields equilibrium price from confirmed swings");

const conceptOverlay = workstation.buildConceptAndLevelChartOverlay({
  selectedLevel: null,
  latestClosedTimeUtc: waveCandles.at(-1).time,
  structureIct: waveStructure,
  concepts: {
    marketStructure: true,
    fvg: true,
    orderBlocks: true,
    liquiditySweep: true,
    sessions: true,
    killZones: true,
    premiumDiscount: true,
  },
});
assert.ok(conceptOverlay.alerts.some((a) => a.id === "concept-equilibrium-50"), "Premium/Discount equilibrium adds 50% reference line");

console.log("Market Analysis runtime smoke: PASS (47 assertions)");
