"use client";

import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { MarketBar } from "@/lib/types";
import { computeVolumeProfile } from "@/lib/terminal-analytics";

type Props = {
  bars: MarketBar[];
  volumeSource: "real_volume" | "tick_volume" | null;
  symbol: string;
  timeframe: string;
  indicators: string[];
};

type Zone = { kind: "fvg" | "order-block"; direction: "bullish" | "bearish"; lower: number; upper: number; index: number };
type StructureBreak = { direction: "bullish" | "bearish"; price: number; index: number };
type LiquidityLevel = { kind: "highs" | "lows"; price: number; index: number };

function finite(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function detectZones(bars: MarketBar[]): { fvg: Zone | null; orderBlocks: Zone[]; structures: StructureBreak[]; liquidity: LiquidityLevel[] } {
  const start = Math.max(0, bars.length - 240);
  let fvg: Zone | null = null;
  const bullishBlocks: Zone[] = [];
  const bearishBlocks: Zone[] = [];
  const structures: StructureBreak[] = [];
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
      structures.push({ direction: "bullish", price: priorHigh, index });
    } else if (currentClose! < priorLow && currentClose! < currentOpen!) {
      let originIndex = -1;
      for (let candidate = prior.length - 1; candidate >= 0; candidate -= 1) {
        if (Number(prior[candidate].close) > Number(prior[candidate].open)) { originIndex = candidate; break; }
      }
      if (originIndex >= 0) {
        const origin = prior[originIndex];
        bearishBlocks.push({ kind: "order-block", direction: "bearish", lower: Number(origin.open), upper: Number(origin.high), index: index - lookback + originIndex });
      }
      structures.push({ direction: "bearish", price: priorLow, index });
    }
  }

  const lastClose = finite(bars[bars.length - 1]?.close);
  const orderBlocks = [...bullishBlocks, ...bearishBlocks]
    .sort((left, right) => left.index - right.index)
    .filter((zone) => lastClose === null || (zone.direction === "bullish" ? lastClose >= zone.lower : lastClose <= zone.upper))
    .slice(-5);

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
  return { fvg, orderBlocks, structures: structures.slice(-3), liquidity };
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

function zoneStyle(zone: Zone, sampleBars: MarketBar[], sampleStartIndex: number, min: number, max: number): CSSProperties {
  const top = priceToPlotPercent(zone.upper, min, max);
  const bottom = priceToPlotPercent(zone.lower, min, max);
  const relativeIndex = Math.max(0, zone.index - sampleStartIndex);
  const left = clampPercent((relativeIndex / Math.max(1, sampleBars.length - 1)) * 92);
  return {
    top: `${Math.min(top, bottom)}%`,
    height: `${Math.max(2.5, Math.abs(bottom - top))}%`,
    left: `${left}%`,
    width: `${Math.max(7, 90 - left)}%`,
  };
}

export function ReferenceChartOverlays({ bars, volumeSource, symbol, timeframe, indicators }: Props) {
  const visibleCount = 90;
  const visibleStart = Math.max(0, bars.length - visibleCount);
  const displayRange = useMemo(() => bars.slice(visibleStart), [bars, visibleStart]);
  const profile = useMemo(
    () => computeVolumeProfile(bars, volumeSource, { binCount: 28, maxSampleBars: 90 }),
    [bars, volumeSource],
  );
  const profileBins = useMemo(() => (profile ? [...profile.bins].reverse() : []), [profile]);
  const detections = useMemo(() => detectZones(bars), [bars]);
  const last = bars[bars.length - 1];
  const previous = bars[bars.length - 2];
  const delta = last && previous ? Number(last.close) - Number(previous.close) : null;
  const minPrice = displayRange.length ? Math.min(...displayRange.map((bar) => Number(bar.low))) : 0;
  const maxPrice = displayRange.length ? Math.max(...displayRange.map((bar) => Number(bar.high))) : 0;
  const validRange = Number.isFinite(minPrice) && Number.isFinite(maxPrice) && maxPrice > minPrice;
  const fvg = detections.fvg;
  const orderBlocks = detections.orderBlocks;
  const structures = detections.structures.filter((item) => item.index >= visibleStart);
  const layers = [
    { label: "Market Structure", color: "#10B981", active: structures.length > 0 },
    { label: "Order Blocks", color: "#F43F5E", active: orderBlocks.some((zone) => zone.index >= visibleStart) },
    { label: "Fair Value Gap", color: "#818CF8", active: Boolean(fvg) },
    { label: "Liquidity Zones", color: "#F5C451", active: detections.liquidity.length > 0 },
    { label: "Volume Profile", color: "#22D3EE", active: Boolean(profileBins.length) },
    { label: "VWAP", color: "#38BDF8", active: indicators.includes("VWAP") },
  ];

  const clampedPct = (value: number) => Math.max(9, Math.min(91, priceToPlotPercent(value, minPrice, maxPrice)));

  return (
    <>
      <div className="reference-chart-information" dir="ltr">
        <strong>{symbol} · {timeframe} · FX</strong>
        {last ? <span className="reference-chart-ohlc">
          {([["O", last.open], ["H", last.high], ["L", last.low], ["C", last.close]] as const).map(([label, value]) => <span key={label}><i>{label}</i> <b>{format(value)}</b></span>)}
          {delta !== null ? <b className={delta >= 0 ? "is-positive" : "is-negative"}>{delta >= 0 ? "+" : "−"}{format(Math.abs(delta))} ({previous && Number(previous.close) !== 0 ? `${delta >= 0 ? "+" : "−"}${Math.abs((delta / Number(previous.close)) * 100).toFixed(2)}%` : "—"})</b> : null}
        </span> : <span>Waiting for market data</span>}
      </div>
      <div className="reference-chart-layer-legend" dir="ltr" aria-label="Analysis layers">
        {layers.map((layer) => <div key={layer.label} className={!layer.active ? "is-inactive" : ""}><i style={{ background: layer.color }}/><span>{layer.label}</span>{!layer.active ? <small>—</small> : null}</div>)}
      </div>
      {validRange ? <div className="reference-chart-analysis-overlay" aria-label="OHLC-derived analysis annotations">
        {fvg && fvg.index >= visibleStart ? <div className={`reference-analysis-zone is-fvg is-${fvg.direction}`} style={zoneStyle(fvg, displayRange, visibleStart, minPrice, maxPrice)} title={`FVG · ${fvg.direction} · OHLC three-candle gap: ${format(fvg.lower)}–${format(fvg.upper)}`}><b>FVG</b></div> : null}
        {orderBlocks.filter((zone) => zone.index >= visibleStart).map((zone, zoneIdx) => <div key={`${zone.direction}-${zone.index}-${zoneIdx}`} className={`reference-analysis-zone is-order-block is-${zone.direction}`} style={zoneStyle(zone, displayRange, visibleStart, minPrice, maxPrice)} title={`Order Block · ${zone.direction} · last opposite candle before a 20-bar close breakout: ${format(zone.lower)}–${format(zone.upper)}`}><b>OB</b></div>)}
        {structures.map((structure, structureIdx) => <div key={`${structure.direction}-${structure.index}-${structureIdx}`} className={`reference-analysis-structure is-${structure.direction}`} style={{ top: `${clampedPct(structure.price)}%`, left: `${clampPercent(((structure.index - visibleStart) / Math.max(1, displayRange.length - 1)) * 90)}%` }} title={`20-bar close breakout level: ${format(structure.price)}`}><span>BOS</span></div>)}
        {detections.liquidity.map((level) => <div key={level.kind} className={`reference-analysis-liquidity is-${level.kind}`} style={{ top: `${clampedPct(level.price)}%` }} title={`Equal ${level.kind === "highs" ? "highs" : "lows"} candidate · ATR × 0.25 tolerance · ${format(level.price)}`}><span>{level.kind === "highs" ? "BSL" : "SSL"}</span></div>)}
      </div> : null}
      {profile && profileBins.length ? <div className="reference-chart-profile-overlay" aria-label={`Estimated volume profile derived from ${volumeSource}`}>
        <span className="reference-chart-profile-label">VP · EST</span>
        {profileBins.map((bin, index) => <i key={index} className={bin.isPoc ? "is-poc" : ""} style={{ width: `${bin.widthPercent}%` }} title={`${format(bin.midpoint)} · ${Math.round(bin.volume).toLocaleString("en-US")}`}/>) }
        <span className="reference-chart-profile-level is-vah" style={{ top: `${clampedPct(profile.vah)}%` }} title={`Value Area High ${format(profile.vah)}`}>VAH</span>
        <span className="reference-chart-profile-level is-poc" style={{ top: `${clampedPct(profile.poc)}%` }} title={`Point of Control ${format(profile.poc)}`}>POC</span>
        <span className="reference-chart-profile-level is-val" style={{ top: `${clampedPct(profile.val)}%` }} title={`Value Area Low ${format(profile.val)}`}>VAL</span>
      </div> : null}
      {profile && profileBins.length ? <div className="reference-chart-volume-note">{volumeSource === "real_volume" ? "Broker volume · estimated price allocation" : "Tick volume · estimated price allocation"}</div> : null}
      <div className="reference-chart-tv-mark" aria-hidden="true">TV</div>
    </>
  );
}
