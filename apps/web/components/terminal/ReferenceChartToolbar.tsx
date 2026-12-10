"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dataset } from "@/lib/types";
import type { ChartDrawingAction, ChartPriceAlert, ChartStyleKind } from "@/components/MarketChart";
import { TerminalIcon } from "./TerminalIcon";

type TimeframeOption = { label: string; value: string };

const TIMEFRAMES: TimeframeOption[] = [
  { label: "1m", value: "M1" },
  { label: "5m", value: "M5" },
  { label: "15m", value: "M15" },
  { label: "30m", value: "M30" },
  { label: "1h", value: "H1" },
  { label: "4h", value: "H4" },
  { label: "D", value: "D1" },
  { label: "W", value: "W1" },
  { label: "M", value: "MN1" },
];

const INDICATORS = [
  ["EMA_9", "EMA 9"], ["EMA_21", "EMA 21"], ["EMA_50", "EMA 50"],
  ["SMA_20", "SMA 20"], ["SMA_50", "SMA 50"], ["VWAP", "VWAP"],
  ["RSI_14", "RSI 14"], ["MACD", "MACD"], ["ATR_14", "ATR 14"],
  ["BBANDS_20_2", "Bollinger Bands"],
] as const;

const CHART_STYLES: Array<{ value: ChartStyleKind; label: string }> = [
  { value: "candles", label: "Candles" },
  { value: "hollow", label: "Hollow Candles" },
  { value: "heikin-ashi", label: "Heikin Ashi" },
  { value: "line", label: "Line" },
  { value: "area", label: "Area" },
];

const ALERTS_STORAGE_KEY = "quantumtrade-price-alerts-v1";
export type PriceAlert = ChartPriceAlert & { createdAt: string };

type Props = {
  datasets: Dataset[];
  selectedDataset: Dataset | null;
  currentPrice: number | null;
  selectedIndicators: string[];
  onToggleIndicator: (indicator: string, enabled: boolean) => void;
  onSelectDataset: (id: string) => void;
  onTimeframeChange: (timeframe: string) => void;
  activeTimeframeOverride?: string;
  chartStyle?: ChartStyleKind;
  onChartStyleChange?: (style: ChartStyleKind) => void;
  onAlertsChange?: (alerts: ChartPriceAlert[]) => void;
  isReplay: boolean;
  isReplayPlaying: boolean;
  replayPosition: number;
  replayMaximum: number;
  onReplayToggle: () => void;
  onReplayPlayToggle: () => void;
  onReplayPositionChange: (index: number) => void;
  onFullscreen: () => void;
  onPublish: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDrawingAction: (action: ChartDrawingAction) => void;
  onNotice: (message: string) => void;
  publishLabel?: string;
  previewMode?: boolean;
};

export function ReferenceChartToolbar({
  datasets,
  selectedDataset,
  currentPrice,
  selectedIndicators,
  onToggleIndicator,
  onSelectDataset,
  onTimeframeChange,
  activeTimeframeOverride,
  chartStyle = "candles",
  onChartStyleChange,
  onAlertsChange,
  isReplay,
  isReplayPlaying,
  replayPosition,
  replayMaximum,
  onReplayToggle,
  onReplayPlayToggle,
  onReplayPositionChange,
  onFullscreen,
  onPublish,
  onUndo,
  onRedo,
  onDrawingAction,
  onNotice,
  publishLabel = "Publish",
  previewMode = false,
}: Props) {
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [indicatorOpen, setIndicatorOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertPrice, setAlertPrice] = useState("");
  const [alertDirection, setAlertDirection] = useState<"above" | "below">("above");
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [showAlerts, setShowAlerts] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [activeDrawShortcut, setActiveDrawShortcut] = useState<ChartDrawingAction>("select");
  const previousPriceRef = useRef<number | null>(null);
  const alertsCallbackRef = useRef(onAlertsChange);
  useEffect(() => {
    alertsCallbackRef.current = onAlertsChange;
  }, [onAlertsChange]);

  const activeTimeframe = (activeTimeframeOverride ?? selectedDataset?.timeframe ?? "H1").toUpperCase();
  const availableSymbols = useMemo(() => [...new Set(datasets.map((item) => item.symbol))], [datasets]);

  const closePopovers = () => {
    setStyleOpen(false);
    setIndicatorOpen(false);
    setAlertOpen(false);
    setShowAlerts(false);
    setLayoutOpen(false);
  };

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const stored = window.localStorage.getItem(ALERTS_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as unknown;
          if (Array.isArray(parsed)) {
            const valid = parsed.filter((item): item is PriceAlert => Boolean(item && typeof item.id === "string" && typeof item.price === "number" && (item.direction === "above" || item.direction === "below")));
            setAlerts(valid);
            alertsCallbackRef.current?.(valid);
          }
        }
      } catch {
        // Alerts remain available in session memory.
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    alertsCallbackRef.current?.(alerts);
  }, [alerts]);

  useEffect(() => {
    if (currentPrice === null || !Number.isFinite(currentPrice)) {
      previousPriceRef.current = null;
      return;
    }
    const previousPrice = previousPriceRef.current;
    previousPriceRef.current = currentPrice;
    if (previousPrice === null) return;

    setAlerts((current) => {
      let changed = false;
      const next = current.map((alert) => {
        if (!alert.active) return alert;
        const crossed = alert.direction === "above"
          ? previousPrice < alert.price && currentPrice >= alert.price
          : previousPrice > alert.price && currentPrice <= alert.price;
        if (!crossed) return alert;
        changed = true;
        onNotice(`Price alert triggered at ${currentPrice.toFixed(2)} (${alert.direction} ${alert.price.toFixed(2)}).`);
        return { ...alert, active: false };
      });
      if (changed) {
        try { window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      }
      return changed ? next : current;
    });
  }, [currentPrice, onNotice]);

  const saveAlert = () => {
    const parsed = Number(alertPrice || (currentPrice ? currentPrice.toFixed(2) : ""));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onNotice("Enter a valid positive price for the alert.");
      return;
    }
    const next = [{ id: `${Date.now()}-${Math.round(Math.random() * 1e6)}`, price: parsed, direction: alertDirection, active: true, createdAt: new Date().toISOString() }, ...alerts];
    setAlerts(next);
    try { window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setAlertPrice("");
    setAlertOpen(false);
    setShowAlerts(true);
    onNotice(`Price alert saved: ${alertDirection} ${parsed.toFixed(2)}.`);
  };

  const previewSymbols = [
    { id: "sample-xauusd", symbol: "XAUUSD", timeframe: activeTimeframe, name: "Spot Gold · Reference Preview" },
  ];
  const searchableDatasets = datasets.length > 0 ? datasets : (previewMode ? previewSymbols as unknown as Dataset[] : []);
  const searchMatches = search.trim().length > 0 || searchFocused
    ? searchableDatasets
        .filter((dataset) => !search.trim() || `${dataset.symbol} ${dataset.name} ${dataset.timeframe}`.toLowerCase().includes(search.trim().toLowerCase()))
        .slice(0, 6)
    : [];

  const handleShortcutDraw = (action: ChartDrawingAction) => {
    setActiveDrawShortcut(action);
    onDrawingAction(action);
  };

  return (
    <div className="reference-chart-toolbar" dir="ltr">
      <div className="reference-symbol-search">
        <TerminalIcon name="search" size={16} />
        <input
          aria-label="Search symbols and datasets"
          placeholder="Search..."
          value={search}
          title="Search symbols and timeframes"
          onFocus={() => setSearchFocused(true)}
          onBlur={() => { window.setTimeout(() => setSearchFocused(false), 160); }}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && searchMatches[0]) {
              if (datasets.length > 0) onSelectDataset(searchMatches[0].id);
              else onNotice(`Selected ${searchMatches[0].symbol} (${activeTimeframe}).`);
              setSearch("");
              setSearchFocused(false);
            }
            if (event.key === "Escape") { setSearch(""); setSearchFocused(false); }
          }}
          list="qt-symbol-options"
        />
        <datalist id="qt-symbol-options">{availableSymbols.map((symbol) => <option value={symbol} key={symbol} />)}</datalist>
        {searchMatches.length > 0 ? (
          <div className="reference-search-results">
            {searchMatches.map((dataset) => (
              <button
                type="button"
                key={dataset.id}
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (datasets.some((d) => d.id === dataset.id)) onSelectDataset(dataset.id);
                  else onNotice(`Viewing ${dataset.symbol} · ${activeTimeframe} sample feed.`);
                  setSearch("");
                  setSearchFocused(false);
                }}
              >
                <strong>{dataset.symbol}</strong><span>{dataset.timeframe} · {dataset.name}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="reference-timeframes" role="group" aria-label="Chart timeframe">
        {TIMEFRAMES.map((option) => (
          <button
            type="button"
            key={option.value}
            className={activeTimeframe === option.value ? "is-active" : ""}
            onClick={() => onTimeframeChange(option.value)}
            title={`Switch chart to ${option.label}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="reference-toolbar-divider" />

      <div className="reference-toolbar-popover-wrap">
        <button
          type="button"
          className={`reference-toolbar-action${styleOpen ? " is-active" : ""}`}
          onClick={() => {
            const next = !styleOpen;
            closePopovers();
            setStyleOpen(next);
          }}
          aria-expanded={styleOpen}
          title="Chart candle style"
        >
          <TerminalIcon name="chart" size={14} /> {CHART_STYLES.find((s) => s.value === chartStyle)?.label.split(" ")[0] ?? "Candles"}
        </button>
        {styleOpen ? (
          <div className="reference-popover reference-layout-popover">
            <div className="reference-popover-title"><strong>Chart Style</strong><span>Series</span></div>
            {CHART_STYLES.map((item) => (
              <button
                type="button"
                key={item.value}
                className={`reference-layout-option${chartStyle === item.value ? " is-selected" : ""}`}
                onClick={() => { onChartStyleChange?.(item.value); setStyleOpen(false); }}
              >
                <span>◈</span><strong>{item.label}</strong><i>{chartStyle === item.value ? "Active" : ""}</i>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="reference-toolbar-popover-wrap">
        <button
          type="button"
          className={`reference-toolbar-action${indicatorOpen ? " is-active" : ""}`}
          onClick={() => {
            const next = !indicatorOpen;
            closePopovers();
            setIndicatorOpen(next);
          }}
          aria-expanded={indicatorOpen}
        >
          <TerminalIcon name="layers" size={15} /> Indicators{selectedIndicators.length > 0 ? <i className="reference-alert-count">{selectedIndicators.length}</i> : null}
        </button>
        {indicatorOpen ? (
          <div className="reference-popover reference-indicator-popover">
            <div className="reference-popover-title"><strong>Indicators</strong><span>{selectedIndicators.length} active</span></div>
            {INDICATORS.map(([key, label]) => (
              <label key={key} className="reference-indicator-option">
                <input type="checkbox" checked={selectedIndicators.includes(key)} onChange={(event) => onToggleIndicator(key, event.target.checked)} />
                <span>{label}</span>
              </label>
            ))}
            <p>{previewMode ? "Computed live on the preview chart bars across timeframes." : "Calculated dynamically from the selected Dataset."}</p>
          </div>
        ) : null}
      </div>

      <div className="reference-toolbar-popover-wrap">
        <button
          type="button"
          className={`reference-toolbar-action${alertOpen || showAlerts ? " is-active" : ""}`}
          onClick={() => {
            const next = !alertOpen;
            closePopovers();
            if (next && !alertPrice && currentPrice) setAlertPrice(currentPrice.toFixed(2));
            setAlertOpen(next);
          }}
        >
          <TerminalIcon name="bell" size={15} /> Alert{alerts.some((item) => item.active) ? <i className="reference-alert-count">{alerts.filter((item) => item.active).length}</i> : null}
        </button>
        {alertOpen ? (
          <div className="reference-popover reference-alert-popover">
            <div className="reference-popover-title"><strong>Create price alert</strong><button type="button" onClick={() => setAlertOpen(false)} aria-label="Close">×</button></div>
            <div className="reference-alert-form">
              <select value={alertDirection} onChange={(event) => setAlertDirection(event.target.value as "above" | "below")}>
                <option value="above">Crosses above</option>
                <option value="below">Crosses below</option>
              </select>
              <input inputMode="decimal" placeholder="Target price" value={alertPrice} onChange={(event) => setAlertPrice(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveAlert(); }} />
            </div>
            <div className="reference-alert-actions-row">
              <button type="button" className="reference-popover-primary" onClick={saveAlert}>Save alert</button>
              {alerts.length > 0 ? <button type="button" className="reference-popover-secondary" onClick={() => { setAlertOpen(false); setShowAlerts(true); }}>Manage ({alerts.length})</button> : null}
            </div>
          </div>
        ) : null}
      </div>

      <button type="button" className={`reference-toolbar-action${isReplay ? " is-active" : ""}`} onClick={onReplayToggle}>
        <TerminalIcon name="clock" size={15} /> Replay
      </button>

      <div className="reference-toolbar-draw-group" aria-label="Drawing shortcuts">
        <button type="button" title="Undo drawing (Ctrl+Z)" aria-label="Undo drawing" onClick={onUndo}><TerminalIcon name="undo" size={16} /></button>
        <button type="button" title="Redo drawing (Ctrl+Y)" aria-label="Redo drawing" onClick={onRedo}><TerminalIcon name="redo" size={16} /></button>
        <button type="button" className={activeDrawShortcut === "trendline" ? "is-active" : ""} title="Trendline" aria-label="Trendline" onClick={() => handleShortcutDraw("trendline")}><TerminalIcon name="pencil" size={16} /></button>
        <button type="button" className={activeDrawShortcut === "horizontal" ? "is-active" : ""} title="Horizontal level" aria-label="Horizontal line" onClick={() => handleShortcutDraw("horizontal")}><TerminalIcon name="hline" size={16} /></button>
        <button type="button" className={activeDrawShortcut === "measure" ? "is-active" : ""} title="Measure price and bars" aria-label="Measure price and time" onClick={() => handleShortcutDraw("measure")}><TerminalIcon name="wave" size={16} /></button>
        <button type="button" className={activeDrawShortcut === "channel" ? "is-active" : ""} title="Parallel channel" aria-label="Parallel channel" onClick={() => handleShortcutDraw("channel")}><TerminalIcon name="polyline" size={16} /></button>
        <button type="button" className={activeDrawShortcut === "range" ? "is-active" : ""} title="Rectangle / price range" aria-label="Price range" onClick={() => handleShortcutDraw("range")}><TerminalIcon name="rectangle" size={16} /></button>
        <button type="button" className={activeDrawShortcut === "select" ? "is-active" : ""} title="Crosshair / pan" aria-label="Select" onClick={() => handleShortcutDraw("select")}><TerminalIcon name="lasso" size={16} /></button>
      </div>

      <div className="reference-toolbar-spacer" />

      <div className="reference-toolbar-popover-wrap">
        <button
          type="button"
          className={`reference-toolbar-square${layoutOpen ? " is-active" : ""}`}
          onClick={() => {
            const next = !layoutOpen;
            closePopovers();
            setLayoutOpen(next);
          }}
          title="Chart layout & view"
          aria-label="Chart layout"
          aria-expanded={layoutOpen}
        >
          <TerminalIcon name="layout" size={17} />
        </button>
        {layoutOpen ? (
          <div className="reference-popover reference-layout-popover">
            <div className="reference-popover-title"><strong>Chart layout</strong><span>Workspace</span></div>
            <button type="button" className="reference-layout-option is-selected" onClick={() => { setLayoutOpen(false); onDrawingAction("fit"); onNotice("Fitted chart bars cleanly to viewport."); }}><span>▣</span><strong>Single chart · Fit view</strong><i>Active</i></button>
            <button type="button" className="reference-layout-option" onClick={() => { setLayoutOpen(false); onDrawingAction("clear"); onNotice("Cleared all manual chart drawings."); }}><span>✕</span><strong>Clear all drawings</strong><i>Reset</i></button>
          </div>
        ) : null}
      </div>

      <button type="button" className="reference-toolbar-square" onClick={onFullscreen} title="Fullscreen chart" aria-label="Fullscreen chart"><TerminalIcon name="maximize" size={17} /></button>
      <button type="button" className="reference-publish-button" onClick={onPublish}>{publishLabel}</button>

      {isReplay ? (
        <div className="reference-replay-strip">
          <strong>Replay</strong>
          <button type="button" onClick={onReplayPlayToggle}>{isReplayPlaying ? "Pause" : "Play"}</button>
          <button type="button" onClick={() => onReplayPositionChange(Math.min(replayMaximum, replayPosition + 1))} title="Step forward 1 candle">+1 Bar</button>
          <input type="range" min={10} max={Math.max(10, replayMaximum)} value={Math.min(Math.max(10, replayPosition), Math.max(10, replayMaximum))} onChange={(event) => onReplayPositionChange(Number(event.target.value))} aria-label="Replay position" />
          <span>{replayMaximum > 0 ? `${replayPosition + 1} / ${replayMaximum + 1}` : "No bars"}</span>
        </div>
      ) : null}

      {showAlerts ? (
        <div className="reference-popover reference-saved-alerts">
          <div className="reference-popover-title"><strong>Price alerts</strong><button type="button" onClick={() => setShowAlerts(false)} aria-label="Close">×</button></div>
          {alerts.length ? alerts.map((alert) => (
            <div className="reference-saved-alert" key={alert.id}>
              <span>{alert.direction === "above" ? "↑" : "↓"} {alert.price.toFixed(2)}</span>
              <small>{alert.active ? "Armed" : "Triggered"}</small>
              <button type="button" aria-label="Delete alert" onClick={() => {
                const next = alerts.filter((item) => item.id !== alert.id);
                setAlerts(next);
                try { window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
              }}>×</button>
            </div>
          )) : <p>No alerts saved.</p>}
        </div>
      ) : null}
    </div>
  );
}
