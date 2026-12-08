import test from "node:test";
import assert from "node:assert/strict";
import type { MarketBar } from "@/lib/types";
import {
  computeInitialVisibleRange,
  computeMarketRegime,
  computeVolumeProfile,
} from "./terminal-analytics";

function makeBar(index: number, close: number, volume = 100): MarketBar {
  return {
    timestamp_utc: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
    open: String(close - 0.5),
    high: String(close + 1.2),
    low: String(close - 1.2),
    close: String(close),
    tick_volume: String(volume),
    real_volume: String(volume * 2),
    spread: "20",
    is_closed: true,
  };
}

test("computeVolumeProfile derives ordered VAH, POC, and VAL within min/max bounds", () => {
  const bars = [
    makeBar(0, 4000, 120),
    makeBar(1, 4005, 180),
    makeBar(2, 4010, 620),
    makeBar(3, 4011, 590),
    makeBar(4, 4018, 150),
  ];
  const profile = computeVolumeProfile(bars, "tick_volume", { binCount: 18 });
  assert.ok(profile !== null);
  assert.equal(profile.bins.length, 18);
  assert.equal(profile.bins.filter((bin) => bin.isPoc).length, 1);
  assert.ok(profile.val <= profile.poc && profile.poc <= profile.vah);
  assert.ok(profile.minPrice <= profile.val && profile.vah <= profile.maxPrice);
  assert.equal(computeVolumeProfile(bars, null), null);
});

test("computeMarketRegime detects bullish, bearish, and insufficient history states", () => {
  assert.equal(computeMarketRegime([makeBar(0, 4000)]).tone, "unavailable");
  const bullishBars = Array.from({ length: 24 }, (_, idx) => makeBar(idx, 4000 + idx * 1.5));
  assert.equal(computeMarketRegime(bullishBars).tone, "bullish");
  const bearishBars = Array.from({ length: 24 }, (_, idx) => makeBar(idx, 4050 - idx * 1.5));
  assert.equal(computeMarketRegime(bearishBars).tone, "bearish");
});

test("computeInitialVisibleRange avoids cramming thousands of bars on initial chart load", () => {
  assert.equal(computeInitialVisibleRange(0), null);
  assert.deepEqual(computeInitialVisibleRange(40, 88, 4), { from: -1, to: 44 });
  assert.deepEqual(computeInitialVisibleRange(3000, 88, 4), { from: 2912, to: 3004 });
});
