"use client";

import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { MarketBar } from "@/lib/types";

type Props = {
  bars: MarketBar[];
  volumeSource: "real_volume" | "tick_volume" | null;
  symbol: string;
  timeframe: string;
  indicators: string[];
};

type Bin = { width: number; price: number; volume: number; isPoc: boolean };
type Profile = { bins: Bin[]; min: number; max: number; vah: number; val: number; poc: number };
type Zone = { kind: "fvg" | "order-block"; direction: "bullish" | "bearish"; lower: number; upper: number; index: number };
type StructureBreak = { direction: "bullish" | "bearish"; price: number; index: number };
type LiquidityLevel = { kind: "highs" | "lows"; price: number; index: number };

function buildProfile(bars: MarketBar[], source: Props["volumeSource"]): Profile | null {
  if (!source || bars.length < 4) return null;
  const sample = bars;
  const min = Math.min(...sample.map((bar) => Number(bar.low)));
  const max = Math.max(...sample.map((bar) => Number(bar.high)));
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return null;
  const count = 28;
  const step = (max - min) / count;
  const values = Array.from({ length: count }, () => 0);
  for (const bar of sample) {
    const volume = Number(bar[source] ?? 0);
    if (!Number.isFinite(volume) || volume <= 0) continue;
    const low = Math.max(0, Math.min(count - 1, Math.floor((Number(bar.low) - min) / step)));
    const high = Math.max(0, Math.min(count - 1, Math.floor((Number(bar.high) - min) / step)));
    for (let index = low; index <= high; index += 1) values[index] += volume / Math.max(1, high - low + 1);
  }
  const peak = Math.max(...values);
  const poc = values.indexOf(peak);
  if (peak <= 0 || poc < 0) return null;
  const target = values.reduce((sum, value) => sum + value, 0) * 0.7;
  let lowIndex = poc;
  let highIndex = poc;
  let accumulated = values[poc];
  while (accumulated < target && (lowIndex > 0 || highIndex < count - 1)) {
    const lower = lowIndex > 0 ? values[lowIndex - 1] : -1;
    const upper = highIndex < count - 1 ? values[highIndex + 1] : -1;
    if (upper >= lower && highIndex < count - 1) { highIndex += 1; accumulated += values[highIndex]; }
    else if (lowIndex > 0) { lowIndex -= 1; accumulated += values[lowIndex]; }
    else break;
  }
  return {
    bins: values.map((volume, index) => ({ width: Math.max(2, (volume / peak) * 100), price: min + (index + 0.5) * step, volume, isPoc: index === poc })).reverse(),
    min, max,
    poc: min + (poc + 0.5) * step,
    vah: min + (highIndex + 1) * step,
    val: min + lowIndex * step,
  };
}

function finite(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function detectZones(bars: MarketBar[]): { fvg: Zone | null; orderBlock: Zone | null; structure: StructureBreak | null; liquidity: LiquidityLevel[] } {
  const start = Math.max(0, bars.length - 240);
  let fvg: Zone | null = null;
  const bullishBlocks: Zone[] = [];
  const bearishBlocks: Zone[] = [];
  let structure: StructureBreak | null = null;
  const lookback = 20;

  // These visual overlays follow the corresponding deterministic OHLC rules in
  // app/domain/signals.py. They are annotations, not an independent signal engine.
  for (let index = Math.max(lookback, start + 2); index < bars.length; index += 1) {
    const current = bars[index];
    const currentOpen = finite(current.open);
    const currentClose = finite(current.close);
    const currentHigh = finite(current.high);
    const currentLow = finite(current.low);
    const twoBackHigh = finite(bars[index - 2]?.high);
    const twoBackLow = finite(bars[index - 2]?.low);
    if ([currentOpen, currentClose, currentHigh, currentLow, twoBackHigh, twoBackLow].some((value) => value === null)) continue;

    if (currentLow! > twoBackHigh!) {
      fvg = { kind: "fvg", direction: "bullish", lower: twoBackHigh!, upper: currentLow!, index };
    } else if (currentHigh! < twoBackLow!) {
      fvg = { kind: "fvg", direction: "bearish", lower: currentHigh!, upper: twoBackLow!, index };
    }

    const prior = bars.slice(index - lookback, index);
    const priorHigh = Math.max(...prior.map((bar) => Number(bar.high)));
    const priorLow = Math.min(...prior.map((bar) => Number(bar.low)));

    if (currentClose! > priorHigh && currentClose! > currentOpen!) {
      let originIndex = -1;
      for (let candidate = prior.length - 1; candidate >= 0; candidate -= 1) {
        if (Number(prior[candidate].close) < Number(prior[candidate].open)) { originIndex = candidate; break; }
      }
      if (originIndex >= 0) {
        const origin = prior[originIndex];
        bullishBlocks.push({ kind: "order-block", direction: "bullish", lower: Number(origin.low), upper: Number(origin.open), index: index - lookback + originIndex });
      }
      structure = { direction: "bullish", price: priorHigh, index };
    } else if (currentClose! < priorLow && currentClose! < currentOpen!) {
      let originIndex = -1;
      for (let candidate = prior.length - 1; candidate >= 0; candidate -= 1) {
        if (Number(prior[candidate].close) > Number(prior[candidate].open)) { originIndex = candidate; break; }
      }
      if (originIndex >= 0) {
        const origin = prior[originIndex];
        bearishBlocks.push({ kind: "order-block", direction: "bearish", lower: Number(origin.open), upper: Number(origin.high), index: index - lookback + originIndex });
      }
      structure = { direction: "bearish", price: priorLow, index };
    }
  }

  const lastClose = finite(bars[bars.length - 1]?.close);
  const orderBlocks = [...bullishBlocks, ...bearishBlocks].sort((left, right) => left.index - right.index);
  const orderBlock = orderBlocks.reverse().find((zone) => lastClose === null || (zone.direction === "bullish" ? lastClose >= zone.lower : lastClose <= zone.upper)) ?? null;

  const prior = bars.slice(-21, -1);
  const atrWindow = bars.slice(-14).map((bar, index, window) => {
    const previousClose = Number(index === 0 ? bars[bars.length - 15]?.close ?? bar.close : window[index - 1].close);
    const high = Number(bar.high);
    const low = Number(bar.low);
    return Math.max(high - low, Math.abs(high - previousClose), Math.abs(low - previousClose));
  });
  const atr = atrWindow.length === 14 ? atrWindow.reduce((sum, value) => sum + value, 0) / 14 : 0;
  const tolerance = atr * 0.25;
  const startIndex = Math.max(0, bars.length - 21);
  const highs = prior.map((bar, index) => ({ value: Number(bar.high), index: startIndex + index }));
  const lows = prior.map((bar, index) => ({ value: Number(bar.low), index: startIndex + index }));
  const findEqualLevel = (values: Array<{ value: number; index: number }>, kind: LiquidityLevel["kind"]): LiquidityLevel | null => {
    const sorted = [...values].sort((left, right) => left.value - right.value);
    const pairs = sorted.slice(1).map((current, index) => [sorted[index], current] as const);
    const pair = [...pairs].reverse().find(([left, right]) => tolerance > 0 && right.value - left.value <= tolerance);
    if (!pair) return null;
    return { kind, price: (pair[0].value + pair[1].value) / 2, index: Math.max(pair[0].index, pair[1].index) };
  };
  const liquidity = [findEqualLevel(highs, "highs"), findEqualLevel(lows, "lows")].filter((item): item is LiquidityLevel => item !== null);
  return { fvg, orderBlock, structure, liquidity };
}

const format = (value: string | number | null | undefined) => {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";
};

function clampPercent(value: number): number { return Math.max(2, Math.min(98, value)); }

function priceToPlotPercent(price: number, min: number, max: number): number {
  const span = Math.max(max - min, Number.EPSILON);
  // Matches the 12% top / bottom scale margins configured on the chart series.
  return clampPercent(12 + ((max - price) / span) * 76);
}

function zoneStyle(zone: Zone, bars: MarketBar[], min: number, max: number): CSSProperties {
  const top = priceToPlotPercent(zone.upper, min, max);
  const bottom = priceToPlotPercent(zone.lower, min, max);
  const left = clampPercent((zone.index / Math.max(1, bars.length - 1)) * 100);
  return {
    top: `${Math.min(top, bottom)}%`,
    height: `${Math.max(2, Math.abs(bottom - top))}%`,
    left: `${left}%`,
    width: `${Math.max(7, 96 - left)}%`,
  };
}

export function ReferenceChartOverlays({ bars, volumeSource, symbol, timeframe, indicators }: Props) {
  const profile = useMemo(() => buildProfile(bars, volumeSource), [bars, volumeSource]);
  const detections = useMemo(() => detectZones(bars), [bars]);
  const last = bars[bars.length - 1];
  const previous = bars[bars.length - 2];
  const delta = last && previous ? Number(last.close) - Number(previous.close) : null;
  const displayRange = bars;
  const minPrice = displayRange.length ? Math.min(...displayRange.map((bar) => Number(bar.low))) : 0;
  const maxPrice = displayRange.length ? Math.max(...displayRange.map((bar) => Number(bar.high))) : 0;
  const validRange = Number.isFinite(minPrice) && Number.isFinite(maxPrice) && maxPrice > minPrice;
  const fvg = detections.fvg;
  const orderBlock = detections.orderBlock;
  const structure = detections.structure;
  const layers = [
    { label: "Market Structure", color: "#10B981", active: Boolean(structure) },
    { label: "Order Blocks", color: "#F43F5E", active: Boolean(orderBlock) },
    { label: "Fair Value Gap", color: "#818CF8", active: Boolean(fvg) },
    { label: "Liquidity Zones", color: "#F5C451", active: detections.liquidity.length > 0 },
    { label: "Volume Profile", color: "#22D3EE", active: Boolean(profile?.bins.length) },
    { label: "VWAP", color: "#38BDF8", active: indicators.includes("VWAP") },
  ];

  return (
    <>
      <div className="reference-chart-information" dir="ltr">
        <strong>{symbol} · {timeframe} · FX</strong>
        {last ? <span className="reference-chart-ohlc">
          {([["O", last.open], ["H", last.high], ["L", last.low], ["C", last.close]] as const).map(([label, value]) => <span key={label}><i>{label}</i> <b>{format(value)}</b></span>)}
          {delta !== null ? <b className={delta >= 0 ? "is-positive" : "is-negative"}>{delta >= 0 ? "+" : "−"}{format(Math.abs(delta))} ({previous && Number(previous.close) !== 0 ? `${delta >= 0 ? "+" : "−"}${Math.abs((delta / Number(previous.close)) * 100).toFixed(2)}%` : "—"})</b> : null}
        </span> : <span>Waiting for market data</span>}
      </div>
      <div className="reference-chart-layer-legend" aria-label="Analysis layers">
        {layers.map((layer) => <div key={layer.label} className={!layer.active ? "is-inactive" : ""}><i style={{ background: layer.color }}/><span>{layer.label}</span>{!layer.active ? <small>—</small> : null}</div>)}
      </div>
      {validRange ? <div className="reference-chart-analysis-overlay" aria-label="OHLC-derived analysis annotations">
        {fvg ? <div className={`reference-analysis-zone is-fvg is-${fvg.direction}`} style={zoneStyle(fvg, bars, minPrice, maxPrice)} title={`FVG · ${fvg.direction} · OHLC three-candle gap: ${format(fvg.lower)}–${format(fvg.upper)}`}><b>FVG</b></div> : null}
        {orderBlock ? <div className={`reference-analysis-zone is-order-block is-${orderBlock.direction}`} style={zoneStyle(orderBlock, bars, minPrice, maxPrice)} title={`Order Block · ${orderBlock.direction} · last opposite candle before a 20-bar close breakout: ${format(orderBlock.lower)}–${format(orderBlock.upper)}`}><b>OB</b></div> : null}
        {structure ? <div className={`reference-analysis-structure is-${structure.direction}`} style={{ top: `${priceToPlotPercent(structure.price, minPrice, maxPrice)}%`, left: `${clampPercent((structure.index / Math.max(1, bars.length - 1)) * 100)}%` }} title={`20-bar close breakout level: ${format(structure.price)}`}><span>BOS</span></div> : null}
        {detections.liquidity.map((level) => <div key={level.kind} className={`reference-analysis-liquidity is-${level.kind}`} style={{ top: `${priceToPlotPercent(level.price, minPrice, maxPrice)}%` }} title={`Equal ${level.kind === "highs" ? "highs" : "lows"} candidate · ATR × 0.25 tolerance · ${format(level.price)}`}><span>{level.kind === "highs" ? "BSL" : "SSL"}</span></div>)}
      </div> : null}
      {profile?.bins.length ? <div className="reference-chart-profile-overlay" aria-label={`Estimated volume profile derived from ${volumeSource}`}>
        <span className="reference-chart-profile-label">VP · EST</span>
        {profile.bins.map((bin, index) => <i key={index} className={bin.isPoc ? "is-poc" : ""} style={{ width: `${bin.width}%` }} title={`${format(bin.price)} · ${Math.round(bin.volume).toLocaleString("en-US")}`}/>) }
        <span className="reference-chart-profile-level is-vah" style={{ top: `${priceToPlotPercent(profile.vah, minPrice, maxPrice)}%` }}>VAH {format(profile.vah)}</span>
        <span className="reference-chart-profile-level is-poc" style={{ top: `${priceToPlotPercent(profile.poc, minPrice, maxPrice)}%` }}>POC {format(profile.poc)}</span>
        <span className="reference-chart-profile-level is-val" style={{ top: `${priceToPlotPercent(profile.val, minPrice, maxPrice)}%` }}>VAL {format(profile.val)}</span>
      </div> : null}
      {profile?.bins.length ? <div className="reference-chart-volume-note">{volumeSource === "real_volume" ? "Broker volume · estimated price allocation" : "Tick volume · estimated price allocation"}</div> : null}
    </>
  );
}
