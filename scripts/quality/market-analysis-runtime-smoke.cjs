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

console.log("Market Analysis runtime smoke: PASS (26 assertions)");
