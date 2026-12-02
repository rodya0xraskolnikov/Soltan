#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const localCompiler = path.resolve(__dirname, "../../apps/web/node_modules/typescript");
const ts = require(fs.existsSync(localCompiler) ? localCompiler : "typescript");

const sourcePath = path.resolve(__dirname, "../../apps/web/lib/price-action-engine.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.CommonJS,
    strict: true,
  },
  fileName: sourcePath,
  reportDiagnostics: true,
});
const syntaxErrors = (compiled.diagnostics || []).filter((item) => item.category === ts.DiagnosticCategory.Error);
assert.equal(syntaxErrors.length, 0, syntaxErrors.map((item) => ts.flattenDiagnosticMessageText(item.messageText, "\n")).join("\n"));

const moduleExports = {};
new Function("exports", compiled.outputText)(moduleExports);
const {
  toPriceActionCandles,
  average,
  calculateATR,
  detectConfirmedSwings,
  normalizePriceShape,
  comparePriceShapes,
  scanHistoricalPriceShapes,
  classifyLastCandle,
} = moduleExports;

const makeBar = (index, open, high, low, close, extra = {}) => ({
  timestamp_utc: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
  open,
  high,
  low,
  close,
  tick_volume: 100 + index,
  real_volume: null,
  is_closed: true,
  ...extra,
});

const bars = [
  makeBar(0, 100, 102, 99, 101), makeBar(1, 101, 103, 100, 102),
  makeBar(2, 102, 104, 101, 103), makeBar(3, 103, 104, 98, 99),
  makeBar(4, 99, 101, 97, 100), makeBar(5, 100, 105, 99, 104),
  makeBar(6, 104, 106, 103, 105), makeBar(7, 105, 107, 104, 106),
  makeBar(8, 106, 108, 105, 107), makeBar(9, 107, 109, 106, 108),
  makeBar(10, 108, 109, 104, 105), makeBar(11, 105, 107, 103, 106),
  makeBar(12, 106, 110, 105, 109), makeBar(13, 109, 111, 108, 110),
  makeBar(14, 110, 112, 109, 111), makeBar(15, 111, 113, 110, 112),
  makeBar(16, 112, 114, 111, 113), makeBar(17, 113, 115, 112, 114),
  makeBar(18, 114, 116, 113, 115), makeBar(19, 115, 117, 114, 116),
  makeBar(20, 116, 118, 115, 117), makeBar(21, 117, 119, 116, 118),
];

const normalized = toPriceActionCandles([...bars, makeBar(22, 118, 120, 117, 119, { is_closed: false }), makeBar(23, 120, 118, 121, 119)]);
assert.equal(normalized.length, bars.length, "forming and malformed candles are excluded");
assert.equal(normalized.every((item) => item.isClosed === true), true, "closed state is retained");
assert.ok(Number.isFinite(calculateATR(normalized, 14)), "ATR is calculated from a complete window");
assert.ok(Number.isNaN(calculateATR(normalized.slice(0, 10), 14)), "ATR avoids fabricated values for incomplete windows");
assert.equal(average([2, 4, 6]), 4, "average helper is deterministic");

const swingBars = [
  makeBar(0, 10, 11, 9, 10), makeBar(1, 10, 12, 9, 11), makeBar(2, 11, 15, 10, 12),
  makeBar(3, 12, 13, 8, 9), makeBar(4, 9, 12, 7, 10), makeBar(5, 10, 12, 8, 11),
  makeBar(6, 11, 13, 9, 12), makeBar(7, 12, 12, 10, 11),
];
const swingCandles = toPriceActionCandles(swingBars);
const pivots = detectConfirmedSwings(swingCandles, 2);
assert.ok(pivots.some((pivot) => pivot.index === 2 && pivot.type === "high"), "confirmed swing high is detected");
assert.equal(detectConfirmedSwings(swingCandles.slice(0, 4), 2).some((pivot) => pivot.index === 2), false, "a pivot is not emitted until right-side confirmation exists");

const rising = Array.from({ length: 24 }, (_, index) => 100 + index + Math.sin(index * 0.7));
const falling = [...rising].map((value, index) => 200 - (value - 100) - index * 0.15);
const risingShape = normalizePriceShape(rising);
const fallingShape = normalizePriceShape(falling);
assert.ok(risingShape && fallingShape, "valid price paths are normalized");
assert.ok(comparePriceShapes(risingShape, risingShape) > 99, "identical structures score near 100 percent");
assert.ok(comparePriceShapes(risingShape, fallingShape) < 10, "opposite directional structure scores low");
assert.equal(normalizePriceShape(Array(24).fill(100)), null, "flat paths are excluded from pattern matching");

const repeatedPatternBars = [...rising, ...rising].map((close, index) => makeBar(index, close - 0.2, close + 0.5, close - 0.5, close));
const repeatedCandles = toPriceActionCandles(repeatedPatternBars);
const sampleStart = repeatedCandles[0].time;
const sampleEnd = repeatedCandles[23].time;
const pattern = {
  id: "pattern-1", name: "نمونه صعودی", timeframe: "H1", template: risingShape, minSimilarity: 70,
  sourceDatasetId: "dataset-1", sourceStartTime: sampleStart, sourceEndTime: sampleEnd,
};
const matches = scanHistoricalPriceShapes(repeatedCandles, [pattern], "dataset-1", "H1");
assert.equal(matches.length, 1, "a second non-overlapping historical occurrence is found");
assert.ok(matches[0].start >= 24, "the originating sample range is excluded");
assert.equal(scanHistoricalPriceShapes(repeatedCandles, [pattern], "dataset-1", "M15").length, 0, "matching does not silently mix timeframes");
assert.equal(scanHistoricalPriceShapes(repeatedCandles.slice(0, 24), [pattern], "dataset-1", "H1").length, 0, "the source sample cannot match itself");

assert.equal(classifyLastCandle(normalized.slice(0, 1)), "داده کافی نیست", "candle classifier handles insufficient history");
assert.match(classifyLastCandle(normalized), /کندل|دوجی|چکش|ستاره/, "last candle receives a descriptive classification");

console.log("Price Action engine smoke: PASS (15 assertions)");
