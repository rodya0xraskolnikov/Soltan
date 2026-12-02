#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const localCompiler = path.resolve(__dirname, "../../apps/web/node_modules/typescript");
const globalCompiler = "/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript";
const ts = require(fs.existsSync(localCompiler) ? localCompiler : globalCompiler);

const sourcePath = path.resolve(__dirname, "../../apps/web/lib/volume-profile-engine.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, strict: true },
  fileName: sourcePath,
  reportDiagnostics: true,
});
const syntaxErrors = (compiled.diagnostics || []).filter((item) => item.category === ts.DiagnosticCategory.Error);
assert.equal(syntaxErrors.length, 0, syntaxErrors.map((item) => ts.flattenDiagnosticMessageText(item.messageText, "\n")).join("\n"));

const exportsObject = {};
new Function("exports", compiled.outputText)(exportsObject);
const {
  normalizeVolumeBars,
  filterVolumeProfileBars,
  buildVolumeProfile,
  buildDailyProfileHistory,
  buildTPOProfile,
  compareVolumeProfiles,
} = exportsObject;

const makeBar = (time, price, volume = 100, extra = {}) => ({
  timestamp_utc: time,
  open: String(price - 0.15),
  high: String(price + 0.35),
  low: String(price - 0.35),
  close: String(price + 0.1),
  real_volume: null,
  tick_volume: String(volume),
  spread: "0.1",
  is_closed: true,
  ...extra,
});

const data = [];
for (let day = 1; day <= 3; day += 1) {
  for (let hour = 0; hour < 24; hour += 1) {
    const index = (day - 1) * 24 + hour;
    const base = 4010 + Math.sin(index / 3) * 2.4 + Math.cos(index / 6) * 1.1;
    const volume = hour >= 8 && hour < 17 ? 180 + (index % 7) * 12 : 80 + (index % 5) * 9;
    data.push(makeBar(new Date(Date.UTC(2026, 10, day, hour)).toISOString(), base, volume));
  }
}

const normalized = normalizeVolumeBars([...data].reverse());
assert.equal(normalized.length, data.length, "all valid OHLC bars normalize");
assert.equal(normalized[0].time < normalized[normalized.length - 1].time, true, "bars are sorted chronologically");
assert.equal(normalized.every((bar) => bar.volumeSource === "tick_volume"), true, "one consistent tick-volume source is selected");

const malformed = makeBar(new Date(Date.UTC(2026, 10, 4, 1)).toISOString(), 4010, 100, { high: "3990", low: "4020" });
assert.equal(normalizeVolumeBars([...data, malformed]).length, data.length, "malformed OHLC is rejected");

const profile = buildVolumeProfile(data, { type: "visible_range", visibleRange: { start: 0, end: data.length }, valueAreaPercentage: 70, rowSizeTicks: 2, targetBins: 96 });
assert.equal(profile.source, "tick_volume", "tick-volume provenance is retained");
assert.match(profile.sourceLabel, /حجم تیک بروکر.*تخصیص قیمت برآوردی/, "tick volume and OHLC price allocation are clearly labeled");
assert.equal(profile.marketType, "unknown", "market type is not guessed by the engine");
assert.ok(profile.totalVolume > 0, "profile has positive aggregated volume");
const sourceVolume = data.reduce((sum, bar) => sum + Number(bar.tick_volume), 0);
assert.ok(Math.abs(profile.totalVolume - sourceVolume) < 1e-6, "OHLC range allocation conserves total source volume");
assert.ok(profile.bins.length <= 180, "bin count is capped");
assert.ok(profile.poc !== null && profile.valueArea, "POC and value area are calculated");
assert.equal(profile.pocVolume, Math.max(...profile.bins.map((bin) => bin.volume)), "POC has the maximum volume bin");
assert.ok(profile.valueArea.percentage >= 70 - 1e-8, "value area reaches the requested target");
assert.ok(profile.bins.every((bin) => Math.abs(bin.percentageOfTotal - (bin.volume / profile.totalVolume * 100)) < 1e-7), "each bin percentage matches total volume");

const range = filterVolumeProfileBars(normalized, { type: "visible_range", visibleRange: { start: 10, end: 20 } });
assert.equal(range.length, 10, "visible-range filtering uses the selected indexes");
const fixed = filterVolumeProfileBars(normalized, { type: "fixed_range", fixedRange: { startTime: data[4].timestamp_utc, endTime: data[9].timestamp_utc } });
assert.equal(fixed.length, 6, "fixed range includes both boundary timestamps");
const anchored = filterVolumeProfileBars(normalized, { type: "anchored", anchorTime: data[30].timestamp_utc });
assert.equal(anchored.length, data.length - 30, "anchored profile starts at the requested timestamp");
const composite = filterVolumeProfileBars(normalized, { type: "composite", fixedRange: { startTime: data[24].timestamp_utc, endTime: data[47].timestamp_utc } });
assert.equal(composite.length, 24, "composite profile uses its selected date range");

const london = filterVolumeProfileBars(normalized, { type: "session", session: "london" });
assert.equal(london.length, 9, "London profile is scoped to the latest UTC date");
const latestDateBars = normalized.filter((bar) => bar.time.startsWith("2026-11-03"));
assert.equal(london.every((bar) => bar.time.startsWith("2026-11-03")), true, "session selection does not fall back to a previous day");
assert.equal(filterVolumeProfileBars(latestDateBars.slice(0, 7), { type: "session", session: "new-york" }).length, 0, "missing current session returns empty instead of stale previous session");

const daily = buildVolumeProfile(data, { type: "daily" });
const weekly = buildVolumeProfile(data, { type: "weekly" });
const monthly = buildVolumeProfile(data, { type: "monthly" });
assert.ok(daily.totalVolume > 0 && weekly.totalVolume > 0 && monthly.totalVolume > 0, "daily, weekly and monthly profiles are produced");
assert.equal(buildDailyProfileHistory(data, {}, 5).length, 3, "daily profile history returns each available day");

const tpo = buildTPOProfile(data, { rowSizeTicks: 2, valueAreaPercentage: 70 });
assert.ok(tpo.totalTpo > 0 && tpo.poc !== null && tpo.vah !== null && tpo.val !== null, "TPO is calculated independently of volume");
const noVolume = data.map((bar) => ({ ...bar, tick_volume: null, real_volume: null }));
assert.equal(buildVolumeProfile(noVolume).source, "unavailable", "no source volume is not fabricated");
assert.ok(buildTPOProfile(noVolume).totalTpo > 0, "TPO remains available from time-at-price even when volume is absent");
const bracketBars = [0, 5, 10].map((minute) => makeBar(new Date(Date.UTC(2026, 10, 5, 10, minute)).toISOString(), 4010, 100));
const tpo30 = buildTPOProfile(bracketBars, { bracketMinutes: 15, rowSizeTicks: 1 });
const tpo5 = buildTPOProfile(bracketBars, { bracketMinutes: 5, rowSizeTicks: 1 });
assert.ok(tpo5.totalTpo > tpo30.totalTpo, "TPO counts each configured time bracket once, rather than each source candle");

const comparison = compareVolumeProfiles([{ label: "Daily", result: daily }, { label: "Weekly", result: weekly }]);
assert.equal(comparison.length, 2, "profile comparison preserves selected profiles");
assert.ok(comparison.every((item) => item.normalizedBins.every((value) => value >= 0 && value <= 1)), "comparison bins are normalized safely");

console.log("Volume Profile engine smoke: PASS (27 assertions)");
