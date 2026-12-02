#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const webRoot = process.cwd();
const output = fs.mkdtempSync(path.join(os.tmpdir(), "qt-ict-analysis-"));

try {
  const localCompiler = path.join(webRoot, "node_modules/typescript/bin/tsc");
  const compilerCommand = fs.existsSync(localCompiler) ? process.execPath : "tsc";
  const compilerArgs = fs.existsSync(localCompiler) ? [localCompiler] : [];
  compilerArgs.push(
    "lib/ict-analysis.ts",
    "--outDir", output,
    "--target", "ES2022",
    "--module", "commonjs",
    "--moduleResolution", "node",
    "--skipLibCheck",
    "--strict",
  );
  execFileSync(compilerCommand, compilerArgs, { cwd: webRoot, stdio: "inherit" });

  const { analyzeICTBars, normalizeICTBars, buildICTVolumeProfile } = require(path.join(output, "ict-analysis.js"));
  const bars = [];
  const add = (index, open, high, low, close, tickVolume = 100 + index) => {
    bars.push({
      timestamp_utc: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
      open,
      high,
      low,
      close,
      tick_volume: tickVolume,
      real_volume: null,
    });
  };

  let previousClose = 100;
  for (let index = 0; index < 10; index += 1) {
    const close = 100 + index * 0.15 + Math.sin(index * 0.8) * 0.8;
    add(index, previousClose, Math.max(previousClose, close) + 0.4, Math.min(previousClose, close) - 0.4, close);
    previousClose = close;
  }
  add(10, 102, 106, 101, 103);
  add(11, 103, 104, 101, 102);
  add(12, 102, 103, 100, 101);
  add(13, 106.5, 109, 106, 108);
  add(14, 108, 110, 107, 109);
  add(15, 108, 109, 105, 106);
  add(16, 99, 102, 95, 98);
  add(17, 98, 101, 96, 99);
  add(18, 99, 103, 97, 102);
  add(19, 100, 103, 94, 96);
  add(20, 96, 100, 95, 99);
  add(21, 99, 101, 98, 100);
  add(22, 100, 102, 99, 101);
  add(23, 101, 103, 100, 102);

  const invalid = {
    ...bars[4],
    timestamp_utc: new Date(Date.UTC(2026, 0, 1, 0, 24)).toISOString(),
    high: 1,
    low: 3,
    open: 2,
    close: 2,
  };
  const result = analyzeICTBars([...bars].reverse(), "H1");
  const prefix = analyzeICTBars(bars.filter((bar) => bar.timestamp_utc <= bars[19].timestamp_utc), "H1");
  const visibleProfile = buildICTVolumeProfile(result.candles.slice(-12), 24);
  const expectedVolume = result.candles.slice(-96).reduce((sum, candle) => sum + (candle.volume ?? 0), 0);
  const actualVolume = result.profile.reduce((sum, bin) => sum + bin.volume, 0);

  assert.equal(result.candles.every((candle, index) => index === 0 || result.candles[index - 1].time <= candle.time), true, "bars normalize chronologically");
  assert.equal(normalizeICTBars([...bars, invalid]).length, bars.length, "malformed OHLC is rejected");
  assert.equal(result.structureEvents.some((event) => event.index === 13 && event.direction === "bullish" && event.label === "BOS"), true, "bullish BOS is detected");
  assert.equal(result.structureEvents.some((event) => event.label === "CHoCH"), true, "direction change is classified as CHoCH");
  assert.equal(result.zones.some((zone) => zone.kind === "FVG" && zone.direction === "bullish" && zone.index === 13), true, "three-candle bullish FVG is detected");
  assert.equal(result.zones.some((zone) => zone.kind === "OB" && zone.direction === "bullish"), true, "bullish order block is derived from the pre-break candle");
  assert.equal(result.liquiditySweeps.some((sweep) => sweep.index === 19 && sweep.side === "sell-side" && sweep.direction === "bullish"), true, "sell-side liquidity sweep requires wick-through and close-back");
  assert.deepEqual(result.structureEvents.filter((event) => event.index <= 19), prefix.structureEvents, "structure events are stable when future bars are added");
  assert.equal(result.volumeSource, "tick_volume", "volume provenance is retained");
  assert.ok(Math.abs(actualVolume - expectedVolume) < 1e-7, "range-distributed profile conserves source volume");
  assert.equal(visibleProfile.bins.length, 24, "zoom-window profile uses the requested number of bins");
  assert.ok(visibleProfile.valueArea, "zoom-window profile returns a value area");
  assert.ok(result.setups.length > 0, "structural zones generate candidate trade ideas");
  assert.equal(result.setups.every((setup) => !Object.prototype.hasOwnProperty.call(setup, "confidence")), true, "uncalibrated confidence is not fabricated");

  console.log("ICT Analysis runtime smoke: PASS (12 assertions)");
} finally {
  fs.rmSync(output, { recursive: true, force: true });
}
