"use client";

import { useState } from "react";
import type { ChartStyleKind } from "@/components/MarketChart";
import {
  formatPriceValue,
  formatUtcDateTime,
  type AnalysisConceptFlags,
  type CandlePoint,
  type KeyLevelEntry,
  type MarketRegimeAssessment,
  type StructureIctSynthesis,
  type VisualStripAnalytics,
} from "@/lib/market-analysis-workstation";
import { MaIcon } from "@/components/terminal/market-analysis/MarketAnalysisPrimitives";

export type AnalysisJournalNote = {
  id: string;
  createdAtUtc: string;
  symbol: string;
  timeframe: string;
  text: string;
  snapshot?: {
    price: string;
    regime: string;
    bias: string;
    poc: string | null;
  };
};

export function ChartInspectorDock({
  structureIct,
  regime,
  keyLevels,
  selectedLevelId,
  onSelectLevel,
  concepts,
  onToggleConcept,
  priceDecimals,
  chartStyle,
  onChartStyleChange,
  chartHeight,
  onChartHeightChange,
  showProvenance,
  onToggleProvenance,
}: {
  structureIct: StructureIctSynthesis;
  regime: MarketRegimeAssessment;
  keyLevels: KeyLevelEntry[];
  selectedLevelId: string | null;
  onSelectLevel: (level: KeyLevelEntry | null) => void;
  concepts: AnalysisConceptFlags;
  onToggleConcept: (key: keyof AnalysisConceptFlags) => void;
  priceDecimals: number;
  chartStyle: ChartStyleKind;
  onChartStyleChange: (style: ChartStyleKind) => void;
  chartHeight: number;
  onChartHeightChange: (height: number) => void;
  showProvenance: boolean;
  onToggleProvenance: () => void;
}) {
  const [inspectorTab, setInspectorTab] = useState<"ict" | "sessions" | "settings">("ict");
  const { ict, swings, latestSwingHigh, latestSwingLow, sessionClock } = structureIct;

  const recentHighs = swings.filter((s) => s.type === "high").slice(-2);
  const recentLows = swings.filter((s) => s.type === "low").slice(-2);
  const structureSequence =
    recentHighs.length === 2 && recentLows.length === 2
      ? `${recentHighs[1].label} / ${recentLows[1].label}`
      : swings.at(-1)?.label ?? "—";

  const lastBos = [...(ict?.structureEvents ?? [])].reverse().find((ev) => ev.label === "BOS") ?? null;
  const lastChoch = [...(ict?.structureEvents ?? [])].reverse().find((ev) => ev.label === "CHoCH") ?? null;

  const latestFvg = [...(ict?.zones ?? [])].reverse().find((z) => z.kind === "FVG") ?? null;
  const latestOb = [...(ict?.zones ?? [])].reverse().find((z) => z.kind === "OB") ?? null;

  const triggerZoneHighlight = (id: string, label: string, price: number | null, tone: KeyLevelEntry["tone"], note: string) => {
    if (price === null || !Number.isFinite(price)) return;
    const existing = keyLevels.find((lvl) => lvl.id === id);
    if (existing) {
      onSelectLevel(selectedLevelId === existing.id ? null : existing);
      return;
    }
    const syntheticEntry: KeyLevelEntry = {
      id,
      category: "structure",
      label,
      shortLabel: label,
      price,
      sourceKind: "PROXY",
      methodNote: note,
      timeframe: "CHART",
      formedAtUtc: null,
      distanceAbs: null,
      distancePct: null,
      distanceAtr: null,
      status: "Reference",
      tone,
    };
    onSelectLevel(selectedLevelId === id ? null : syntheticEntry);
  };

  const conceptRows: Array<{ key: keyof AnalysisConceptFlags; label: string }> = [
    { key: "marketStructure", label: "ساختار بازار (BOS / CHoCH)" },
    { key: "fvg", label: "نواحی FVG" },
    { key: "orderBlocks", label: "Order Blocks" },
    { key: "liquiditySweep", label: "جاروی نقدینگی (Sweeps)" },
    { key: "sessions", label: "سشن‌های معاملاتی" },
    { key: "killZones", label: "کیل‌زون‌های DST" },
    { key: "premiumDiscount", label: "خط تعادل Premium / Discount" },
  ];

  return (
    <aside className="maq-hero-dock" aria-label="پنل بازرس ابزارهای ICT و سشن‌ها">
      <section className="ma-card maq-dock-card">
        <div className="maq-dock-tabs" role="tablist" aria-label="بخش‌های بازرس">
          {[
            { id: "ict", label: "ابزار ICT" },
            { id: "sessions", label: "سشن‌ها" },
            { id: "settings", label: "تنظیمات" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={inspectorTab === tab.id}
              className={inspectorTab === tab.id ? "is-active" : ""}
              data-no-fa-translate={tab.id === "ict" ? true : undefined}
              onClick={() => setInspectorTab(tab.id as typeof inspectorTab)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {inspectorTab === "ict" ? (
          <div className="maq-dock-body">
            <div className="maq-dock-section">
              <h3>ساختار بازار</h3>
              <div className="maq-dock-kv">
                <div>
                  <span>روند</span>
                  <strong
                    data-no-fa-translate
                    className={ict?.trend === "Uptrend" ? "is-green" : ict?.trend === "Downtrend" ? "is-red" : "is-cyan"}
                  >
                    {ict?.trend ?? regime.titleEn}
                  </strong>
                </div>
                <div>
                  <span>ساختار</span>
                  <strong className="is-cyan" dir="ltr" data-no-fa-translate>
                    {structureSequence}
                  </strong>
                </div>
                <div>
                  <span>آخرین BOS</span>
                  <strong dir="ltr" data-no-fa-translate>
                    {lastBos ? `${formatPriceValue(lastBos.price, priceDecimals)} · ${lastBos.time.slice(11, 16)} UTC` : "—"}
                  </strong>
                </div>
                <div>
                  <span>آخرین CHoCH</span>
                  <strong dir="ltr" data-no-fa-translate>
                    {lastChoch ? `${formatPriceValue(lastChoch.price, priceDecimals)} · ${lastChoch.time.slice(11, 16)} UTC` : "—"}
                  </strong>
                </div>
                <div>
                  <span data-no-fa-translate>Swing High</span>
                  <strong dir="ltr">{formatPriceValue(latestSwingHigh?.price ?? ict?.swingHigh, priceDecimals)}</strong>
                </div>
                <div>
                  <span data-no-fa-translate>Swing Low</span>
                  <strong dir="ltr">{formatPriceValue(latestSwingLow?.price ?? ict?.swingLow, priceDecimals)}</strong>
                </div>
              </div>
            </div>

            <div className="maq-dock-section">
              <h3>سطوح کلیدی ICT</h3>
              <div className="maq-dock-levels">
                <button
                  type="button"
                  className={selectedLevelId === "dock-premium" ? "is-selected" : ""}
                  disabled={!ict?.premium}
                  onClick={() =>
                    triggerZoneHighlight(
                      "dock-premium",
                      "Premium",
                      ict?.premium ? (ict.premium.lower + ict.premium.upper) / 2 : null,
                      "red",
                      "محدوده بالایی سوئینگ (Premium)",
                    )
                  }
                >
                  <span data-no-fa-translate>
                    <i className="maq-swatch is-red" />
                    ناحیه Premium
                  </span>
                  <bdi dir="ltr">
                    {ict?.premium
                      ? `${formatPriceValue(ict.premium.lower, priceDecimals)} – ${formatPriceValue(ict.premium.upper, priceDecimals)}`
                      : "—"}
                  </bdi>
                </button>
                <button
                  type="button"
                  className={selectedLevelId === "dock-discount" ? "is-selected" : ""}
                  disabled={!ict?.discount}
                  onClick={() =>
                    triggerZoneHighlight(
                      "dock-discount",
                      "Discount",
                      ict?.discount ? (ict.discount.lower + ict.discount.upper) / 2 : null,
                      "green",
                      "محدوده پایینی سوئینگ (Discount)",
                    )
                  }
                >
                  <span data-no-fa-translate>
                    <i className="maq-swatch is-green" />
                    ناحیه Discount
                  </span>
                  <bdi dir="ltr">
                    {ict?.discount
                      ? `${formatPriceValue(ict.discount.lower, priceDecimals)} – ${formatPriceValue(ict.discount.upper, priceDecimals)}`
                      : "—"}
                  </bdi>
                </button>
                <button
                  type="button"
                  className={selectedLevelId === "dock-fvg" ? "is-selected" : ""}
                  disabled={!latestFvg}
                  onClick={() =>
                    triggerZoneHighlight(
                      "dock-fvg",
                      "FVG",
                      latestFvg ? (latestFvg.lower + latestFvg.upper) / 2 : null,
                      "cyan",
                      "آخرین شکاف ارزش منصفانه فعال",
                    )
                  }
                >
                  <span data-no-fa-translate>
                    <i className="maq-swatch is-cyan" />
                    ناحیه FVG
                  </span>
                  <bdi dir="ltr">
                    {latestFvg
                      ? `${formatPriceValue(latestFvg.lower, priceDecimals)} – ${formatPriceValue(latestFvg.upper, priceDecimals)}`
                      : "—"}
                  </bdi>
                </button>
                <button
                  type="button"
                  className={selectedLevelId === "dock-ob" ? "is-selected" : ""}
                  disabled={!latestOb}
                  onClick={() =>
                    triggerZoneHighlight(
                      "dock-ob",
                      "OB",
                      latestOb ? (latestOb.lower + latestOb.upper) / 2 : null,
                      "gold",
                      "آخرین بلاک سفارش تاییدشده",
                    )
                  }
                >
                  <span data-no-fa-translate>
                    <i className="maq-swatch is-purple" />
                    Order Block
                  </span>
                  <bdi dir="ltr">
                    {latestOb
                      ? `${formatPriceValue(latestOb.lower, priceDecimals)} – ${formatPriceValue(latestOb.upper, priceDecimals)}`
                      : "—"}
                  </bdi>
                </button>
              </div>
            </div>

            <div className="maq-dock-section">
              <h3>نواحی نقدینگی</h3>
              <div className="maq-dock-levels">
                <button
                  type="button"
                  className={selectedLevelId === "dock-bsl" ? "is-selected" : ""}
                  disabled={!ict?.buySideLiquidity}
                  onClick={() =>
                    triggerZoneHighlight(
                      "dock-bsl",
                      "BSL",
                      ict?.buySideLiquidity ?? null,
                      "red",
                      "نقدینگی سمت خرید (بالای سقف‌ها)",
                    )
                  }
                >
                  <span data-no-fa-translate>
                    <i className="maq-swatch is-purple" />
                    Buy-Side Liquidity
                  </span>
                  <bdi dir="ltr">{formatPriceValue(ict?.buySideLiquidity, priceDecimals)}</bdi>
                </button>
                <button
                  type="button"
                  className={selectedLevelId === "dock-ssl" ? "is-selected" : ""}
                  disabled={!ict?.sellSideLiquidity}
                  onClick={() =>
                    triggerZoneHighlight(
                      "dock-ssl",
                      "SSL",
                      ict?.sellSideLiquidity ?? null,
                      "green",
                      "نقدینگی سمت فروش (زیر کف‌ها)",
                    )
                  }
                >
                  <span data-no-fa-translate>
                    <i className="maq-swatch is-cyan" />
                    Sell-Side Liquidity
                  </span>
                  <bdi dir="ltr">{formatPriceValue(ict?.sellSideLiquidity, priceDecimals)}</bdi>
                </button>
              </div>
            </div>
          </div>
        ) : inspectorTab === "sessions" ? (
          <div className="maq-dock-body">
            <div className="maq-dock-section">
              <h3>ساعت مرجع سشن‌ها (DST)</h3>
              {sessionClock ? (
                <>
                  <div className="maq-clock-pills">
                    <span>
                      NY <bdi dir="ltr">{sessionClock.nyTimeLabel}</bdi>
                    </span>
                    <span>
                      LON <bdi dir="ltr">{sessionClock.londonTimeLabel}</bdi>
                    </span>
                    <span>
                      UTC <bdi dir="ltr">{sessionClock.utcTimeLabel}</bdi>
                    </span>
                  </div>
                  <ul className="maq-killzone-list">
                    {sessionClock.windows.map((win) => (
                      <li key={win.id} className={win.isActive ? "is-active" : ""}>
                        <span>{win.label}</span>
                        <small dir="ltr">{win.utcWindow}</small>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="maq-empty-note">داده زمانی برای سشن‌ها در دسترس نیست.</p>
              )}
            </div>
          </div>
        ) : (
          <div className="maq-dock-body">
            <div className="maq-dock-section">
              <h3>پیکربندی نمایش نمودار</h3>
              <div className="maq-dock-settings-grid">
                <label>
                  <span>سبک کندل</span>
                  <select value={chartStyle} onChange={(e) => onChartStyleChange(e.target.value as ChartStyleKind)}>
                    <option value="candles">Candles</option>
                    <option value="hollow">Hollow</option>
                    <option value="heikin-ashi">Heikin-Ashi</option>
                    <option value="line">Line</option>
                    <option value="area">Area</option>
                  </select>
                </label>
                <div>
                  <span>ارتفاع نمودار</span>
                  <div className="maq-height-pills">
                    {[380, 492, 620].map((h) => (
                      <button
                        key={h}
                        type="button"
                        className={Math.round(chartHeight) === h ? "is-active" : ""}
                        onClick={() => onChartHeightChange(h)}
                      >
                        <bdi dir="ltr">{h}px</bdi>
                      </button>
                    ))}
                  </div>
                </div>
                <label className="maq-switch-row">
                  <span>نمایش یادداشت منشأ داده (Provenance)</span>
                  <input type="checkbox" checked={showProvenance} onChange={onToggleProvenance} />
                </label>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="ma-card maq-dock-card">
        <div className="maq-dock-card-title">
          <MaIcon name="calendar" size={14} />
          <strong>سشن‌ها و کیل‌زون‌ها</strong>
        </div>
        {sessionClock ? (
          <div className="maq-session-compact">
            {sessionClock.windows.slice(0, 5).map((win) => (
              <div key={win.id} className={`maq-session-row${win.isActive ? " is-active" : ""}`}>
                <span>{win.label.replace(/\(.*?\)/g, "").trim()}</span>
                <bdi dir="ltr">{win.utcWindow.replace(" UTC", "")}</bdi>
              </div>
            ))}
          </div>
        ) : (
          <p className="maq-empty-note">سشن‌ها با بارگذاری کندل‌های بسته فعال می‌شوند.</p>
        )}

        <div className="maq-divider-line" />
        <div className="maq-dock-card-title">
          <MaIcon name="layers" size={14} />
          <strong>مفاهیم و لایه‌های تحلیلی</strong>
        </div>
        <div className="maq-concept-toggles">
          {conceptRows.map((row) => {
            const enabled = concepts[row.key];
            return (
              <button
                key={row.key}
                type="button"
                role="switch"
                aria-checked={enabled}
                className={`maq-concept-row${enabled ? " is-on" : ""}`}
                onClick={() => onToggleConcept(row.key)}
              >
                <span>{row.label}</span>
                <span className="maq-toggle-track" aria-hidden="true">
                  <i />
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}

export function VisualInsightsStrip({
  candles,
  structureIct,
  visual,
  priceDecimals,
  onFocusSection,
}: {
  candles: CandlePoint[];
  structureIct: StructureIctSynthesis;
  visual: VisualStripAnalytics;
  priceDecimals: number;
  onFocusSection: (tab: "Market Structure" | "Liquidity" | "Key Levels") => void;
}) {
  const { ict, swings, latestSwingHigh } = structureIct;
  const previewCandles = candles.slice(-28);
  const previewMin = previewCandles.length ? Math.min(...previewCandles.map((c) => c.low)) : 0;
  const previewMax = previewCandles.length ? Math.max(...previewCandles.map((c) => c.high)) : 1;
  const previewSpan = previewMax - previewMin || 1;
  const yOf = (price: number) => 62 - ((price - previewMin) / previewSpan) * 52;

  const recentPivots = swings.filter((s) => s.index >= Math.max(0, candles.length - 28)).slice(-4);
  const ratioAngle = visual.confluence.ratioPct ?? 0;

  return (
    <section className="maq-visual-strip" aria-label="کارت‌های تحلیلی چندگانه">
      {/* 1. Market Structure Analysis */}
      <article className="ma-card maq-visual-card">
        <header className="maq-visual-head">
          <h3>تحلیل ساختار بازار</h3>
          <button type="button" onClick={() => onFocusSection("Market Structure")} aria-label="مشاهده جزئیات ساختار">
            جزئیات
          </button>
        </header>
        <div className="maq-mini-chart-box">
          {previewCandles.length >= 6 ? (
            <svg viewBox="0 0 220 72" className="maq-mini-svg" aria-hidden="true">
              {previewCandles.map((c, idx) => {
                const x = 6 + (idx / Math.max(1, previewCandles.length - 1)) * 208;
                const openY = yOf(c.open);
                const closeY = yOf(c.close);
                const highY = yOf(c.high);
                const lowY = yOf(c.low);
                const bull = c.close >= c.open;
                const col = bull ? "#2AD39B" : "#E65C6E";
                return (
                  <g key={idx}>
                    <line x1={x} y1={highY} x2={x} y2={lowY} stroke={col} strokeWidth="1" opacity="0.85" />
                    <rect
                      x={x - 2.1}
                      y={Math.min(openY, closeY)}
                      width="4.2"
                      height={Math.max(1.8, Math.abs(closeY - openY))}
                      fill={col}
                      rx="0.6"
                    />
                  </g>
                );
              })}
              {recentPivots.map((sw, idx) => {
                const relIdx = sw.index - (candles.length - previewCandles.length);
                const x = 6 + (Math.max(0, Math.min(previewCandles.length - 1, relIdx)) / Math.max(1, previewCandles.length - 1)) * 208;
                const y = Math.max(11, Math.min(65, yOf(sw.price) + (sw.type === "high" ? -7 : 10)));
                return (
                  <g key={`${sw.index}-${idx}`}>
                    <rect x={x - 10} y={y - 7} width="20" height="10" rx="2.5" fill="rgba(16, 30, 44, 0.92)" stroke={sw.type === "high" ? "#E65C6E" : "#2AD39B"} strokeWidth="0.7" />
                    <text x={x} y={y} textAnchor="middle" fill="#E6EEF3" fontSize="6.5" fontWeight="700">
                      {sw.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <span className="maq-empty-note">داده کافی نیست</span>
          )}
        </div>
        <div className="maq-visual-meta">
          <div>
            <span>ساختار</span>
            <strong>{visual.structureLabel}</strong>
          </div>
          <div>
            <span>روند</span>
            <strong className={ict?.trend === "Uptrend" ? "is-green" : ict?.trend === "Downtrend" ? "is-red" : "is-cyan"}>
              {ict?.trend ?? "Unavailable"}
            </strong>
          </div>
          <div>
            <span>سطح مرجع</span>
            <strong dir="ltr">{formatPriceValue(latestSwingHigh?.price ?? candles.at(-1)?.close, priceDecimals)}</strong>
          </div>
        </div>
      </article>

      {/* 2. Liquidity Analysis (OHLC & Wick Proxy) */}
      <article className="ma-card maq-visual-card">
        <header className="maq-visual-head">
          <h3>تحلیل نقدینگی (OHLC Proxy)</h3>
          <button type="button" onClick={() => onFocusSection("Liquidity")} aria-label="مشاهده جزئیات نقدینگی">
            سطوح
          </button>
        </header>
        <div className="maq-liq-split">
          <div className="maq-liq-bars" aria-label="پراکندگی تراکم قیمت">
            {visual.liquidityBuckets.length ? (
              [...visual.liquidityBuckets].reverse().map((b) => (
                <div key={b.index} className="maq-liq-row" title={`${formatPriceValue(b.midPrice, priceDecimals)} · ${b.intensity}%`}>
                  <i
                    className={b.side === "buy-side" ? "is-buy" : b.side === "sell-side" ? "is-sell" : "is-neutral"}
                    style={{ width: `${Math.max(10, b.intensity)}%` }}
                  />
                </div>
              ))
            ) : (
              <span className="maq-empty-note">—</span>
            )}
          </div>
          <div className="maq-liq-stats">
            <div>
              <span data-no-fa-translate>Buy-Side</span>
              <strong className="is-gold" dir="ltr">
                {formatPriceValue(ict?.buySideLiquidity, priceDecimals)}
              </strong>
            </div>
            <div>
              <span data-no-fa-translate>Sell-Side</span>
              <strong className="is-cyan" dir="ltr">
                {formatPriceValue(ict?.sellSideLiquidity, priceDecimals)}
              </strong>
            </div>
            <div>
              <span>نزدیکی به لبه نقدینگی</span>
              <div className="maq-meter-track">
                <i style={{ width: `${visual.liquidityProximityPct ?? 0}%` }} />
              </div>
              <small>
                {visual.liquidityProximityPct === null
                  ? "نامشخص"
                  : `${visual.nearestLiquiditySide === "buy-side" ? "متمایل به سقف" : visual.nearestLiquiditySide === "sell-side" ? "متمایل به کف" : "میانی"} (${visual.liquidityProximityPct}%)`}
              </small>
            </div>
          </div>
        </div>
      </article>

      {/* 3. FVG & Order Blocks */}
      <article className="ma-card maq-visual-card">
        <header className="maq-visual-head">
          <h3>نواحی FVG و Order Blocks</h3>
          <button type="button" onClick={() => onFocusSection("Key Levels")} aria-label="مشاهده نواحی">
            جدول
          </button>
        </header>
        <div className="maq-mini-chart-box is-compact">
          {previewCandles.length >= 6 ? (
            <svg viewBox="0 0 220 48" className="maq-mini-svg" aria-hidden="true">
              {visual.fvgBreakdown.bullishFvg ? (
                <rect
                  x="4"
                  y={Math.max(2, Math.min(42, (yOf(visual.fvgBreakdown.bullishFvg.upper) / 72) * 48))}
                  width="212"
                  height="8"
                  fill="rgba(42, 211, 155, 0.22)"
                  stroke="rgba(42, 211, 155, 0.6)"
                  strokeWidth="0.6"
                />
              ) : null}
              {visual.fvgBreakdown.bearishOb ? (
                <rect
                  x="4"
                  y={Math.max(2, Math.min(38, (yOf(visual.fvgBreakdown.bearishOb.upper) / 72) * 48))}
                  width="212"
                  height="8"
                  fill="rgba(168, 85, 247, 0.22)"
                  stroke="rgba(168, 85, 247, 0.6)"
                  strokeWidth="0.6"
                />
              ) : null}
              {previewCandles.map((c, idx) => {
                const x = 6 + (idx / Math.max(1, previewCandles.length - 1)) * 208;
                const y1 = (yOf(Math.max(c.open, c.close)) / 72) * 48;
                const y2 = (yOf(Math.min(c.open, c.close)) / 72) * 48;
                return (
                  <rect
                    key={idx}
                    x={x - 2}
                    y={y1}
                    width="4"
                    height={Math.max(1.5, y2 - y1)}
                    fill={c.close >= c.open ? "#2AD39B" : "#E65C6E"}
                  />
                );
              })}
            </svg>
          ) : null}
        </div>
        <div className="maq-zone-rows" data-no-fa-translate>
          <div>
            <span>
              <i className="maq-swatch is-green" /> Bullish FVG
            </span>
            <bdi dir="ltr">
              {visual.fvgBreakdown.bullishFvg
                ? `${formatPriceValue(visual.fvgBreakdown.bullishFvg.lower, priceDecimals)}–${formatPriceValue(visual.fvgBreakdown.bullishFvg.upper, priceDecimals)}`
                : "—"}
            </bdi>
          </div>
          <div>
            <span>
              <i className="maq-swatch is-red" /> Bearish FVG
            </span>
            <bdi dir="ltr">
              {visual.fvgBreakdown.bearishFvg
                ? `${formatPriceValue(visual.fvgBreakdown.bearishFvg.lower, priceDecimals)}–${formatPriceValue(visual.fvgBreakdown.bearishFvg.upper, priceDecimals)}`
                : "—"}
            </bdi>
          </div>
          <div>
            <span>
              <i className="maq-swatch is-purple" /> Bullish OB
            </span>
            <bdi dir="ltr">
              {visual.fvgBreakdown.bullishOb
                ? `${formatPriceValue(visual.fvgBreakdown.bullishOb.lower, priceDecimals)}–${formatPriceValue(visual.fvgBreakdown.bullishOb.upper, priceDecimals)}`
                : "—"}
            </bdi>
          </div>
          <div>
            <span>
              <i className="maq-swatch is-gold" /> Bearish OB
            </span>
            <bdi dir="ltr">
              {visual.fvgBreakdown.bearishOb
                ? `${formatPriceValue(visual.fvgBreakdown.bearishOb.lower, priceDecimals)}–${formatPriceValue(visual.fvgBreakdown.bearishOb.upper, priceDecimals)}`
                : "—"}
            </bdi>
          </div>
        </div>
      </article>

      {/* 4. Kill Zone Focus (Real Session ATR Range Profile) */}
      <article className="ma-card maq-visual-card">
        <header className="maq-visual-head">
          <h3>تمرکز سشن و کیل‌زون</h3>
          <span className="maq-header-note" dir="ltr" data-no-fa-translate>
            UTC Range / ATR
          </span>
        </header>
        <div className="maq-kz-bars">
          {visual.sessionBands.map((band) => {
            const pct = band.avgRangeAtrRatio !== null ? Math.min(100, Math.max(12, Math.round(band.avgRangeAtrRatio * 58))) : 14;
            return (
              <div key={band.id} className={`maq-kz-col${band.isCurrent ? " is-current" : ""}`}>
                <span className="maq-kz-ratio" dir="ltr">
                  {band.avgRangeAtrRatio !== null ? `${band.avgRangeAtrRatio.toFixed(1)}x` : "—"}
                </span>
                <div className="maq-kz-track">
                  <i className={`is-${band.tone}`} style={{ height: `${pct}%` }} />
                </div>
                <strong dir="ltr" data-no-fa-translate>{band.label}</strong>
                <small dir="ltr" data-no-fa-translate>{band.utcHours}</small>
              </div>
            );
          })}
        </div>
      </article>

      {/* 5. Deterministic Rule Alignment / Confluence Meter */}
      <article className="ma-card maq-visual-card">
        <header className="maq-visual-head">
          <h3>هم‌گرایی قواعد تحلیلی</h3>
          <span className="maq-header-note">بدون امتیاز جعلی</span>
        </header>
        <div className="maq-confluence-head">
          <div className="maq-confluence-ring" aria-label={`تطابق ${visual.confluence.passedCount} از ${visual.confluence.totalCount} معیار`}>
            <svg viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="25" className="maq-ring-bg" />
              <circle
                cx="32"
                cy="32"
                r="25"
                className="maq-ring-fg"
                strokeDasharray={`${(ratioAngle / 100) * 157} 157`}
                transform="rotate(-90 32 32)"
              />
            </svg>
            <strong dir="ltr">
              {visual.confluence.passedCount}/{visual.confluence.totalCount}
            </strong>
          </div>
          <div>
            <strong className={visual.confluence.passedCount >= 4 ? "is-green" : "is-gold"}>
              {visual.confluence.summaryLabel}
            </strong>
            <small>شمارش قواعد تاییدشده از داده بسته</small>
          </div>
        </div>
        <ul className="maq-confluence-list">
          {visual.confluence.items.map((item) => (
            <li key={item.id} className={item.passed ? "is-passed" : "is-unmet"} title={item.detail}>
              <span aria-hidden="true">{item.passed ? "✓" : "○"}</span>
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}

export function AnalysisJournalCard({
  notes,
  symbol,
  timeframe,
  currentPriceLabel,
  regimeLabel,
  biasLabel,
  pocLabel,
  onSaveNote,
  onDeleteNote,
}: {
  notes: AnalysisJournalNote[];
  symbol: string;
  timeframe: string;
  currentPriceLabel: string;
  regimeLabel: string;
  biasLabel: string;
  pocLabel: string | null;
  onSaveNote: (note: AnalysisJournalNote) => void;
  onDeleteNote: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [attachSnapshot, setAttachSnapshot] = useState(true);

  const handleSave = () => {
    const clean = draft.trim();
    if (!clean) return;
    onSaveNote({
      id: `note-${Date.now()}`,
      createdAtUtc: new Date().toISOString(),
      symbol,
      timeframe,
      text: clean,
      snapshot: attachSnapshot
        ? {
            price: currentPriceLabel,
            regime: regimeLabel,
            bias: biasLabel,
            poc: pocLabel,
          }
        : undefined,
    });
    setDraft("");
  };

  return (
    <article className="ma-card maq-journal-card" id="ma-journal" aria-labelledby="maq-journal-title">
      <div className="ma-card-header">
        <h2 id="maq-journal-title">
          <span className="ma-card-icon">
            <MaIcon name="lightbulb" size={14} />
          </span>
          یادداشت‌ها و ژورنال تحلیلی (Notes &amp; Journal)
        </h2>
        <span className="maq-header-note">ذخیره‌سازی محلی با برچسب وضعیت بازار</span>
      </div>

      <textarea
        className="maq-journal-input"
        aria-label="ثبت یادداشت تحلیلی"
        placeholder="تحلیل ساختار، سطوح واکنش، شرایط ابطال یا مشاهدات فعلی بازار را بنویسید…"
        rows={3}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />

      <div className="maq-journal-actions">
        <button
          type="button"
          className={`maq-secondary-action${attachSnapshot ? " is-active" : ""}`}
          aria-pressed={attachSnapshot}
          onClick={() => setAttachSnapshot((prev) => !prev)}
        >
          {attachSnapshot ? "پیوست وضعیت فعلی: روشن" : "پیوست وضعیت فعلی: خاموش"}
        </button>
        <button type="button" className="ma-save-button" onClick={handleSave} disabled={!draft.trim()}>
          <MaIcon name="save" size={13} />
          ذخیره یادداشت
        </button>
      </div>

      {notes.length ? (
        <ul className="maq-journal-list">
          {notes.slice(0, 6).map((note) => (
            <li key={note.id}>
              <div className="maq-journal-item-head">
                <span dir="ltr">
                  {note.symbol} · {note.timeframe} · {formatUtcDateTime(note.createdAtUtc)}
                </span>
                <button type="button" onClick={() => onDeleteNote(note.id)} aria-label="حذف یادداشت">
                  ×
                </button>
              </div>
              <p>{note.text}</p>
              {note.snapshot ? (
                <small dir="ltr" data-no-fa-translate>
                  Close {note.snapshot.price} · {note.snapshot.bias} · {note.snapshot.regime}
                  {note.snapshot.poc ? ` · POC ${note.snapshot.poc}` : ""}
                </small>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="maq-empty-note">هنوز یادداشتی برای این محیط تحلیل ثبت نشده است.</p>
      )}
    </article>
  );
}
