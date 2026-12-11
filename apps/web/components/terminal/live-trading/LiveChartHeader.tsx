"use client";

import type { Dataset, LiveQuote, MarketBar } from "@/lib/types";
import {
  formatLivePrice,
  formatQuoteAge,
  LIVE_CHART_DEFAULT_HEIGHT,
  toFiniteNumber,
  type FeedState,
} from "@/lib/live-trading-logic";
import { TerminalIcon } from "../TerminalIcon";

type LiveChartHeaderProps = {
  dataset: Dataset | null;
  displayTimeframe: string;
  previewMode: boolean;
  validLiveQuote: boolean;
  liveQuote: LiveQuote | null;
  feedState: FeedState;
  isReplay: boolean;
  displayBar: MarketBar | null;
  displayPrevClose: number | null;
  bid: number | null;
  ask: number | null;
  spread: number | null;
  chartLastPrice: number | null;
  digits: number;
  barCount: number;
  volumeSource: "real_volume" | "tick_volume" | null;
  chartHeight: number;
  chartWidthPercent: number;
  onApplyPresetSize: (height: number, widthPercent: number) => void;
  onFullscreen?: () => void;
};

function QuoteQualityBadge({
  quote,
  feedState,
  isReplay,
  previewMode,
}: {
  quote: LiveQuote | null;
  feedState: FeedState;
  isReplay: boolean;
  previewMode: boolean;
}) {
  const usable = !isReplay && feedState === "CONNECTED" && quote?.state === "QUOTE_AVAILABLE";
  const label = previewMode
    ? "Sample Quote · Preview Only"
    : isReplay
      ? "Replay · execution locked"
      : usable
        ? `MT5 Quote · ${formatQuoteAge(toFiniteNumber(quote?.age_seconds))}`
        : quote?.state === "STALE"
          ? `Stale · ${formatQuoteAge(toFiniteNumber(quote.age_seconds))}`
          : feedState === "CONNECTING"
            ? "Connecting to MT5"
            : feedState === "ERROR"
              ? "Feed error"
              : "No live quote";
  return (
    <span className={`live-status-badge ${usable ? "is-live" : "is-warning"}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

export function LiveChartHeader({
  dataset,
  displayTimeframe,
  previewMode,
  validLiveQuote,
  liveQuote,
  feedState,
  isReplay,
  displayBar,
  displayPrevClose,
  bid,
  ask,
  spread,
  chartLastPrice,
  digits,
  barCount,
  volumeSource,
  chartHeight,
  chartWidthPercent,
  onApplyPresetSize,
  onFullscreen,
}: LiveChartHeaderProps) {
  const open = toFiniteNumber(displayBar?.open);
  const high = toFiniteNumber(displayBar?.high);
  const low = toFiniteNumber(displayBar?.low);
  const close = toFiniteNumber(displayBar?.close);
  const delta = close !== null && displayPrevClose !== null ? close - displayPrevClose : null;
  const deltaPct = delta !== null && displayPrevClose ? (delta / displayPrevClose) * 100 : null;
  const isCustomSize = chartHeight !== LIVE_CHART_DEFAULT_HEIGHT || chartWidthPercent !== 100;

  return (
    <>
      <div className="live-chart-header">
        <div className="live-chart-title">
          <strong>{dataset?.symbol ?? "XAUUSD"} · {displayTimeframe} · FX</strong>
          <span className={validLiveQuote ? "is-live" : "is-muted"}>
            {validLiveQuote ? "LIVE QUOTE" : previewMode ? "SAMPLE PREVIEW" : "NO LIVE QUOTE"}
          </span>
          <div className="live-chart-ohlc">
            {displayBar ? (
              <>
                <span>O <b>{formatLivePrice(open, digits)}</b></span>
                <span>H <b>{formatLivePrice(high, digits)}</b></span>
                <span>L <b>{formatLivePrice(low, digits)}</b></span>
                <span>C <b>{formatLivePrice(close, digits)}</b></span>
                {delta !== null ? (
                  <em className={delta >= 0 ? "is-up" : "is-down"}>
                    {delta >= 0 ? "+" : "−"}
                    {formatLivePrice(Math.abs(delta), digits)}
                    {deltaPct !== null ? ` (${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(2)}%)` : ""}
                  </em>
                ) : null}
              </>
            ) : (
              <span>در انتظار داده OHLC</span>
            )}
            {liveQuote?.state === "QUOTE_AVAILABLE" && validLiveQuote ? (
              <span className="live-chart-current-price">
                Bid {formatLivePrice(bid, digits)} · Ask {formatLivePrice(ask, digits)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="live-chart-controls">
          <div className="qt-exec-size-presets" role="group" aria-label="تغییر ابعاد نمودار">
            <button
              type="button"
              className={chartHeight <= 390 && chartWidthPercent === 100 ? "is-active" : ""}
              onClick={() => onApplyPresetSize(370, 100)}
              title="ارتفاع فشرده (370px × 100%)"
            >
              S
            </button>
            <button
              type="button"
              className={chartHeight > 390 && chartHeight <= 520 && chartWidthPercent === 100 ? "is-active" : ""}
              onClick={() => onApplyPresetSize(LIVE_CHART_DEFAULT_HEIGHT, 100)}
              title="ابعاد متعادل (480px × 100%)"
            >
              M
            </button>
            <button
              type="button"
              className={chartHeight >= 580 && chartWidthPercent === 100 ? "is-active" : ""}
              onClick={() => onApplyPresetSize(620, 100)}
              title="نمای عمیق تحلیل (620px × 100%)"
            >
              L
            </button>
            <button
              type="button"
              className={chartWidthPercent < 95 ? "is-active" : ""}
              onClick={() => onApplyPresetSize(500, 78)}
              title="عرض متمرکز 78% × 500px"
            >
              78%
            </button>
            {isCustomSize ? (
              <button
                type="button"
                className="is-reset"
                onClick={() => onApplyPresetSize(LIVE_CHART_DEFAULT_HEIGHT, 100)}
                title="بازنشانی ابعاد نمودار"
              >
                Reset
              </button>
            ) : null}
            <span className="qt-exec-size-readout" title="لبه راست یا پایین نمودار را بکشید تا تغییر اندازه دهید">
              {chartWidthPercent}% · {chartHeight}px
            </span>
          </div>
          {onFullscreen ? (
            <button
              type="button"
              className="live-chart-fullscreen-btn"
              onClick={onFullscreen}
              aria-label="تمام‌صفحه نمودار"
              title="تمام‌صفحه نمودار"
            >
              <TerminalIcon name="maximize" size={14} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="live-chart-statusline">
        <QuoteQualityBadge quote={liveQuote} feedState={feedState} isReplay={isReplay} previewMode={previewMode} />
        <span>
          {dataset
            ? `${dataset.timeframe} · ${dataset.bar_count.toLocaleString("en-US")} closed bars`
            : previewMode
              ? `${displayTimeframe} · ${barCount.toLocaleString("en-US")} preview bars`
              : "No dataset selected"}
        </span>
        <span className="live-chart-last-price">Last {formatLivePrice(chartLastPrice, digits)}</span>
        <span className="live-chart-spread">Spread {formatLivePrice(spread, digits)}</span>
        {previewMode ? (
          <span className="live-data-tag is-warning">SAMPLE PREVIEW</span>
        ) : dataset?.classification === "SYNTHETIC" ? (
          <span className="live-data-tag is-warning">SYNTHETIC QA</span>
        ) : dataset?.source_label?.startsWith("MetaTrader 5 read-only agent;") ? (
          <span className="live-data-tag">MT5 SNAPSHOT</span>
        ) : (
          <span className="live-data-tag">USER-SUPPLIED DATA</span>
        )}
        <span className="live-chart-status-spacer" />
        <span className="live-chart-source">
          {volumeSource === "real_volume"
            ? "Broker reported volume"
            : volumeSource === "tick_volume"
              ? "Broker tick volume"
              : previewMode
                ? "OHLCV · Interactive TV"
                : "Volume unavailable"}
        </span>
      </div>
    </>
  );
}
