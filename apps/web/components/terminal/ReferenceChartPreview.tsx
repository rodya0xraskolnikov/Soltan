"use client";

import { useEffect, useMemo, useState } from "react";
import { MarketChart, type ChartDrawingAction, type ChartLayerFlags, type ChartPriceAlert, type ChartStyleKind } from "@/components/MarketChart";
import type { MarketBar } from "@/lib/types";
import {
  buildPreviewBars,
  computeLocalIndicators,
  type ComparisonOverlaySeries,
  type IndicatorConfig,
} from "@/lib/chart-tv-helpers";
import { TerminalIcon, type TerminalIconName } from "./TerminalIcon";

const ANCHORS = [
  2700.0, 2701.0, 2702.5, 2704.0, 2706.0, 2708.0, 2710.0, 2712.0, 2713.0,
  2714.0, 2712.5, 2710.0, 2707.0, 2703.0, 2700.0, 2698.0, 2696.5, 2698.0,
  2700.5, 2703.0, 2705.0, 2707.0, 2709.0, 2711.0, 2713.0, 2715.0, 2714.0,
  2712.0, 2710.5, 2709.0, 2707.5, 2706.0, 2707.5, 2709.0, 2708.0, 2709.5,
  2711.0,
];

function interpolate(values: number[], t: number): number {
  const position = t * (values.length - 1);
  const index = Math.min(values.length - 2, Math.floor(position));
  const local = position - index;
  return values[index] * (1 - local) + values[index + 1] * local;
}

type Props = {
  previewTimeframe?: string;
  selectedIndicators?: string[];
  indicatorConfigs?: Record<string, Partial<IndicatorConfig>>;
  chartStyle?: ChartStyleKind;
  drawingCommand?: { action: ChartDrawingAction; sequence: number } | null;
  activeLayerFlags?: ChartLayerFlags;
  priceAlerts?: ChartPriceAlert[];
  isReplay?: boolean;
  replayPosition?: number;
  height?: number;
  widthPercent?: number;
  onHeightChange?: (height: number) => void;
  onWidthChange?: (widthPercent: number) => void;
  showSessions?: boolean;
  comparisonOverlay?: ComparisonOverlaySeries | null;
  screenshotTrigger?: number;
  onScreenshotCaptured?: (ok: boolean) => void;
  onCrosshairBar?: (payload: { bar: MarketBar; previousClose: number | null } | null) => void;
};

export function ReferenceChartPreview({
  previewTimeframe = "H1",
  selectedIndicators = ["EMA_9", "EMA_21", "VWAP"],
  indicatorConfigs,
  chartStyle = "candles",
  drawingCommand = null,
  activeLayerFlags = { marketStructure: true, ictZones: true, volumeProfile: true, vwap: true },
  priceAlerts = [],
  isReplay = false,
  replayPosition,
  height = 380,
  widthPercent = 100,
  onHeightChange,
  onWidthChange,
  showSessions = false,
  comparisonOverlay = null,
  screenshotTrigger = 0,
  onScreenshotCaptured,
  onCrosshairBar,
}: Props) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const previewBars = useMemo(() => buildPreviewBars(previewTimeframe), [previewTimeframe]);
  const activeBars = useMemo(() => {
    if (!isReplay || replayPosition === undefined) return previewBars;
    return previewBars.slice(0, Math.max(12, Math.min(previewBars.length, replayPosition + 1)));
  }, [previewBars, isReplay, replayPosition]);

  const effectiveIndicators = useMemo(() => {
    const set = new Set(selectedIndicators);
    if (activeLayerFlags.vwap) set.add("VWAP");
    else set.delete("VWAP");
    return [...set];
  }, [selectedIndicators, activeLayerFlags.vwap]);

  const computedIndicators = useMemo(
    () => computeLocalIndicators(activeBars, effectiveIndicators, indicatorConfigs),
    [activeBars, effectiveIndicators, indicatorConfigs],
  );

  // SSR / pre-hydration illustrative snapshot fallback (maintains exact visual & price contract)
  const candles = useMemo(() => Array.from({ length: 70 }, (_, index) => {
    const t = index / 69;
    const sampled = interpolate(ANCHORS, t);
    const center = sampled + Math.sin(index * 1.73) * .62 + Math.cos(index * .61) * .34;
    const previous = index === 0 ? center - .72 : interpolate(ANCHORS, Math.max(0, (index - 1) / 69)) + Math.sin((index - 1) * 1.73) * .62 + Math.cos((index - 1) * .61) * .34;
    const generatedOpen = previous + Math.sin(index * 2.1) * .76;
    const generatedClose = center;
    const generatedHigh = Math.max(generatedOpen, generatedClose) + .58 + (index % 4) * .16;
    const generatedLow = Math.min(generatedOpen, generatedClose) - .55 - (index % 3) * .18;
    const open = index === 69 ? 2709.48 : generatedOpen;
    const close = index === 69 ? 2710.81 : generatedClose;
    const high = index === 69 ? 2711.20 : generatedHigh;
    const low = index === 69 ? 2706.95 : generatedLow;
    const x = 44 + index * 9.1;
    const scale = (value: number) => 212 - ((value - 2696) / 20) * 176;
    return { x, open: scale(open), close: scale(close), high: scale(high), low: scale(low), bullish: close >= open, volume: 8 + ((index * 17) % 33) + Math.abs(Math.sin(index * .8)) * 11 };
  }), []);

  if (mounted) {
    return (
      <div className="qt-exec-real-chart-shell qt-exec-preview-live-shell">
        <MarketChart
          bars={activeBars}
          volumeSource="tick_volume"
          liveBar={null}
          ariaLabel={`XAUUSD ${previewTimeframe} interactive TradingView sample chart`}
          hasMoreHistory={false}
          isLoadingOlderHistory={false}
          onLoadOlderHistory={() => {}}
          indicators={computedIndicators}
          indicatorConfigs={indicatorConfigs}
          signalMarkers={[]}
          trades={[]}
          height={height}
          widthPercent={widthPercent}
          onHeightChange={onHeightChange ?? (() => undefined)}
          onWidthChange={onWidthChange ?? (() => undefined)}
          drawingCommand={drawingCommand}
          chartStyle={chartStyle}
          activeLayerFlags={activeLayerFlags}
          priceAlerts={priceAlerts}
          showSessions={showSessions}
          comparisonOverlay={comparisonOverlay}
          screenshotTrigger={screenshotTrigger}
          screenshotLabel={`XAUUSD-${previewTimeframe}`}
          onScreenshotCaptured={onScreenshotCaptured}
          onCrosshairBar={onCrosshairBar}
        />
        <span className="reference-preview-watermark" title="Estimated visual profile; sample chart data only">VP · EST</span>
        <div className="reference-chart-tv-mark" aria-hidden="true">TV</div>
      </div>
    );
  }

  const volumeProfile = [16, 28, 43, 61, 82, 94, 86, 68, 50, 32, 18];
  const drawingTools: TerminalIconName[] = ["crosshair", "trendline", "pitchfork", "channels", "text", "polyline", "measure", "ruler", "zoom-in"];
  const orderZones = [
    { x: 42, y: 99, width: 170, height: 30, fill: "#159E81", opacity: .15 },
    { x: 290, y: 91, width: 100, height: 34, fill: "#D95F68", opacity: .17 },
    { x: 430, y: 34, width: 82, height: 27, fill: "#21B88D", opacity: .17 },
    { x: 535, y: 31, width: 173, height: 28, fill: "#C77845", opacity: .14 },
    { x: 574, y: 92, width: 96, height: 35, fill: "#9D8AB9", opacity: .34 },
    { x: 225, y: 181, width: 445, height: 28, fill: "#31BCA9", opacity: .16 },
  ];

  return (
    <>
      <div className="reference-preview-drawing-rail" aria-hidden="true">
        {drawingTools.map((tool) => <span key={tool}><TerminalIcon name={tool} size={16}/></span>)}
      </div>
      <div className="reference-chart-information" dir="ltr">
        <strong>XAUUSD · 1H · Spot</strong>
        <span className="reference-chart-ohlc"><span><i>O</i> <b>2709.48</b></span><span><i>H</i> <b>2711.20</b></span><span><i>L</i> <b>2706.95</b></span><span><i>C</i> <b>2710.81</b></span><b className="is-positive">+1.33 (+0.05%)</b></span>
      </div>
      <div className="reference-chart-layer-legend" dir="ltr" aria-label="Illustrative chart overlays">
        {(["Market Structure", "Order Blocks", "Fair Value Gap", "Liquidity Zones", "Volume Profile", "VWAP"]).map((label) => <div key={label}><span>{label}</span></div>)}
      </div>
      <span className="reference-preview-watermark" title="Estimated visual profile; sample chart data only">VP · EST</span>
      <span className="reference-preview-demo-label">REFERENCE PREVIEW · NOT LIVE</span>
      <svg className="reference-chart-preview" viewBox="0 0 870 270" preserveAspectRatio="none" role="img" aria-label="Illustrative XAUUSD candlestick chart. This is not live market data.">
        <g stroke="#8195A5" strokeOpacity=".11" strokeWidth=".7">
          {[36, 71, 106, 141, 176, 211].map((y) => <line key={`h${y}`} x1="0" x2="700" y1={y} y2={y}/>)}
        </g>
        <g>
          {orderZones.map((zone, index) => <rect key={index} x={zone.x} y={zone.y} width={zone.width} height={zone.height} fill={zone.fill} fillOpacity={zone.opacity} stroke={zone.fill} strokeOpacity=".42" strokeWidth=".7"/>)}
        </g>
        <g>
          {candles.map((candle, index) => <g key={index} stroke={candle.bullish ? "#35C99A" : "#E35D6D"} fill={candle.bullish ? "#32C99B" : "#E35D6D"} strokeWidth="1">
            <line x1={candle.x} x2={candle.x} y1={candle.high} y2={candle.low}/>
            <rect x={candle.x - 3.1} y={Math.min(candle.open, candle.close)} width="6.2" height={Math.max(2, Math.abs(candle.open - candle.close))} rx=".5"/>
          </g>)}
        </g>
        <g>
          <line x1="820" x2="820" y1="27" y2="252" stroke="#637789" strokeOpacity=".28"/>
          {volumeProfile.map((width, index) => <rect key={index} x={820 - width} y={67 + index * 12.2} width={width} height="9" fill={index === 4 || index === 5 || index === 6 ? "#EBCB6D" : "#25C4D9"} opacity={index === 4 || index === 5 || index === 6 ? .94 : .85} rx=".5"/>)}
        </g>
        <g fontFamily="Inter, sans-serif" fontSize="8" fontWeight="650">
          <rect x="738" y="65" width="78" height="16" rx="4" fill="#123D39" stroke="#31C6B4"/><text x="777" y="76" fill="#D6FFF7" textAnchor="middle" fontSize="7.1">VAH 2,711.20</text>
          <rect x="738" y="112" width="78" height="16" rx="4" fill="#3C3219" stroke="#E9C86F"/><text x="777" y="123" fill="#FFF0B0" textAnchor="middle" fontSize="7.1">POC 2,706.35</text>
          <rect x="738" y="153" width="78" height="16" rx="4" fill="#102C3B" stroke="#45B7D3"/><text x="777" y="164" fill="#D6F6FF" textAnchor="middle" fontSize="7.1">VAL 2,702.10</text>
          <rect x="738" y="87" width="62" height="15" rx="3" fill="#26C99A"/><text x="769" y="97.5" fill="#06231C" textAnchor="middle" fontSize="7.5">2,710.81</text>
        </g>
        <g fill="#8296A4" fontFamily="Inter, sans-serif" fontSize="8" textAnchor="end">
          <text x="868" y="39">2,716.00</text><text x="868" y="74">2,712.00</text><text x="868" y="109">2,708.00</text><text x="868" y="144">2,704.00</text><text x="868" y="179">2,700.00</text><text x="868" y="214">2,696.00</text>
        </g>
      </svg>
      <div className="reference-chart-tv-mark" aria-hidden="true">TV</div>
    </>
  );
}
