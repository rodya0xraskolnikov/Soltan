#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const page = fs.readFileSync(path.join(root, "apps/web/components/terminal/FootprintPage.tsx"), "utf8");
const css = fs.readFileSync(path.join(root, "apps/web/components/terminal/FootprintPage.css"), "utf8");
const workbench = fs.readFileSync(path.join(root, "apps/web/components/QuantWorkbench.tsx"), "utf8");
const layout = fs.readFileSync(path.join(root, "apps/web/app/layout.tsx"), "utf8");

for (const phrase of [
  "Bid × Ask", "Cumulative Delta (CVD)", "Diagonal Imbalance", "Stacked Imbalance",
  "Candle POC", "Absorption", "Exhaustion", "Unfinished Auction", "Synthetic Fixture",
  "عمق بازار (DOM)", "خروجی CSV",
]) assert.ok(page.includes(phrase), `Missing Footprint UI contract: ${phrase}`);

assert.ok(workbench.includes('if (id === "footprint")'), "Footprint sidebar navigation is not wired");
assert.ok(workbench.includes("<FootprintPage />"), "Footprint component is not rendered by Workbench");
assert.ok(workbench.includes('"footprint"'), "Footprint is missing from active page state");
assert.ok(layout.includes("FootprintPage.css"), "Footprint stylesheet is not imported by the root layout");
assert.ok(css.includes("@media (max-width: 780px)"), "Tablet/mobile responsive rules are missing");
assert.ok(css.includes(".is-footprint-page"), "Page shell styling is not scoped to the Footprint route");

console.log("Footprint UI contract smoke: PASS (17 assertions)");
