"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dataset } from "@/lib/types";
import type { ChartDrawingAction } from "@/components/MarketChart";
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

const ALERTS_STORAGE_KEY = "quantumtrade-price-alerts-v1";
type PriceAlert = { id: string; price: number; direction: "above" | "below"; active: boolean; createdAt: string };

type Props = {
  datasets: Dataset[];
  selectedDataset: Dataset | null;
  currentPrice: number | null;
  selectedIndicators: string[];
  onToggleIndicator: (indicator: string, enabled: boolean) => void;
  onSelectDataset: (id: string) => void;
  onTimeframeChange: (timeframe: string) => void;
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
  const [indicatorOpen, setIndicatorOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertPrice, setAlertPrice] = useState("");
  const [alertDirection, setAlertDirection] = useState<"above" | "below">("above");
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [showAlerts, setShowAlerts] = useState(false);
  const [layoutOpen, setLayoutOpen] = useState(false);
  const previousPriceRef = useRef<number | null>(null);

  const activeTimeframe = selectedDataset?.timeframe ?? "H1";
  const availableSymbols = useMemo(() => [...new Set(datasets.map((item) => item.symbol))], [datasets]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const stored = window.localStorage.getItem(ALERTS_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as unknown;
          if (Array.isArray(parsed)) setAlerts(parsed.filter((item): item is PriceAlert => Boolean(item && typeof item.id === "string" && typeof item.price === "number" && (item.direction === "above" || item.direction === "below"))));
        }
      } catch {
        // Alerts remain available for the current session if storage is blocked.
      }
    });
    return () => { active = false; };
  }, []);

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
        try { window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next)); } catch { /* In-memory alert state is still retained. */ }
      }
      return changed ? next : current;
    });
  }, [currentPrice, onNotice]);

  const saveAlert = () => {
    const parsed = Number(alertPrice);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      onNotice("Enter a valid positive price for the alert.");
      return;
    }
    const next = [{ id: `${Date.now()}-${Math.round(Math.random() * 1e6)}`, price: parsed, direction: alertDirection, active: true, createdAt: new Date().toISOString() }, ...alerts];
    setAlerts(next);
    try { window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next)); } catch { /* Keep the alert in memory. */ }
    setAlertPrice("");
    setAlertOpen(false);
    setShowAlerts(true);
    onNotice(`Price alert saved: ${alertDirection} ${parsed.toFixed(2)}.`);
  };

  const searchMatches = search.trim().length > 0
    ? datasets.filter((dataset) => `${dataset.symbol} ${dataset.name}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 6)
    : [];

  return (
    <div className="reference-chart-toolbar" dir="ltr">
      <div className="reference-symbol-search">
        <TerminalIcon name="search" size={17} />
        <input
          aria-label="Search symbols and datasets"
          placeholder="Search..."
          value={search}
          disabled={previewMode}
          title={previewMode ? "Dataset search is disabled in the static reference preview" : "Search symbols and datasets"}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && searchMatches[0]) {
              onSelectDataset(searchMatches[0].id);
              setSearch("");
            }
            if (event.key === "Escape") setSearch("");
          }}
          list="qt-symbol-options"
        />
        <datalist id="qt-symbol-options">{availableSymbols.map((symbol) => <option value={symbol} key={symbol} />)}</datalist>
        {searchMatches.length > 0 ? (
          <div className="reference-search-results">
            {searchMatches.map((dataset) => (
              <button type="button" key={dataset.id} onClick={() => { onSelectDataset(dataset.id); setSearch(""); }}>
                <strong>{dataset.symbol}</strong><span>{dataset.timeframe} · {dataset.name}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="reference-timeframes" role="group" aria-label="Chart timeframe">
        {TIMEFRAMES.map((option) => (
          <button type="button" key={option.value} className={activeTimeframe === option.value ? "is-active" : ""} disabled={previewMode} onClick={() => onTimeframeChange(option.value)} title={previewMode ? "The reference preview is fixed to the 1H illustrative chart" : `Switch to ${option.label}`}>
            {option.label}
          </button>
        ))}
      </div>

      <div className="reference-toolbar-divider" />
      <div className="reference-toolbar-popover-wrap">
        <button type="button" className={`reference-toolbar-action${indicatorOpen ? " is-active" : ""}`} disabled={previewMode} onClick={() => { setIndicatorOpen((value) => !value); setAlertOpen(false); setShowAlerts(false); }} aria-expanded={indicatorOpen}>
          <TerminalIcon name="layers" size={16} /> Indicators
        </button>
        {indicatorOpen ? (
          <div className="reference-popover reference-indicator-popover">
            <div className="reference-popover-title"><strong>Indicators</strong><span>{selectedIndicators.length} active</span></div>
            {INDICATORS.map(([key, label]) => (
              <label key={key} className="reference-indicator-option"><input type="checkbox" checked={selectedIndicators.includes(key)} onChange={(event) => onToggleIndicator(key, event.target.checked)} /><span>{label}</span></label>
            ))}
            <p>Calculated from the selected Dataset. Changes are reflected on the chart when the data engine responds.</p>
          </div>
        ) : null}
      </div>

      <div className="reference-toolbar-popover-wrap">
        <button type="button" className={`reference-toolbar-action${alertOpen || showAlerts ? " is-active" : ""}`} disabled={previewMode} onClick={() => { setAlertOpen((value) => !value); setIndicatorOpen(false); setShowAlerts(false); }}><TerminalIcon name="bell" size={16} /> Alert{alerts.some((item) => item.active) ? <i className="reference-alert-count">{alerts.filter((item) => item.active).length}</i> : null}</button>
        {alertOpen ? (
          <div className="reference-popover reference-alert-popover">
            <div className="reference-popover-title"><strong>Create price alert</strong><button type="button" onClick={() => setAlertOpen(false)} aria-label="Close">×</button></div>
            <div className="reference-alert-form"><select value={alertDirection} onChange={(event) => setAlertDirection(event.target.value as "above" | "below")}><option value="above">Crosses above</option><option value="below">Crosses below</option></select><input inputMode="decimal" placeholder="Target price" value={alertPrice} onChange={(event) => setAlertPrice(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveAlert(); }} /></div>
            <button type="button" className="reference-popover-primary" onClick={saveAlert}>Save alert</button>
          </div>
        ) : null}
      </div>

      <button type="button" className={`reference-toolbar-action${isReplay ? " is-active" : ""}`} disabled={previewMode} onClick={onReplayToggle}><TerminalIcon name="clock" size={15} /> Replay</button>
      <div className="reference-toolbar-draw-group" aria-label="Drawing shortcuts" aria-disabled={previewMode ? "true" : undefined}>
        <button type="button" disabled={previewMode} title="Undo drawing" aria-label="Undo drawing" onClick={onUndo}><TerminalIcon name="undo" size={18}/></button>
        <button type="button" disabled={previewMode} title="خط روند" aria-label="خط روند" onClick={() => onDrawingAction("trendline")}><TerminalIcon name="pencil" size={18}/></button>
        <button type="button" disabled={previewMode} title="Horizontal line" aria-label="Horizontal line" onClick={() => onDrawingAction("horizontal")}><TerminalIcon name="pen" size={18}/></button>
        <button type="button" disabled={previewMode} title="Measure price and time" aria-label="اندازه‌گیری" onClick={() => onDrawingAction("measure")}><TerminalIcon name="wave" size={18}/></button>
        <button type="button" disabled={previewMode} title="کانال موازی" aria-label="کانال موازی" onClick={() => onDrawingAction("channel")}><TerminalIcon name="polyline" size={18}/></button>
        <button type="button" disabled={previewMode} title="Price range" aria-label="Price range" onClick={() => onDrawingAction("range")}><TerminalIcon name="brush" size={18}/></button>
        <button type="button" disabled={previewMode} title="Select / pan" aria-label="Select" onClick={() => onDrawingAction("select")}><TerminalIcon name="lasso" size={18}/></button>
        <button type="button" disabled={previewMode} title="Redo drawing" aria-label="Redo drawing" onClick={onRedo}><TerminalIcon name="redo" size={18}/></button>
      </div>
      <div className="reference-toolbar-spacer" />
      <div className="reference-toolbar-popover-wrap">
        <button type="button" className={`reference-toolbar-square${layoutOpen ? " is-active" : ""}`} disabled={previewMode} onClick={() => { setLayoutOpen((value) => !value); setIndicatorOpen(false); setAlertOpen(false); setShowAlerts(false); }} title="Chart layout" aria-label="Chart layout" aria-expanded={layoutOpen}><TerminalIcon name="layout" size={18}/></button>
        {layoutOpen ? <div className="reference-popover reference-layout-popover">
          <div className="reference-popover-title"><strong>Chart layout</strong><span>Workspace</span></div>
          <button type="button" className="reference-layout-option is-selected" onClick={() => { setLayoutOpen(false); onNotice("Single chart layout selected."); }}><span>▣</span><strong>Single chart</strong><i>فعال</i></button>
          <button type="button" className="reference-layout-option" disabled><span>▥</span><strong>Two charts</strong><i>Next phase</i></button>
          <button type="button" className="reference-layout-option" disabled><span>▦</span><strong>Three charts</strong><i>Next phase</i></button>
        </div> : null}
      </div>
      <button type="button" className="reference-toolbar-square" onClick={onFullscreen} title="Fullscreen chart" aria-label="Fullscreen chart"><TerminalIcon name="maximize" size={18}/></button>
      <button type="button" className="reference-publish-button" onClick={onPublish}>{publishLabel}</button>

      {isReplay ? (
        <div className="reference-replay-strip">
          <strong>Replay</strong><button type="button" onClick={onReplayPlayToggle}>{isReplayPlaying ? "Pause" : "Play"}</button>
          <input type="range" min={0} max={Math.max(0, replayMaximum)} value={Math.min(replayPosition, Math.max(0, replayMaximum))} onChange={(event) => onReplayPositionChange(Number(event.target.value))} aria-label="Replay position" />
          <span>{replayMaximum > 0 ? `${replayPosition + 1} / ${replayMaximum + 1}` : "No bars"}</span>
        </div>
      ) : null}

      {showAlerts ? (
        <div className="reference-popover reference-saved-alerts">
          <div className="reference-popover-title"><strong>Price alerts</strong><button type="button" onClick={() => setShowAlerts(false)} aria-label="Close">×</button></div>
          {alerts.length ? alerts.map((alert) => <div className="reference-saved-alert" key={alert.id}><span>{alert.direction === "above" ? "↑" : "↓"} {alert.price.toFixed(2)}</span><small>{alert.active ? "Armed" : "Triggered"}</small><button type="button" onClick={() => { const next = alerts.filter((item) => item.id !== alert.id); setAlerts(next); try { window.localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next)); } catch { /* Keep local state. */ } }}>×</button></div>) : <p>No alerts saved.</p>}
        </div>
      ) : null}
    </div>
  );
}
