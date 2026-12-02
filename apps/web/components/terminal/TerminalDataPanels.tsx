"use client";

import { useEffect, useMemo, useState, type DragEvent } from "react";
import type { Dataset, MarketBar, SystemStatus } from "@/lib/types";

type Props = {
  dataset: Dataset | null;
  bars: MarketBar[];
  systemStatus: SystemStatus | null;
  volumeSource: "real_volume" | "tick_volume" | null;
};

type PanelId = "volume-profile-panel" | "footprint-panel" | "order-book-panel";
type ProfileBin = { lower: number; upper: number; volume: number; width: number; isPoc: boolean; inValueArea: boolean };

const PROFILE_BINS = 22;
const DEFAULT_ORDER: PanelId[] = ["volume-profile-panel", "footprint-panel", "order-book-panel"];
const LAYOUT_STORAGE_KEY = "quantumtrade-microstructure-layout-v2";

function createProfile(bars: MarketBar[], volumeSource: "real_volume" | "tick_volume" | null): { bins: ProfileBin[]; poc: number; vah: number; val: number } | null {
  if (!volumeSource || bars.length < 3) return null;
  const sample = bars.slice(-320);
  const min = Math.min(...sample.map((bar) => Number(bar.low)));
  const max = Math.max(...sample.map((bar) => Number(bar.high)));
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return null;
  const step = (max - min) / PROFILE_BINS;
  const volumes = Array.from({ length: PROFILE_BINS }, () => 0);
  for (const bar of sample) {
    const volume = Number(bar[volumeSource] ?? 0);
    if (!Number.isFinite(volume) || volume <= 0) continue;
    const lowIndex = Math.max(0, Math.min(PROFILE_BINS - 1, Math.floor((Number(bar.low) - min) / step)));
    const highIndex = Math.max(0, Math.min(PROFILE_BINS - 1, Math.floor((Number(bar.high) - min) / step)));
    const count = Math.max(1, highIndex - lowIndex + 1);
    for (let index = lowIndex; index <= highIndex; index += 1) volumes[index] += volume / count;
  }
  const maximum = Math.max(...volumes);
  const pocIndex = volumes.indexOf(maximum);
  if (maximum <= 0 || pocIndex < 0) return null;
  const target = volumes.reduce((sum, value) => sum + value, 0) * 0.7;
  let lowIndex = pocIndex;
  let highIndex = pocIndex;
  let accumulated = volumes[pocIndex];
  while (accumulated < target && (lowIndex > 0 || highIndex < PROFILE_BINS - 1)) {
    const lowerVolume = lowIndex > 0 ? volumes[lowIndex - 1] : -1;
    const upperVolume = highIndex < PROFILE_BINS - 1 ? volumes[highIndex + 1] : -1;
    if (upperVolume >= lowerVolume && highIndex < PROFILE_BINS - 1) { highIndex += 1; accumulated += volumes[highIndex]; }
    else if (lowIndex > 0) { lowIndex -= 1; accumulated += volumes[lowIndex]; }
    else break;
  }
  return {
    bins: volumes.map((volume, index) => ({ lower: min + index * step, upper: min + (index + 1) * step, volume, width: maximum > 0 ? (volume / maximum) * 100 : 0, isPoc: index === pocIndex, inValueArea: index >= lowIndex && index <= highIndex })),
    poc: min + (pocIndex + 0.5) * step,
    vah: min + (highIndex + 1) * step,
    val: min + lowIndex * step,
  };
}

function money(value: number): string { return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

const panelLabels: Record<PanelId, string> = {
  "volume-profile-panel": "Volume Profile",
  "footprint-panel": "Footprint",
  "order-book-panel": "Order Book",
};

export function TerminalDataPanels({ dataset, bars, systemStatus, volumeSource }: Props) {
  const [order, setOrder] = useState<PanelId[]>(DEFAULT_ORDER);
  const [enabled, setEnabled] = useState<Record<PanelId, boolean>>({ "volume-profile-panel": true, "footprint-panel": true, "order-book-panel": true });
  const [draggedId, setDraggedId] = useState<PanelId | null>(null);
  const [layoutReady, setLayoutReady] = useState(false);
  const profile = useMemo(() => createProfile(bars, volumeSource), [bars, volumeSource]);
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
    <section className="terminal-data-panels reference-data-panels" id="market-data-layers" aria-label="Volume profile, footprint and order book" data-symbol={dataset?.symbol ?? "none"}>
      {order.map((id) => {
        const isEnabled = enabled[id];
        const label = panelLabels[id];
        return (
          <article className={`terminal-data-card reference-data-card${id === "order-book-panel" ? " is-order-book" : ""}${draggedId === id ? " is-dragging" : ""}`} id={id} key={id} draggable onDragStart={(event) => { setDraggedId(id); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", id); }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => handleDrop(event, id)} onDragEnd={() => setDraggedId(null)}>
            <div className="reference-data-card-heading"><h3>{label}</h3><button type="button" className={`reference-panel-switch${isEnabled ? " is-on" : ""}`} aria-label={`${isEnabled ? "Hide" : "Show"} ${label}`} aria-pressed={isEnabled} onClick={() => setEnabled((current) => ({ ...current, [id]: !current[id] }))}><i/></button></div>
            {isEnabled ? (
              id === "volume-profile-panel" ? (
                <div className="reference-profile-body">
                  <div className="reference-profile-histogram" aria-label={profile ? "Estimated volume-at-price distribution" : "Volume profile unavailable"}>
                    {profile ? profile.bins.slice().reverse().map((bin, index) => <div className={`reference-profile-bin${bin.isPoc ? " is-poc" : ""}${bin.inValueArea ? " in-value-area" : ""}`} key={index} style={{ width: `${Math.max(2, bin.width)}%` }} title={`${money((bin.lower + bin.upper) / 2)} · ${Math.round(bin.volume).toLocaleString("en-US")}`}/>) : <div className="reference-profile-empty">{volumeSource ? "Insufficient volume data" : "No volume field in selected Dataset"}</div>}
                  </div>
                  <div className="reference-profile-levels">
                    <div><span>VAH</span><b>{profile ? money(profile.vah) : "—"}</b></div><div className="is-poc"><span>POC</span><b>{profile ? money(profile.poc) : "—"}</b></div><div><span>VAL</span><b>{profile ? money(profile.val) : "—"}</b></div>
                  </div>
                  <div className="reference-data-provenance">{profile ? `${volumeSource === "real_volume" ? "Broker-reported real volume" : "Broker tick volume"} · OHLC range allocation estimate` : "Volume profile waits for a compatible volume field"}</div>
                </div>
              ) : id === "footprint-panel" ? (
                <div className="reference-footprint-body">
                  <div className="reference-footprint-head"><span>Bid × Ask</span><span>Delta</span></div>
                  <div className="reference-footprint-placeholder"><div className="reference-footprint-grid" aria-hidden="true">{Array.from({ length: 30 }, (_, index) => <i key={index}/>)}</div><div><strong>{orderFlowAvailable ? "Provider connected; no trade rows returned" : "Trade-level data required"}</strong><span>Bid/Ask volume and aggressor side are not present in this Dataset.</span></div></div>
                  <div className="reference-data-provenance">No estimated Delta is shown.</div>
                </div>
              ) : (
                <div className="reference-orderbook-body">
                  <div className="reference-orderbook-header"><span>Bid Size</span><span>خرید (Bid)</span><span>فروش (Ask)</span><span>Ask Size</span></div>
                  {Array.from({ length: 5 }, (_, index) => <div className="reference-orderbook-row" key={index}><span>—</span><b>—</b><b>—</b><span>—</span></div>)}
                  <div className="reference-orderbook-empty">{orderBookAvailable ? "No depth snapshots returned" : "Level 2 / Market-by-Order provider not connected"}</div>
                </div>
              )
            ) : <div className="reference-panel-hidden">{label} hidden · select the switch to restore</div>}
          </article>
        );
      })}
    </section>
  );
}
