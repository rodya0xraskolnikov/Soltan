"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import type { Dataset, MarketBar, SystemStatus } from "@/lib/types";
import { computeVolumeProfile } from "@/lib/terminal-analytics";

type Props = {
  dataset: Dataset | null;
  bars: MarketBar[];
  systemStatus: SystemStatus | null;
  volumeSource: "real_volume" | "tick_volume" | null;
  previewMode?: boolean;
};

type PanelId = "volume-profile-panel" | "footprint-panel" | "order-book-panel";

const DEFAULT_ORDER: PanelId[] = ["volume-profile-panel", "footprint-panel", "order-book-panel"];
const LAYOUT_STORAGE_KEY = "quantumtrade-microstructure-layout-v3";

function money(value: number): string { return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

const panelLabels: Record<PanelId, string> = {
  "volume-profile-panel": "Volume Profile",
  "footprint-panel": "Footprint",
  "order-book-panel": "Order Book",
};

export function TerminalDataPanels({ dataset, bars, systemStatus, volumeSource, previewMode = false }: Props) {
  const [order, setOrder] = useState<PanelId[]>(DEFAULT_ORDER);
  const [enabled, setEnabled] = useState<Record<PanelId, boolean>>({ "volume-profile-panel": true, "footprint-panel": false, "order-book-panel": false });
  const [draggedId, setDraggedId] = useState<PanelId | null>(null);
  const [layoutReady, setLayoutReady] = useState(false);
  const profile = useMemo(
    () => computeVolumeProfile(bars, volumeSource, { binCount: 10, maxSampleBars: 320 }),
    [bars, volumeSource],
  );
  const orderFlowAvailable = systemStatus?.data_conditional_modules?.DELTA_FOOTPRINT === "AVAILABLE" || systemStatus?.data_conditional_modules?.DELTA_FOOTPRINT === "ENABLED";
  const orderBookAvailable = systemStatus?.data_conditional_modules?.MARKET_DEPTH_HEATMAP === "AVAILABLE" || systemStatus?.data_conditional_modules?.MARKET_DEPTH_HEATMAP === "ENABLED";

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as { order?: unknown; enabled?: unknown };
          const savedOrder = parsed.order;
          if (Array.isArray(savedOrder) && DEFAULT_ORDER.every((id) => savedOrder.includes(id))) setOrder(savedOrder as PanelId[]);
          if (parsed.enabled && typeof parsed.enabled === "object") setEnabled((current) => ({ ...current, ...(parsed.enabled as Partial<Record<PanelId, boolean>>) }));
        }
      } catch {
        // Fall back to the reference layout if browser storage is unavailable.
      } finally { setLayoutReady(true); }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!layoutReady) return;
    try { window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify({ order, enabled })); } catch { /* Layout remains usable in-memory. */ }
  }, [enabled, layoutReady, order]);

  const move = (id: PanelId, targetId: PanelId) => setOrder((current) => {
    const next = [...current];
    const from = next.indexOf(id);
    const to = next.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return current;
    next.splice(from, 1);
    next.splice(to, 0, id);
    return next;
  });

  const handleDrop = (event: DragEvent<HTMLElement>, targetId: PanelId) => {
    event.preventDefault();
    if (draggedId && draggedId !== targetId) move(draggedId, targetId);
    setDraggedId(null);
  };

  return (
    <section className="terminal-data-panels reference-data-panels" id="market-data-layers" aria-label="Volume profile, footprint and order book" data-symbol={previewMode ? "XAUUSD" : dataset?.symbol ?? "none"} data-preview={previewMode ? "true" : "false"}>
      {order.map((id) => {
        const isEnabled = enabled[id];
        const label = panelLabels[id];
        return (
          <article className={`terminal-data-card reference-data-card${id === "order-book-panel" ? " is-order-book" : ""}${draggedId === id ? " is-dragging" : ""}`} id={id} key={id} data-layer-active={isEnabled ? "true" : "false"} draggable onDragStart={(event) => { setDraggedId(id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", id); }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, id)} onDragEnd={() => setDraggedId(null)}>
            <div className="reference-data-card-heading"><h3>{label}</h3><button type="button" className={`reference-panel-switch${isEnabled ? " is-on" : ""}`} aria-label={`${isEnabled ? "Disable" : "Enable"} ${label} live layer`} title={`${isEnabled ? "Disable" : "Enable"} live ${label} layer`} aria-pressed={isEnabled} onClick={() => setEnabled((current) => ({ ...current, [id]: !current[id] }))}><i/></button></div>
            {id === "volume-profile-panel" ? (
                <div className="reference-profile-body">
                  <div className="reference-profile-histogram" aria-label={previewMode ? "Illustrative volume profile; not live" : profile ? "Estimated volume-at-price distribution" : "Volume profile unavailable"}>
                    {!previewMode && profile ? profile.bins.slice().reverse().map((bin, index) => <div className={`reference-profile-bin${bin.isPoc ? " is-poc" : ""}${bin.inValueArea ? " in-value-area" : ""}`} key={index} style={{ width: `${bin.widthPercent}%` }} title={`${money(bin.midpoint)} · ${Math.round(bin.volume).toLocaleString("en-US")}`}/>) : previewMode ? [24, 38, 53, 69, 92, 82, 66, 50, 35, 21].map((width, index) => <div className={`reference-profile-bin${index === 4 ? " is-poc" : index >= 2 && index <= 7 ? " in-value-area" : ""}`} key={index} style={{ width: `${width}%` }} />) : <div className="reference-profile-empty">{volumeSource ? "Insufficient volume data" : "No volume field in selected Dataset"}</div>}
                  </div>
                  <div className="reference-profile-levels">
                    <div><span>VAH</span><b>{!previewMode && profile ? money(profile.vah) : previewMode ? "4,019" : "—"}</b></div><div className="is-poc"><span>POC</span><b>{!previewMode && profile ? money(profile.poc) : previewMode ? "4,012" : "—"}</b></div><div><span>VAL</span><b>{!previewMode && profile ? money(profile.val) : previewMode ? "4,007" : "—"}</b></div>
                  </div>
                  <div className="reference-data-provenance">{!previewMode && profile ? `${volumeSource === "real_volume" ? "Real volume" : "Tick volume"} · estimated` : previewMode ? "Provenance caption" : "Volume source unavailable"}</div>
                </div>
              ) : id === "footprint-panel" ? (
                <div className="reference-footprint-body">
                  <div className="reference-footprint-head"><span>Bid × Ask</span><span>Delta</span></div>
                  <div className="reference-footprint-matrix" role="table" aria-label="Footprint matrix; trade-level bid and ask data unavailable">
                    {Array.from({ length: 4 }, (_, index) => (
                      <div className="reference-footprint-row" role="row" key={index}>
                        <span className="is-outer" role="cell" aria-hidden="true" />
                        <b className="is-bid" role="cell">{previewMode ? (["4,019", "4,011", "4,019", "4,017"][index]) : "—"}</b>
                        <b className="is-ask" role="cell">{previewMode ? (["4,013", "4,012", "4,012", "4,012"][index]) : "—"}</b>
                        <span className="is-outer" role="cell" aria-hidden="true" />
                      </div>
                    ))}
                  </div>
                  <div className="reference-data-provenance">{previewMode ? "Subtle layout, grid & status caption" : orderFlowAvailable ? "No trade rows returned" : "Trade-level data required · Delta unavailable"}</div>
                </div>
              ) : (
                <div className="reference-orderbook-body">
                  <div className="reference-orderbook-header"><span>Bid Size</span><span>Bid</span><span>Ask</span><span>Ask Size</span></div>
                  {Array.from({ length: 5 }, (_, index) => {
                    const sampleBid = [320, 509, 322, 370, 509][index];
                    const sampleAsk = [450, 458, 497, 439, 433][index];
                    return <div className="reference-orderbook-row" key={index} aria-label={previewMode ? `Illustrative depth row ${index + 1}` : `Depth row ${index + 1}; market depth unavailable`}><span><i aria-hidden="true" style={previewMode ? { width: `${Math.round(sampleBid / 520 * 100)}%` } : undefined}/></span><b>{previewMode ? sampleBid : "—"}</b><b>{previewMode ? sampleAsk : "—"}</b><span><i aria-hidden="true" style={previewMode ? { width: `${Math.round(sampleAsk / 520 * 100)}%` } : undefined}/></span></div>;
                  })}
                  <div className="reference-orderbook-empty">{previewMode ? "Illustrative depth · not live" : orderBookAvailable ? "No depth snapshots returned" : "Level 2 data unavailable"}</div>
                </div>
              )}
          </article>
        );
      })}
    </section>
  );
}
