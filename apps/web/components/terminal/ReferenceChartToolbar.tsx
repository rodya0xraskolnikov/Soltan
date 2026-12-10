"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Dataset } from "@/lib/types";
import type { ChartDrawingAction, ChartPriceAlert, ChartStyleKind } from "@/components/MarketChart";
import { DEFAULT_INDICATOR_CONFIGS, type IndicatorConfig } from "@/lib/chart-tv-helpers";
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
  { key: "EMA_9", label: "EMA", hasPeriod: true },
  { key: "EMA_21", label: "EMA", hasPeriod: true },
  { key: "EMA_50", label: "EMA", hasPeriod: true },
  { key: "SMA_20", label: "SMA", hasPeriod: true },
  { key: "SMA_50", label: "SMA", hasPeriod: true },
  { key: "VWAP", label: "Session VWAP", hasPeriod: false },
  { key: "RSI_14", label: "RSI", hasPeriod: true },
  { key: "MACD", label: "MACD Fast", hasPeriod: true },
  { key: "ATR_14", label: "ATR", hasPeriod: true },
  { key: "BBANDS_20_2", label: "Bollinger", hasPeriod: true, hasStdDev: true },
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
  indicatorConfigs?: Record<string, Partial<IndicatorConfig>>;
  onUpdateIndicatorConfig?: (key: string, patch: Partial<IndicatorConfig>) => void;
  onResetIndicatorConfigs?: () => void;
  showSessions?: boolean;
  onToggleSessions?: () => void;
  comparisonTarget?: string;
  onComparisonChange?: (target: string) => void;
  onCaptureScreenshot?: () => void;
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
  indicatorConfigs,
  onUpdateIndicatorConfig,
  onResetIndicatorConfigs,
  showSessions = false,
  onToggleSessions,
  comparisonTarget = "",
  onComparisonChange,
  onCaptureScreenshot,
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
  const [compareOpen, setCompareOpen] = useState(false);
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
  const comparableDatasets = useMemo(
    () => datasets.filter((dataset) => dataset.id !== selectedDataset?.id).slice(0, 6),
    [datasets, selectedDataset?.id],
  );

  const closePopovers = () => {
    setStyleOpen(false);
    setIndicatorOpen(false);
    setCompareOpen(false);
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
          placeholder="Search symbol..."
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
          title="Indicators & interactive parameter settings"
        >
          <TerminalIcon name="layers" size={15} /> Indicators{selectedIndicators.length > 0 ? <i className="reference-alert-count">{selectedIndicators.length}</i> : null}
        </button>
        {indicatorOpen ? (
          <div className="reference-popover reference-indicator-popover">
            <div className="reference-popover-title">
              <strong>Indicators &amp; Parameters</strong>
              {onResetIndicatorConfigs ? (
                <button type="button" className="reference-popover-reset" onClick={onResetIndicatorConfigs}>Reset</button>
              ) : (
                <span>{selectedIndicators.length} active</span>
              )}
            </div>
            <div className="reference-indicator-list">
              {INDICATORS.map((item) => {
                const defaults = DEFAULT_INDICATOR_CONFIGS[item.key] ?? { period: 14, color: "#38BDF8" };
                const cfg = indicatorConfigs?.[item.key];
                const period = cfg?.period ?? defaults.period;
                const stdDev = cfg?.stdDev ?? defaults.stdDev ?? 2;
                const color = cfg?.color ?? defaults.color;
                const enabled = selectedIndicators.includes(item.key);
                return (
                  <div key={item.key} className={`reference-indicator-config-row${enabled ? " is-enabled" : ""}`}>
                    <label className="reference-indicator-option">
                      <input type="checkbox" checked={enabled} onChange={(event) => onToggleIndicator(item.key, event.target.checked)} />
                      <span>{item.hasPeriod ? `${item.label} (${period})` : item.label}</span>
                    </label>
                    {onUpdateIndicatorConfig ? (
                      <div className="reference-indicator-controls">
                        {item.hasPeriod ? (
                          <input
                            type="number"
                            min={2}
                            max={500}
                            step={1}
                            value={period}
                            title={`${item.label} period`}
                            aria-label={`${item.label} period`}
                            className="reference-toolbar-num"
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isFinite(n)) onUpdateIndicatorConfig(item.key, { period: Math.max(2, Math.min(500, Math.round(n))) });
                            }}
                          />
                        ) : null}
                        {"hasStdDev" in item && item.hasStdDev ? (
                          <input
                            type="number"
                            min={0.5}
                            max={5}
                            step={0.1}
                            value={stdDev}
                            title="Bollinger StdDev multiplier"
                            aria-label="Bollinger StdDev multiplier"
                            className="reference-toolbar-num is-narrow"
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (Number.isFinite(n)) onUpdateIndicatorConfig(item.key, { stdDev: Math.max(0.5, Math.min(5, n)) });
                            }}
                          />
                        ) : null}
                        <input
                          type="color"
                          value={color}
                          title={`${item.label} color`}
                          aria-label={`${item.label} color`}
                          className="reference-toolbar-color"
                          onChange={(e) => onUpdateIndicatorConfig(item.key, { color: e.target.value })}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <p>{previewMode ? "Live preview computation with instant period & color styling." : "Calculated live from selected Dataset with custom parameters."}</p>
          </div>
        ) : null}
      </div>

      {onComparisonChange ? (
        <div className="reference-toolbar-popover-wrap">
          <button
            type="button"
            className={`reference-toolbar-action${compareOpen || Boolean(comparisonTarget) ? " is-active" : ""}`}
            onClick={() => {
              const next = !compareOpen;
              closePopovers();
              setCompareOpen(next);
            }}
            aria-expanded={compareOpen}
            title="Compare higher timeframe or secondary symbol overlay"
          >
            <TerminalIcon name="compare" size={14} /> Compare{comparisonTarget ? <i className="reference-alert-count">1</i> : null}
          </button>
          {compareOpen ? (
            <div className="reference-popover reference-compare-popover">
              <div className="reference-popover-title"><strong>Compare &amp; Multi-TF</strong><span>Overlay</span></div>
              <button
                type="button"
                className={`reference-layout-option${!comparisonTarget ? " is-selected" : ""}`}
                onClick={() => { onComparisonChange(""); setCompareOpen(false); }}
              >
                <span>○</span><strong>None (Single chart)</strong><i>{!comparisonTarget ? "Active" : ""}</i>
              </button>
              <button
                type="button"
                className={`reference-layout-option${comparisonTarget === "MTF:H4" ? " is-selected" : ""}`}
                onClick={() => { onComparisonChange("MTF:H4"); setCompareOpen(false); }}
              >
                <span>◫</span><strong>MTF · 4H Anchor</strong><i>{comparisonTarget === "MTF:H4" ? "Active" : "HTF"}</i>
              </button>
              <button
                type="button"
                className={`reference-layout-option${comparisonTarget === "MTF:D1" ? " is-selected" : ""}`}
                onClick={() => { onComparisonChange("MTF:D1"); setCompareOpen(false); }}
              >
                <span>◫</span><strong>MTF · Daily Anchor</strong><i>{comparisonTarget === "MTF:D1" ? "Active" : "HTF"}</i>
              </button>
              <button
                type="button"
                className={`reference-layout-option${comparisonTarget === "MTF:H1" ? " is-selected" : ""}`}
                onClick={() => { onComparisonChange("MTF:H1"); setCompareOpen(false); }}
              >
                <span>◫</span><strong>MTF · 1H Anchor</strong><i>{comparisonTarget === "MTF:H1" ? "Active" : "HTF"}</i>
              </button>
              {comparableDatasets.map((ds) => {
                const token = `DS:${ds.id}`;
                return (
                  <button
                    type="button"
                    key={ds.id}
                    className={`reference-layout-option${comparisonTarget === token ? " is-selected" : ""}`}
                    onClick={() => { onComparisonChange(token); setCompareOpen(false); }}
                  >
                    <span>◈</span><strong>{ds.symbol} · {ds.timeframe}</strong><i>{comparisonTarget === token ? "Active" : "Dataset"}</i>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {onToggleSessions ? (
        <button
          type="button"
          className={`reference-toolbar-action${showSessions ? " is-active" : ""}`}
          onClick={onToggleSessions}
          aria-pressed={showSessions}
          title="Toggle Asia / London / Overlap / New York UTC trading sessions"
        >
          <TerminalIcon name="sliders" size={14} /> Sessions
        </button>
      ) : null}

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
        <button type="button" title="Undo drawing (Ctrl+Z)" aria-label="Undo drawing" onClick={onUndo}><TerminalIcon name="undo" size={15} /></button>
        <button type="button" title="Redo drawing (Ctrl+Y)" aria-label="Redo drawing" onClick={onRedo}><TerminalIcon name="redo" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "trendline" ? "is-active" : ""} title="Trendline" aria-label="Trendline" onClick={() => handleShortcutDraw("trendline")}><TerminalIcon name="pencil" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "horizontal" ? "is-active" : ""} title="Horizontal level" aria-label="Horizontal line" onClick={() => handleShortcutDraw("horizontal")}><TerminalIcon name="hline" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "channel" ? "is-active" : ""} title="Parallel channel" aria-label="Parallel channel" onClick={() => handleShortcutDraw("channel")}><TerminalIcon name="polyline" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "range" ? "is-active" : ""} title="Price range zone" aria-label="Price range" onClick={() => handleShortcutDraw("range")}><TerminalIcon name="rectangle" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "fibonacci" ? "is-active" : ""} title="Fibonacci retracement" aria-label="Fibonacci retracement" onClick={() => handleShortcutDraw("fibonacci")}><TerminalIcon name="fib" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "long-position" ? "is-active" : ""} title="Long Risk/Reward setup" aria-label="Long position setup" onClick={() => handleShortcutDraw("long-position")}><TerminalIcon name="long-pos" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "short-position" ? "is-active" : ""} title="Short Risk/Reward setup" aria-label="Short position setup" onClick={() => handleShortcutDraw("short-position")}><TerminalIcon name="short-pos" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "annotation" ? "is-active" : ""} title="Text callout note" aria-label="Text callout" onClick={() => handleShortcutDraw("annotation")}><TerminalIcon name="text" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "measure" ? "is-active" : ""} title="Measure price & bars" aria-label="Measure price and time" onClick={() => handleShortcutDraw("measure")}><TerminalIcon name="wave" size={15} /></button>
        <button type="button" className={activeDrawShortcut === "select" ? "is-active" : ""} title="Crosshair / pan" aria-label="Select" onClick={() => handleShortcutDraw("select")}><TerminalIcon name="lasso" size={15} /></button>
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
          <TerminalIcon name="layout" size={16} />
        </button>
        {layoutOpen ? (
          <div className="reference-popover reference-layout-popover">
            <div className="reference-popover-title"><strong>Chart layout</strong><span>Workspace</span></div>
            <button type="button" className="reference-layout-option is-selected" onClick={() => { setLayoutOpen(false); onDrawingAction("fit"); onNotice("Fitted chart bars cleanly to viewport."); }}><span>▣</span><strong>Single chart · Fit view</strong><i>Active</i></button>
            <button type="button" className="reference-layout-option" onClick={() => { setLayoutOpen(false); onDrawingAction("clear"); onNotice("Cleared all manual chart drawings."); }}><span>✕</span><strong>Clear all drawings</strong><i>Reset</i></button>
          </div>
        ) : null}
      </div>

      <button
        type="button"
        className="reference-toolbar-square"
        onClick={() => {
          if (onCaptureScreenshot) onCaptureScreenshot();
          else onDrawingAction("screenshot");
        }}
        title="Export PNG screenshot of chart & overlays"
        aria-label="Save chart PNG screenshot"
      >
        <TerminalIcon name="camera" size={16} />
      </button>
      <button type="button" className="reference-toolbar-square" onClick={onFullscreen} title="Fullscreen chart" aria-label="Fullscreen chart"><TerminalIcon name="maximize" size={16} /></button>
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
