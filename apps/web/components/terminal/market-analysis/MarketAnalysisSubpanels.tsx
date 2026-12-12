"use client";

import { useState } from "react";
import type { ChartLayerFlags } from "@/components/MarketChart";
import {
  formatPriceValue,
  formatUtcDateTime,
  type CapabilityMatrixRow,
  type DataQualityReport,
  type KeyLevelCategory,
  type KeyLevelEntry,
  type MarketIntelligenceBrief,
  type MarketRegimeAssessment,
  type StructureIctSynthesis,
} from "@/lib/market-analysis-workstation";
import { MaIcon } from "@/components/terminal/market-analysis/MarketAnalysisPrimitives";

export const AVAILABLE_OVERLAY_INDICATORS = [
  { id: "EMA_9", label: "EMA 9" },
  { id: "EMA_21", label: "EMA 21" },
  { id: "EMA_50", label: "EMA 50" },
  { id: "VWAP", label: "VWAP" },
  { id: "BBANDS_20_2", label: "BB (20,2)" },
  { id: "RSI_14", label: "RSI 14" },
  { id: "ATR_14", label: "ATR 14" },
] as const;

export function ChartOverlayBar({
  selectedOverlayKeys,
  onToggleIndicator,
  layerFlags,
  onToggleLayer,
  showSessionsOverlay,
  onToggleSessionsOverlay,
  showTradingMarkers,
  onToggleTradingMarkers,
  volumeAvailable,
  selectedLevel,
  onClearSelectedLevel,
  priceDecimals,
}: {
  selectedOverlayKeys: string[];
  onToggleIndicator: (id: string) => void;
  layerFlags: ChartLayerFlags;
  onToggleLayer: (key: keyof ChartLayerFlags) => void;
  showSessionsOverlay: boolean;
  onToggleSessionsOverlay: () => void;
  showTradingMarkers: boolean;
  onToggleTradingMarkers: () => void;
  volumeAvailable: boolean;
  selectedLevel: KeyLevelEntry | null;
  onClearSelectedLevel: () => void;
  priceDecimals: number;
}) {
  return (
    <div className="maq-overlay-bar" role="toolbar" aria-label="کنترل لایه‌های نمودار و اندیکاتورها">
      <div className="maq-overlay-group" role="group" aria-label="اندیکاتورهای تکنیکال">
        <span className="maq-overlay-label">اندیکاتورها</span>
        {AVAILABLE_OVERLAY_INDICATORS.map((item) => {
          const active = selectedOverlayKeys.includes(item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={`maq-overlay-btn${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() => onToggleIndicator(item.id)}
            >
              <bdi dir="ltr">{item.label}</bdi>
            </button>
          );
        })}
      </div>

      <div className="maq-overlay-group" role="group" aria-label="لایه‌های ساختاری و پروفایل">
        <span className="maq-overlay-label">لایه‌های تحلیلی</span>
        <button
          type="button"
          className={`maq-overlay-btn${layerFlags.marketStructure ? " is-active" : ""}`}
          aria-pressed={layerFlags.marketStructure}
          onClick={() => onToggleLayer("marketStructure")}
        >
          ساختار بازار
        </button>
        <button
          type="button"
          className={`maq-overlay-btn${layerFlags.ictZones ? " is-active" : ""}`}
          aria-pressed={layerFlags.ictZones}
          onClick={() => onToggleLayer("ictZones")}
        >
          نواحی ICT
        </button>
        <button
          type="button"
          className={`maq-overlay-btn${layerFlags.volumeProfile ? " is-active" : ""}`}
          aria-pressed={layerFlags.volumeProfile}
          disabled={!volumeAvailable}
          title={volumeAvailable ? "نمایش یا پنهان‌سازی پروفایل حجم روی نمودار" : "حجم معتبری در دیتاست موجود نیست"}
          onClick={() => onToggleLayer("volumeProfile")}
        >
          پروفایل حجم
        </button>
        <button
          type="button"
          className={`maq-overlay-btn${showSessionsOverlay ? " is-active" : ""}`}
          aria-pressed={showSessionsOverlay}
          onClick={onToggleSessionsOverlay}
        >
          سشن‌ها
        </button>
        <button
          type="button"
          className={`maq-overlay-btn${showTradingMarkers ? " is-active" : ""}`}
          aria-pressed={showTradingMarkers}
          onClick={onToggleTradingMarkers}
        >
          نشانگر سیگنال
        </button>
      </div>

      {selectedLevel ? (
        <div className="maq-selected-level-bar">
          <span>
            سطح فعال روی نمودار: <strong>{selectedLevel.label}</strong>{" "}
            <bdi dir="ltr">({formatPriceValue(selectedLevel.price, priceDecimals)})</bdi>
          </span>
          <button type="button" onClick={onClearSelectedLevel} aria-label="حذف برجسته‌سازی سطح از نمودار">
            پاک‌کردن خط سطح ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function MarketRegimeCard({
  regime,
  priceDecimals,
}: {
  regime: MarketRegimeAssessment;
  priceDecimals: number;
}) {
  const toneClass =
    regime.tone === "green"
      ? "is-green"
      : regime.tone === "red"
        ? "is-red"
        : regime.tone === "gold"
          ? "is-gold"
          : regime.tone === "cyan"
            ? "is-cyan"
            : "is-muted";

  return (
    <article className="ma-card maq-regime-card" id="ma-volatility-regime" aria-labelledby="maq-regime-heading">
      <div className="ma-card-header">
        <h2 id="maq-regime-heading">
          <span className="ma-card-icon">
            <MaIcon name="shield" size={14} />
          </span>
          رژیم قاعده‌مند بازار (Market Regime)
        </h2>
        <bdi className="maq-tag" dir="ltr" data-no-fa-translate>
          {regime.sourceClass} · {regime.code}
        </bdi>
      </div>

      <div className="maq-regime-summary">
        <strong className={toneClass}>{regime.titleFa}</strong>
        <small>
          مبتنی بر کندل بسته: <bdi dir="ltr">{formatUtcDateTime(regime.closedBarTimeUtc)}</bdi>
        </small>
      </div>

      <div className="maq-regime-columns">
        <div>
          <h3>معیارهای پشتیبان</h3>
          {regime.supportingRules.length ? (
            <ul>
              {regime.supportingRules.map((rule, index) => (
                <li key={index}>{rule}</li>
              ))}
            </ul>
          ) : (
            <p className="maq-empty-note">معیار تاییدکننده کافی ثبت نشده است.</p>
          )}
        </div>

        <div>
          <h3>شواهد متناقض و محدودیت</h3>
          {regime.contradictions.length ? (
            <ul>
              {regime.contradictions.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="maq-empty-note">تناقض ساختاری فعالی در پنجره جاری ثبت نشده است.</p>
          )}
        </div>
      </div>

      <div className="maq-invalidation-box">
        <span>شرط ابطال (Invalidation)</span>
        <p>
          {regime.invalidationText}
          {regime.invalidationPrice !== null ? (
            <>
              {" "}
              (<bdi dir="ltr">{formatPriceValue(regime.invalidationPrice, priceDecimals)}</bdi>)
            </>
          ) : null}
        </p>
      </div>
    </article>
  );
}

export function KeyLevelsPanel({
  levels,
  selectedLevelId,
  onSelectLevel,
  priceDecimals,
  focusHighlight,
}: {
  levels: KeyLevelEntry[];
  selectedLevelId: string | null;
  onSelectLevel: (level: KeyLevelEntry | null) => void;
  priceDecimals: number;
  focusHighlight?: boolean;
}) {
  const [filter, setFilter] = useState<"all" | KeyLevelCategory>("all");
  const filtered = filter === "all" ? levels : levels.filter((item) => item.category === filter);

  return (
    <article
      className={`ma-card maq-key-levels-card${focusHighlight ? " is-focused" : ""}`}
      id="ma-key-levels"
      aria-labelledby="maq-key-levels-title"
    >
      <div className="ma-card-header">
        <h2 id="maq-key-levels-title">
          <span className="ma-card-icon">
            <MaIcon name="target" size={14} />
          </span>
          نقشه سطوح کلیدی و نقدینگی (Key Levels & Liquidity Map)
        </h2>
        <span className="maq-header-note">کلیک برای نمایش خط سطح روی نمودار</span>
      </div>

      <div className="maq-filter-strip" role="group" aria-label="فیلتر سطوح کلیدی">
        {[
          { id: "all", label: "همه سطوح" },
          { id: "period", label: "سشن و دوره" },
          { id: "profile", label: "پروفایل حجم/TPO" },
          { id: "structure", label: "ساختار و ICT" },
          { id: "round", label: "اعداد رند" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={filter === tab.id ? "is-active" : ""}
            aria-pressed={filter === tab.id}
            onClick={() => setFilter(tab.id as typeof filter)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length ? (
        <div className="maq-table-scroll">
          <table className="maq-levels-table">
            <thead>
              <tr>
                <th>سطح</th>
                <th>بازه</th>
                <th>قیمت</th>
                <th>فاصله تا قیمت</th>
                <th>فاصله ATR</th>
                <th>وضعیت</th>
                <th>منبع</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 18).map((level) => {
                const isSelected = selectedLevelId === level.id;
                const distClass =
                  level.distanceAbs == null ? "is-muted" : level.distanceAbs >= 0 ? "is-green" : "is-red";
                return (
                  <tr
                    key={level.id}
                    className={isSelected ? "is-selected" : ""}
                    onClick={() => onSelectLevel(isSelected ? null : level)}
                    title={`${level.methodNote}${level.formedAtUtc ? ` · ${formatUtcDateTime(level.formedAtUtc)}` : ""}`}
                  >
                    <td>
                      <button
                        type="button"
                        className="maq-level-select-btn"
                        aria-pressed={isSelected}
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectLevel(isSelected ? null : level);
                        }}
                      >
                        <strong>{level.label}</strong>
                        <small>{level.methodNote}</small>
                      </button>
                    </td>
                    <td>
                      <bdi dir="ltr">{level.timeframe}</bdi>
                    </td>
                    <td className="is-num">
                      <bdi dir="ltr">{formatPriceValue(level.price, priceDecimals)}</bdi>
                    </td>
                    <td className={`is-num ${distClass}`}>
                      <bdi dir="ltr">
                        {level.distanceAbs == null
                          ? "—"
                          : `${level.distanceAbs >= 0 ? "+" : ""}${formatPriceValue(level.distanceAbs, priceDecimals)} (${level.distancePct != null ? `${level.distancePct >= 0 ? "+" : ""}${level.distancePct.toFixed(2)}%` : "—"})`}
                      </bdi>
                    </td>
                    <td className="is-num">
                      <bdi dir="ltr">
                        {level.distanceAtr == null ? "—" : `${level.distanceAtr >= 0 ? "+" : ""}${level.distanceAtr.toFixed(2)}x`}
                      </bdi>
                    </td>
                    <td>{level.status}</td>
                    <td>
                      <bdi dir="ltr" className="maq-tag" data-no-fa-translate>
                        {level.sourceKind}
                      </bdi>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="maq-empty-block">در این دسته سطح تاییدشده‌ای برای دیتاست فعال وجود ندارد.</div>
      )}
    </article>
  );
}

export function MarketStructureIctPanel({
  structureIct,
  priceDecimals,
  focusHighlight,
}: {
  structureIct: StructureIctSynthesis;
  priceDecimals: number;
  focusHighlight?: boolean;
}) {
  const { ict, swings, latestSwingHigh, latestSwingLow, patterns, oteZone, equilibriumPrice, priceInDiscount, sessionClock } = structureIct;
  const recentSwings = swings.slice(-6).reverse();
  const recentEvents = ict?.structureEvents.slice(-5).reverse() ?? [];
  const recentSweeps = ict?.liquiditySweeps.slice(-4).reverse() ?? [];

  return (
    <article
      className={`ma-card maq-structure-card${focusHighlight ? " is-focused" : ""}`}
      id="ma-market-structure"
      aria-labelledby="maq-structure-title"
    >
      <div className="ma-card-header">
        <h2 id="maq-structure-title">
          <span className="ma-card-icon">
            <MaIcon name="layers" size={14} />
          </span>
          ساختار قیمت، پرایس‌اکشن و ماژول‌های ICT
        </h2>
        <span className="maq-tag" dir="ltr">
          Confirmed 3-Bar Pivots · No Look-Ahead
        </span>
      </div>

      <div className="maq-structure-grid">
        <section className="maq-subbox">
          <h3>ساختار سوئینگ تاییدشده (HH / HL / LH / LL)</h3>
          <div className="maq-kv-list">
            <div>
              <span>روند ساختاری</span>
              <strong className={ict?.trend === "Uptrend" ? "is-green" : ict?.trend === "Downtrend" ? "is-red" : "is-cyan"}>
                {ict?.trend ?? "Unavailable"}
              </strong>
            </div>
            <div>
              <span>آخرین سقف تاییدشده</span>
              <strong>
                <bdi dir="ltr">
                  {latestSwingHigh ? `${latestSwingHigh.label} · ${formatPriceValue(latestSwingHigh.price, priceDecimals)}` : "—"}
                </bdi>
              </strong>
            </div>
            <div>
              <span>آخرین کف تاییدشده</span>
              <strong>
                <bdi dir="ltr">
                  {latestSwingLow ? `${latestSwingLow.label} · ${formatPriceValue(latestSwingLow.price, priceDecimals)}` : "—"}
                </bdi>
              </strong>
            </div>
            <div>
              <span>تعادل و Premium / Discount</span>
              <strong>
                {equilibriumPrice !== null ? (
                  <>
                    <bdi dir="ltr">{formatPriceValue(equilibriumPrice, priceDecimals)}</bdi>{" "}
                    ({priceInDiscount === null ? "—" : priceInDiscount ? "ناحیه Discount" : "ناحیه Premium"})
                  </>
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <div>
              <span>محدوده OTE (0.618–0.786)</span>
              <strong>
                <bdi dir="ltr">
                  {oteZone ? `${formatPriceValue(oteZone.lower, priceDecimals)} – ${formatPriceValue(oteZone.upper, priceDecimals)}` : "—"}
                </bdi>
              </strong>
            </div>
          </div>
          {recentSwings.length ? (
            <div className="maq-chip-strip">
              {recentSwings.map((sw) => (
                <span key={`${sw.index}-${sw.type}`} className={`maq-mini-chip ${sw.type === "high" ? "is-red" : "is-green"}`}>
                  <bdi dir="ltr">
                    {sw.label} {formatPriceValue(sw.price, priceDecimals)}
                  </bdi>
                </span>
              ))}
            </div>
          ) : null}
        </section>

        <section className="maq-subbox">
          <h3>شکست ساختار (BOS / CHoCH)، جاروی نقدینگی و الگوهای کندلی</h3>
          {recentEvents.length ? (
            <ul className="maq-event-list">
              {recentEvents.map((ev, index) => (
                <li key={`${ev.index}-${ev.label}-${index}`}>
                  <span className={ev.direction === "bullish" ? "is-green" : "is-red"}>
                    <bdi dir="ltr">
                      {ev.label} ({ev.direction === "bullish" ? "Bull" : "Bear"})
                    </bdi>
                  </span>
                  <bdi dir="ltr">{formatPriceValue(ev.price, priceDecimals)}</bdi>
                  <small dir="ltr">{formatUtcDateTime(ev.time)}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="maq-empty-note">رویداد BOS یا CHoCH جدیدی در پنجره فعال ثبت نشده است.</p>
          )}

          <div className="maq-divider-line" />
          <div className="maq-kv-list">
            <div>
              <span>جاروهای نقدینگی اخیر (Sweeps)</span>
              <strong>
                {recentSweeps.length
                  ? recentSweeps.slice(0, 2).map((s) => `${s.side === "buy-side" ? "BSL" : "SSL"} @ ${formatPriceValue(s.price, priceDecimals)}`).join(" · ")
                  : "جاروی تاییدشده‌ای ثبت نشده"}
              </strong>
            </div>
            <div>
              <span>بافت کندلی بسته اخیر</span>
              <strong>
                {patterns.length ? patterns.map((p) => p.name).join(" · ") : "الگوی کندلی شاخصی مشاهده نشد"}
              </strong>
            </div>
          </div>
        </section>

        <section className="maq-subbox">
          <h3>سشن‌ها و کیل‌زون‌های ICT (منطبق با DST)</h3>
          {sessionClock ? (
            <>
              <div className="maq-clock-row">
                <span>
                  NY: <bdi dir="ltr">{sessionClock.nyTimeLabel}</bdi>
                </span>
                <span>
                  London: <bdi dir="ltr">{sessionClock.londonTimeLabel}</bdi>
                </span>
                <span>
                  UTC: <bdi dir="ltr">{sessionClock.utcTimeLabel}</bdi>
                </span>
              </div>
              <ul className="maq-killzone-list">
                {sessionClock.windows.map((win) => (
                  <li key={win.id} className={win.isActive ? "is-active" : ""}>
                    <span>{win.label}</span>
                    <small dir="ltr">
                      {win.nyWindow} · {win.utcWindow}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="maq-empty-note">زمان مرجع برای محاسبه سشن‌ها موجود نیست.</p>
          )}
        </section>
      </div>
    </article>
  );
}

export function MarketIntelligencePanel({
  brief,
}: {
  brief: MarketIntelligenceBrief;
}) {
  const verdictTone =
    brief.verdictCode === "BULLISH_CONTEXT_ALIGNED"
      ? "is-green"
      : brief.verdictCode === "BEARISH_CONTEXT_ALIGNED"
        ? "is-red"
        : brief.verdictCode === "DATA_INSUFFICIENT"
          ? "is-muted"
          : "is-gold";

  return (
    <article className="ma-card maq-intelligence-card" id="ma-intelligence" aria-labelledby="maq-intel-title">
      <div className="ma-card-header">
        <h2 id="maq-intel-title">
          <span className="ma-card-icon">
            <MaIcon name="lightbulb" size={14} />
          </span>
          هوشمندی تحلیلی و جمع‌بندی شواهد (Intelligence & Signal Verdict)
        </h2>
        <span className="maq-tag">بدون پیش‌بینی قیمتی یا احتمال ساختگی</span>
      </div>

      <div className={`maq-verdict-banner ${verdictTone}`} role="status">
        <div>
          <span className="maq-verdict-kicker">جمع‌بندی وضعیت فعلی</span>
          <strong>
            <bdi dir="ltr" data-no-fa-translate>{brief.verdictLabel}</bdi>
          </strong>
          <p>{brief.verdictSubtitle}</p>
        </div>
        <div className="maq-verdict-invalidation">
          <span>ابطال تفسیر:</span>
          <small>{brief.invalidationSummary}</small>
        </div>
      </div>

      <div className="maq-intel-grid">
        <section className="maq-intel-box">
          <h3>۱. حقایق اندازه‌گیری‌شده (Measured Facts)</h3>
          <ul>
            {brief.measuredFacts.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="maq-intel-box">
          <h3>۲. بافت محاسبه‌شده (Calculated Context)</h3>
          {brief.calculatedContext.length ? (
            <ul>
              {brief.calculatedContext.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="maq-empty-note">داده کافی برای محاسبه بافت تحلیلی وجود ندارد.</p>
          )}
        </section>

        <section className="maq-intel-box">
          <h3>۳. فرضیه‌های پژوهشی (Research Hypotheses)</h3>
          {brief.researchHypotheses.length ? (
            <ul>
              {brief.researchHypotheses.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="maq-empty-note">در شرایط فعلی سناریوی متمایزی استخراج نشده است.</p>
          )}
        </section>

        <section className="maq-intel-box">
          <h3>۴. اطلاعات ناموجود و محدودیت‌ها</h3>
          <ul>
            {brief.unavailableInfo.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      <div className="maq-rules-audit">
        <div>
          <strong>شواهد تاییدشده ({brief.rulesMet.length})</strong>
          <p>{brief.rulesMet.length ? brief.rulesMet.join(" · ") : "موردی ثبت نشده"}</p>
        </div>
        <div>
          <strong>موارد عدم تایید / احتیاط ({brief.rulesNotMet.length})</strong>
          <p>{brief.rulesNotMet.length ? brief.rulesNotMet.join(" · ") : "موردی ثبت نشده"}</p>
        </div>
      </div>
    </article>
  );
}

export function DataProvenancePanel({
  quality,
  capabilities,
}: {
  quality: DataQualityReport;
  capabilities: CapabilityMatrixRow[];
}) {
  const [showCapabilities, setShowCapabilities] = useState(false);

  return (
    <article className="ma-card maq-provenance-card" id="ma-data-provenance" aria-labelledby="maq-prov-title">
      <div className="ma-card-header">
        <h2 id="maq-prov-title">
          <span className="ma-card-icon">
            <MaIcon name="database" size={14} />
          </span>
          کیفیت داده، قابلیت‌های Provider و ماتریس وضعیت
        </h2>
        <button type="button" onClick={() => setShowCapabilities((prev) => !prev)}>
          {showCapabilities ? "بستن ماتریس قابلیت‌ها" : "نمایش ماتریس ۱۵ قابلیت"}
        </button>
      </div>

      <div className="maq-quality-strip">
        <div>
          <span>طبقه‌بندی داده</span>
          <strong className={quality.classification === "SYNTHETIC" ? "is-gold" : "is-green"}>
            <bdi dir="ltr" data-no-fa-translate>{quality.classification}</bdi>
          </strong>
        </div>
        <div>
          <span>کندل بسته / کل</span>
          <strong>
            <bdi dir="ltr">
              {quality.closedBars.toLocaleString("en-US")} / {quality.totalBars.toLocaleString("en-US")}
            </bdi>
          </strong>
        </div>
        <div>
          <span>باز / نامشخص / نامعتبر</span>
          <strong>
            <bdi dir="ltr">
              {quality.unclosedBars} / {quality.unknownCloseBars} / {quality.invalidOhlcBars}
            </bdi>
          </strong>
        </div>
        <div>
          <span>گپ زمانی / تکراری</span>
          <strong className={quality.gapCount > 0 ? "is-gold" : ""}>
            <bdi dir="ltr">
              {quality.gapCount} (تعطیلات {quality.weekendGapCount}) / {quality.duplicateBars}
            </bdi>
          </strong>
        </div>
        <div>
          <span>تازگی (Stale Status)</span>
          <strong className={quality.isStale ? "is-gold" : "is-green"}>
            {quality.latestClosedUtc ? (quality.isStale ? "تاریخی / غیرزنده" : "تازه") : "نامشخص"}
          </strong>
        </div>
        <div>
          <span>مبنای حجم</span>
          <strong>
            <bdi dir="ltr" data-no-fa-translate>
              {quality.volumeBasis} ({quality.volumeCoveragePct.toFixed(0)}%)
            </bdi>
          </strong>
        </div>
      </div>

      <div className="maq-provider-grid">
        {quality.providerCapabilities.map((item) => (
          <div key={item.endpoint} className="maq-provider-item">
            <div className="maq-provider-head">
              <code dir="ltr" data-no-fa-translate>{item.endpoint}</code>
              <span className={`maq-cap-status is-${item.status.toLowerCase()}`}>
                <bdi dir="ltr" data-no-fa-translate>{item.status}</bdi>
              </span>
            </div>
            <strong>{item.label}</strong>
            <small data-no-fa-translate={/^[A-Z0-9_]+$/.test(item.detail) ? true : undefined}>{item.detail}</small>
          </div>
        ))}
      </div>

      {showCapabilities ? (
        <div className="maq-table-scroll maq-cap-table-wrap">
          <table className="maq-levels-table">
            <thead>
              <tr>
                <th>قابلیت</th>
                <th>وضعیت واقعی</th>
                <th>منبع / روش</th>
                <th>توضیح مهندسی</th>
              </tr>
            </thead>
            <tbody>
              {capabilities.map((row) => (
                <tr key={row.capability}>
                  <td>
                    <bdi dir="ltr" data-no-fa-translate>{row.capability}</bdi>
                  </td>
                  <td>
                    <bdi dir="ltr" data-no-fa-translate className={`maq-cap-status is-${row.status.toLowerCase()}`}>
                      {row.status}
                    </bdi>
                  </td>
                  <td>
                    <bdi dir="ltr" data-no-fa-translate>{row.basis}</bdi>
                  </td>
                  <td>{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </article>
  );
}
