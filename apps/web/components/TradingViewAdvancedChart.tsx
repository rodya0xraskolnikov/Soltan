"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { apiUrl } from "@/lib/api";
import type { BacktestTrade, LiveQuote, MarketBar, StrategySignalMarker } from "@/lib/types";

type Resolution = "1" | "5" | "15" | "30" | "60" | "240" | "1D";
type Bar = { time: number; open: number; high: number; low: number; close: number; volume?: number };
type Period = { from: number; to: number; countBack?: number; firstDataRequest?: boolean };
type SymbolInfo = { name: string; ticker?: string };
type HistoryMeta = { noData?: boolean };
type HistoryCallback = (bars: Bar[], meta: HistoryMeta) => void;
type ErrorCallback = (message: string) => void;
type RealtimeCallback = (bar: Bar) => void;
type ChartWidget = { remove: () => void; onChartReady: (callback: () => void) => void };
type AdvancedChartGlobal = { widget: new (options: Record<string, unknown>) => ChartWidget };

declare global {
  interface Window {
    TradingView?: AdvancedChartGlobal;
  }
}

type Props = {
  datasetId: string;
  symbol: string;
  timeframe: string;
  datasetName: string;
  isLive: boolean;
  height: number;
  widthPercent: number;
  priceDigits: number;
  signalMarkers: StrategySignalMarker[];
  trades: BacktestTrade[];
  onHeightChange: (height: number) => void;
  onWidthChange: (widthPercent: number) => void;
};
type ResizeAnchor = { pointerId: number; mode: "height" | "both"; x: number; y: number; height: number; widthPercent: number; availableWidth: number };

const RESOLUTION_BY_TIMEFRAME: Record<string, Resolution> = {
  M1: "1", M5: "5", M15: "15", M30: "30", H1: "60", H4: "240", D1: "1D",
};

let chartingLibraryPromise: Promise<void> | null = null;

function loadChartingLibrary(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("این نمودار فقط در مرورگر اجرا می‌شود."));
  if (window.TradingView?.widget) return Promise.resolve();
  if (chartingLibraryPromise) return chartingLibraryPromise;

  chartingLibraryPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/charting_library/charting_library.standalone.js";
    script.async = true;
    script.onload = () => window.TradingView?.widget
      ? resolve()
      : reject(new Error("فایل کتابخانه بارگذاری شد اما TradingView.widget در دسترس نیست."));
    script.onerror = () => reject(new Error("کتابخانه رسمی TradingView پیدا نشد. فایل مجاز را در public/charting_library قرار دهید."));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    chartingLibraryPromise = null;
    throw error;
  });
  return chartingLibraryPromise;
}

function toBar(item: MarketBar, volumeField: "real_volume" | "tick_volume" | null): Bar {
  const bar: Bar = {
    time: new Date(item.timestamp_utc).getTime(),
    open: Number(item.open),
    high: Number(item.high),
    low: Number(item.low),
    close: Number(item.close),
  };
  const volume = volumeField ? item[volumeField] : null;
  if (volume !== null && volume !== undefined && Number.isFinite(Number(volume))) bar.volume = Number(volume);
  return bar;
}

type DatafeedProps = Pick<Props, "datasetId" | "symbol" | "timeframe" | "datasetName" | "isLive" | "priceDigits" | "signalMarkers" | "trades">;

function createDatafeed(props: DatafeedProps) {
  const subscribers = new Map<string, EventSource>();
  let selectedVolumeField: "real_volume" | "tick_volume" | null = null;
  const resolution = RESOLUTION_BY_TIMEFRAME[props.timeframe];

  return {
    dispose() {
      for (const source of subscribers.values()) source.close();
      subscribers.clear();
    },
    onReady(callback: (configuration: Record<string, unknown>) => void) {
      window.setTimeout(() => callback({
        supported_resolutions: resolution ? [resolution] : [],
        supports_search: false,
        supports_group_request: false,
        supports_marks: true,
        supports_timescale_marks: false,
        supports_time: false,
      }), 0);
    },
    searchSymbols(_input: string, _exchange: string, _type: string, callback: (symbols: unknown[]) => void) {
      window.setTimeout(() => callback([]), 0);
    },
    resolveSymbol(_symbolName: string, onResolve: (symbol: Record<string, unknown>) => void, onError: ErrorCallback) {
      if (!resolution) {
        window.setTimeout(() => onError(`تایم‌فریم ${props.timeframe} در Datafeed پشتیبانی نمی‌شود.`), 0);
        return;
      }
      const decimals = Math.max(0, Math.min(10, Math.trunc(props.priceDigits)));
      window.setTimeout(() => onResolve({
        name: props.symbol,
        ticker: props.symbol,
        description: `${props.datasetName} · ${props.symbol}`,
        type: "forex",
        session: "24x7",
        timezone: "Etc/UTC",
        exchange: "MT5 / Dataset",
        minmov: 1,
        pricescale: 10 ** decimals,
        has_intraday: props.timeframe !== "D1",
        has_daily: props.timeframe === "D1",
        has_weekly_and_monthly: false,
        supported_resolutions: [resolution],
        volume_precision: 0,
      }), 0);
    },
    async getBars(
      _symbolInfo: SymbolInfo,
      _resolution: string,
      period: Period,
      onHistory: HistoryCallback,
      onError: ErrorCallback,
    ) {
      try {
        const query = new URLSearchParams({
          dataset_id: props.datasetId,
          from_utc: String(Math.max(0, Math.floor(period.from))),
          to_utc: String(Math.max(1, Math.floor(period.to))),
          limit: "10000",
          count_back: String(Math.min(10_000, Math.max(0, Math.trunc(period.countBack ?? 0)))),
        });
        const response = await fetch(apiUrl(`/api/v1/market/bars/range?${query.toString()}`), {
          credentials: "include",
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error(`دریافت تاریخچه چارت ناموفق بود (HTTP ${response.status}).`);
        const payload = await response.json() as { bars: MarketBar[]; volume_source?: "real_volume" | "tick_volume" | null };
        const sourceBars = (payload.bars ?? [])
          .filter((bar) => Number.isFinite(new Date(bar.timestamp_utc).getTime()))
          .sort((left, right) => new Date(left.timestamp_utc).getTime() - new Date(right.timestamp_utc).getTime());
        // The API resolves volume source across the complete immutable Dataset, so
        // panning between historical windows cannot change the units on the chart.
        selectedVolumeField = payload.volume_source ?? null;
        const uniqueBars = sourceBars.filter((bar, index, all) =>
          index === 0 || bar.timestamp_utc !== all[index - 1]?.timestamp_utc,
        );
        const bars = uniqueBars.map((bar) => toBar(bar, selectedVolumeField));
        onHistory(bars, { noData: bars.length === 0 });
      } catch (error) {
        onError(error instanceof Error ? error.message : "خطای دریافت تاریخچه رخ داد.");
      }
    },
    getMarks(
      _symbolInfo: SymbolInfo,
      from: number,
      to: number,
      onData: (marks: Array<{ id: string | number; time: number; color: string; text: string[]; label: string; labelFontColor: string; minSize: number }>) => void,
    ) {
      const marks: Array<{ id: string | number; time: number; color: string; text: string[]; label: string; labelFontColor: string; minSize: number }> = [];
      const perBarCount = new Map<number, number>();
      const addMark = (timeUtc: string, label: string, color: string, description: string, id: string) => {
        const timestamp = Math.floor(new Date(timeUtc).getTime() / 1000);
        if (!Number.isFinite(timestamp) || timestamp < from || timestamp > to) return;
        const used = perBarCount.get(timestamp) ?? 0;
        if (used >= 10) return;
        perBarCount.set(timestamp, used + 1);
        marks.push({ id, time: timestamp, label, color, text: [description], labelFontColor: "#ffffff", minSize: 18 });
      };

      if (props.trades.length > 0) {
        props.trades.forEach((trade, index) => {
          const isLong = trade.direction === "LONG";
          addMark(
            trade.entry_time_utc,
            isLong ? "B" : "S",
            isLong ? "#1c9c7c" : "#d75f6c",
            `ورود ${isLong ? "خرید" : "فروش"} · قیمت ${trade.entry_price} · حجم ${trade.quantity_lots} lot`,
            `trade-entry-${index}`,
          );
          addMark(
            trade.exit_time_utc,
            "X",
            Number(trade.net_pnl) >= 0 ? "#5b8f84" : "#b96b72",
            `خروج ${trade.exit_reason} · قیمت ${trade.exit_price} · سود/زیان خالص ${trade.net_pnl}`,
            `trade-exit-${index}`,
          );
        });
      } else {
        props.signalMarkers.forEach((signal, index) => {
          const isLong = signal.direction > 0;
          const isShort = signal.direction < 0;
          addMark(
            signal.execution_time_utc,
            isLong ? "B" : isShort ? "S" : "X",
            isLong ? "#1c9c7c" : isShort ? "#d75f6c" : "#b98d4f",
            `${signal.code} · ${signal.reason} · قیمت اجرا ${signal.execution_price}`,
            `signal-${index}`,
          );
        });
      }
      window.setTimeout(() => onData(marks), 0);
    },
    subscribeBars(
      _symbolInfo: SymbolInfo,
      _resolution: string,
      onRealtime: RealtimeCallback,
      subscriberUid: string,
      _onResetCacheNeeded: () => void,
    ) {
      void _onResetCacheNeeded;
      if (!props.isLive || subscribers.has(subscriberUid)) return;
      const query = new URLSearchParams({ symbol: props.symbol, timeframe: props.timeframe });
      const source = new EventSource(apiUrl(`/api/v1/mt5/quotes/stream?${query.toString()}`), { withCredentials: true });
      source.addEventListener("quote", (event) => {
        try {
          const quote = JSON.parse((event as MessageEvent<string>).data) as LiveQuote;
          if (quote.state !== "QUOTE_AVAILABLE" || !quote.current_bar) return;
          const current = quote.current_bar;
          const bar: Bar = {
            time: new Date(current.timestamp_utc).getTime(),
            open: Number(current.open),
            high: Number(current.high),
            low: Number(current.low),
            close: Number(current.close),
          };
          const volume = selectedVolumeField ? current[selectedVolumeField] : null;
          if (volume !== null && volume !== undefined) bar.volume = Number(volume);
          onRealtime(bar);
        } catch {
          // Malformed or stale stream events are ignored; chart history remains intact.
        }
      });
      subscribers.set(subscriberUid, source);
    },
    unsubscribeBars(subscriberUid: string) {
      subscribers.get(subscriberUid)?.close();
      subscribers.delete(subscriberUid);
    },
  };
}

export function TradingViewAdvancedChart(props: Props) {
  const {
    datasetId, symbol, timeframe, datasetName, isLive, height, widthPercent,
    priceDigits, signalMarkers, trades, onHeightChange, onWidthChange,
  } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const resizeAnchorRef = useRef<ResizeAnchor | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const onResizeStart = useCallback((event: PointerEvent<HTMLDivElement>, mode: ResizeAnchor["mode"]) => {
    if (event.button !== 0) return;
    const chartShell = event.currentTarget.closest(".chart-shell");
    const availableWidth = chartShell?.parentElement?.clientWidth ?? chartShell?.clientWidth ?? 1;
    resizeAnchorRef.current = {
      pointerId: event.pointerId,
      mode,
      x: event.clientX,
      y: event.clientY,
      height,
      widthPercent,
      availableWidth: Math.max(1, availableWidth),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }, [height, widthPercent]);

  const onResizeMove = useCallback((event: PointerEvent<HTMLDivElement>) => {
    const anchor = resizeAnchorRef.current;
    if (!anchor || anchor.pointerId !== event.pointerId) return;
    onHeightChange(Math.max(320, Math.min(1000, anchor.height + event.clientY - anchor.y)));
    if (anchor.mode === "both") {
      const minimumWidth = Math.min(100, Math.max(55, (320 / anchor.availableWidth) * 100));
      onWidthChange(Math.max(minimumWidth, Math.min(100, anchor.widthPercent + ((event.clientX - anchor.x) / anchor.availableWidth) * 100)));
    }
  }, [onHeightChange, onWidthChange]);

  const onResizeEnd = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (resizeAnchorRef.current?.pointerId !== event.pointerId) return;
    resizeAnchorRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;
    let widget: ChartWidget | null = null;
    let datafeed: ReturnType<typeof createDatafeed> | null = null;
    setStatus("loading");
    setError(null);
    const datafeedProps: DatafeedProps = { datasetId, symbol, timeframe, datasetName, isLive, priceDigits, signalMarkers, trades };

    void loadChartingLibrary().then(() => {
      if (disposed || !container.isConnected || !window.TradingView) return;
      const nativeResolution = RESOLUTION_BY_TIMEFRAME[timeframe];
      datafeed = createDatafeed(datafeedProps);
      widget = new window.TradingView.widget({
        symbol,
        interval: nativeResolution,
        container,
        datafeed,
        library_path: "/charting_library/",
        autosize: true,
        locale: "en",
        timezone: "Etc/UTC",
        theme: "Dark",
        disabled_features: ["use_localstorage_for_settings"],
        enabled_features: ["study_templates"],
        loading_screen: { backgroundColor: "#071D35", foregroundColor: "#19B9FF" },
        overrides: {
          "paneProperties.background": "#071D35",
          "paneProperties.backgroundType": "solid",
          "paneProperties.vertGridProperties.color": "rgba(48,119,157,0.13)",
          "paneProperties.horzGridProperties.color": "rgba(48,119,157,0.16)",
          "scalesProperties.textColor": "#A9B5D8",
          "mainSeriesProperties.candleStyle.upColor": "#05CFA4",
          "mainSeriesProperties.candleStyle.downColor": "#FF4658",
          "mainSeriesProperties.candleStyle.borderUpColor": "#05CFA4",
          "mainSeriesProperties.candleStyle.borderDownColor": "#FF4658",
        },
      });
      widget.onChartReady(() => {
        if (!disposed) setStatus("ready");
      });
    }).catch((reason: unknown) => {
      if (disposed) return;
      setStatus("error");
      setError(reason instanceof Error ? reason.message : "راه‌اندازی TradingView Charting Library ناموفق بود.");
    });

    return () => {
      disposed = true;
      widget?.remove();
      datafeed?.dispose();
    };
  }, [datasetId, datasetName, isLive, priceDigits, signalMarkers, symbol, timeframe, trades]);

  return (
    <div className="advanced-chart-shell">
      {status === "loading" ? <div className="advanced-chart-state">در حال بارگذاری TradingView Charting Library…</div> : null}
      {status === "error" ? (
        <div className="advanced-chart-state advanced-chart-error" role="alert">
          <strong>TradingView Charting Library در دسترس نیست.</strong>
          <p>{error}</p>
          <code>apps/web/public/charting_library/charting_library.standalone.js</code>
          <span>فایل‌های رسمی باید از مخزن خصوصی TradingView و با مجوز دسترسی خودتان دریافت شوند. کتابخانه در ZIP پروژه توزیع نمی‌شود.</span>
        </div>
      ) : null}
      <div ref={containerRef} className="advanced-chart-container" aria-label="TradingView Advanced Chart with application datafeed" />
      <div
        className="chart-resize-corner advanced-chart-resize-corner"
        role="separator"
        aria-label="تغییر عرض و ارتفاع نمودار پیشرفته"
        aria-orientation="horizontal"
        aria-valuemin={55}
        aria-valuemax={100}
        aria-valuenow={Math.round(props.widthPercent)}
        tabIndex={0}
        onPointerDown={(event) => onResizeStart(event, "both")}
        onPointerMove={onResizeMove}
        onPointerUp={onResizeEnd}
        onPointerCancel={onResizeEnd}
      />
      <div
        className="chart-resize-handle advanced-chart-resize-handle"
        role="separator"
        aria-label="تغییر اندازه نمودار پیشرفته"
        aria-orientation="horizontal"
        aria-valuemin={320}
        aria-valuemax={1000}
        aria-valuenow={props.height}
        tabIndex={0}
        onPointerDown={(event) => onResizeStart(event, "height")}
        onPointerMove={onResizeMove}
        onPointerUp={onResizeEnd}
        onPointerCancel={onResizeEnd}
        title="برای تغییر اندازه نمودار بکشید."
      >
        <span />
      </div>
    </div>
  );
}
