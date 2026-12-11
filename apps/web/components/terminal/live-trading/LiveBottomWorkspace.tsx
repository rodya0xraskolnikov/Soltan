"use client";

import type {
  JournalBias,
  JournalSetupTag,
  LocalOrderDraft,
  PositionTab,
  StructuredJournalEntry,
} from "@/lib/live-trading-logic";
import { TerminalIcon } from "../TerminalIcon";

type JournalChecklist = {
  quoteVerified: boolean;
  stopDefined: boolean;
  sessionAligned: boolean;
  spreadChecked: boolean;
};

type LiveBottomWorkspaceProps = {
  positionTab: PositionTab;
  onSelectTab: (tab: PositionTab) => void;
  positionsEmptyNotice: string;
  draftHistory: LocalOrderDraft[];
  onLoadDraft: (draft: LocalOrderDraft) => void;
  onDeleteDraft: (draftId: string) => void;
  journalNote: string;
  onJournalNoteChange: (value: string) => void;
  journalSetupTag: JournalSetupTag;
  onJournalSetupTagChange: (tag: JournalSetupTag) => void;
  journalBias: JournalBias;
  onJournalBiasChange: (bias: JournalBias) => void;
  journalChecklist: JournalChecklist;
  onJournalChecklistChange: (key: keyof JournalChecklist, checked: boolean) => void;
  journalSavedAt: string | null;
  journalEntries: StructuredJournalEntry[];
  onInsertContext: () => void;
  onSaveJournal: () => void;
  onDeleteJournalEntry: (id: string) => void;
  onOpenStatus: () => void;
};

const JOURNAL_TAGS: JournalSetupTag[] = [
  "ICT Sweep",
  "BOS Pullback",
  "VWAP Mean Rev",
  "Breakout",
  "Session Note",
];

const BIAS_OPTIONS: Array<{ id: JournalBias; label: string }> = [
  { id: "bullish", label: "صعودی · Bullish" },
  { id: "bearish", label: "نزولی · Bearish" },
  { id: "neutral", label: "خنثی · Neutral" },
];

export function LiveBottomWorkspace({
  positionTab,
  onSelectTab,
  positionsEmptyNotice,
  draftHistory,
  onLoadDraft,
  onDeleteDraft,
  journalNote,
  onJournalNoteChange,
  journalSetupTag,
  onJournalSetupTagChange,
  journalBias,
  onJournalBiasChange,
  journalChecklist,
  onJournalChecklistChange,
  journalSavedAt,
  journalEntries,
  onInsertContext,
  onSaveJournal,
  onDeleteJournalEntry,
  onOpenStatus,
}: LiveBottomWorkspaceProps) {
  const formatSavedTime = (iso: string) => {
    if (!iso) return "—";
    try {
      return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <div className="live-positions-card">
      <div className="live-position-tabs" role="tablist" aria-label="زبانه‌های مدیریت معاملات">
        {(["Positions", "Orders", "History", "Journal"] as PositionTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={positionTab === tab}
            className={positionTab === tab ? "is-active" : ""}
            onClick={() => onSelectTab(tab)}
          >
            {tab}
            {tab === "Positions" ? <span> (—)</span> : null}
            {tab === "Orders" ? (
              <span> ({draftHistory.length ? `${draftHistory.length} محلی` : "—"})</span>
            ) : null}
            {tab === "Journal" && journalEntries.length ? (
              <span> ({journalEntries.length})</span>
            ) : null}
          </button>
        ))}
        <span className="live-tabs-spacer" />
        <button
          type="button"
          className="live-refresh-button"
          onClick={onOpenStatus}
          aria-label="جزئیات اتصال حساب"
          title="جزئیات اتصال حساب"
        >
          <TerminalIcon name="refresh" size={14} />
        </button>
      </div>

      <div className="live-position-table-scroll">
        {positionTab === "Positions" ? (
          <table className="live-position-table">
            <thead>
              <tr>
                <th>نماد</th>
                <th>نوع</th>
                <th>حجم</th>
                <th>قیمت ورود</th>
                <th>قیمت فعلی</th>
                <th>P/L</th>
                <th>SL</th>
                <th>TP</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={10}>
                  <div className="live-table-empty">
                    <TerminalIcon name="database" size={16} />
                    <span>{positionsEmptyNotice}</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        ) : positionTab === "Orders" ? (
          <div className="live-orders-panel">
            <div className="live-orders-broker-notice">
              <TerminalIcon name="database" size={15} />
              <span>هیچ سفارش در انتظار کارگزاری همگام‌سازی نشده است.</span>
            </div>

            {draftHistory.length ? (
              <table className="live-position-table">
                <thead>
                  <tr>
                    <th>نماد</th>
                    <th>نوع سفارش</th>
                    <th>جهت</th>
                    <th>قیمت / تریگر</th>
                    <th>حجم</th>
                    <th>SL</th>
                    <th>TP</th>
                    <th>وضعیت محلی</th>
                    <th>عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {draftHistory.map((draft) => {
                    const entryLabel =
                      draft.orderType === "limit"
                        ? draft.limitPrice || "—"
                        : draft.orderType === "stop"
                          ? draft.stopPrice || "—"
                          : draft.orderType === "stop_limit"
                            ? `${draft.stopPrice || "—"} → ${draft.stopLimitPrice || "—"}`
                            : draft.orderType === "oco"
                              ? `${draft.ocoBuyPrice || "—"} / ${draft.ocoSellPrice || "—"}`
                              : "Market";
                    return (
                      <tr key={draft.id ?? draft.savedAt}>
                        <td><strong>{draft.symbol}</strong></td>
                        <td>{draft.orderType.toUpperCase()}</td>
                        <td className={draft.side === "buy" ? "live-cell-buy" : "live-cell-sell"}>
                          {draft.orderType === "oco" ? "OCO" : draft.side.toUpperCase()}
                        </td>
                        <td className="live-cell-mono">{entryLabel}</td>
                        <td className="live-cell-mono">{draft.volume}</td>
                        <td className="live-cell-mono">{draft.stopEnabled && draft.stopLoss ? draft.stopLoss : "—"}</td>
                        <td className="live-cell-mono">{draft.targetEnabled && draft.takeProfit ? draft.takeProfit : "—"}</td>
                        <td>
                          <span className="live-local-draft-badge">محلی · ارسال نشده</span>
                        </td>
                        <td>
                          <div className="live-table-row-actions">
                            <button type="button" onClick={() => onLoadDraft(draft)}>
                              بارگذاری
                            </button>
                            <button
                              type="button"
                              className="is-danger"
                              onClick={() => draft.id && onDeleteDraft(draft.id)}
                              aria-label="حذف پیش‌نویس"
                            >
                              حذف
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="live-orders-local-hint">
                با کلیک روی دکمه Save Order Draft در پنل سفارش، پیش‌نویس‌های محلی شما برای مقایسه و بارگذاری سریع در اینجا فهرست می‌شوند.
              </div>
            )}
          </div>
        ) : positionTab === "History" ? (
          <div className="live-table-empty live-tab-empty">
            <TerminalIcon name="clock" size={17} />
            <span>تاریخچه اجرای کارگزار تا پیش از پیاده‌سازی یکپارچگی خواندن حساب در دسترس نیست.</span>
          </div>
        ) : (
          <div className="live-journal-workspace">
            <div className="live-journal-topbar">
              <label htmlFor="live-trading-journal-note">
                یادداشت معامله
                <span>به‌صورت محلی در این مرورگر ذخیره شده · همگام‌سازی نشده است</span>
              </label>
              <button
                type="button"
                className="live-journal-context-btn"
                onClick={onInsertContext}
              >
                <TerminalIcon name="activity" size={13} />
                درج بافتار لحظه‌ای بازار
              </button>
            </div>

            <div className="live-journal-controls-row">
              <div className="live-journal-tags" role="group" aria-label="برچسب ستاپ معاملاتی">
                {JOURNAL_TAGS.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={journalSetupTag === tag ? "is-active" : ""}
                    onClick={() => onJournalSetupTagChange(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
              <div className="live-journal-bias" role="group" aria-label="جهت‌گیری تحلیل">
                {BIAS_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`is-${option.id}${journalBias === option.id ? " is-active" : ""}`}
                    onClick={() => onJournalBiasChange(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="live-journal-checklist" role="group" aria-label="چک‌لیست پیش از ثبت معامله">
              <label>
                <input
                  type="checkbox"
                  checked={journalChecklist.quoteVerified}
                  onChange={(event) => onJournalChecklistChange("quoteVerified", event.target.checked)}
                />
                <span>نرخ لحظه‌ای بررسی شد</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={journalChecklist.stopDefined}
                  onChange={(event) => onJournalChecklistChange("stopDefined", event.target.checked)}
                />
                <span>حد ضرر ساختارمند مشخص است</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={journalChecklist.sessionAligned}
                  onChange={(event) => onJournalChecklistChange("sessionAligned", event.target.checked)}
                />
                <span>هم‌جهت با نشست معاملاتی</span>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={journalChecklist.spreadChecked}
                  onChange={(event) => onJournalChecklistChange("spreadChecked", event.target.checked)}
                />
                <span>اسپرد در محدوده مجاز</span>
              </label>
            </div>

            <textarea
              id="live-trading-journal-note"
              value={journalNote}
              onChange={(event) => onJournalNoteChange(event.target.value)}
              placeholder="دلایل ورود، بافتار بازار، مشاهدات اجرا و نکات مرور خود را ثبت کنید…"
              rows={3}
            />

            <div className="live-journal-footer">
              <small>
                {journalSavedAt ? `آخرین ذخیره محلی: ${new Date(journalSavedAt).toLocaleString()}` : "هنوز یادداشتی ذخیره نشده است"}
              </small>
              <button type="button" className="live-journal-save-btn" onClick={onSaveJournal}>
                ذخیره یادداشت
              </button>
            </div>

            {journalEntries.length ? (
              <div className="live-journal-log" aria-label="سوابق یادداشت‌های محلی">
                {journalEntries.slice(0, 5).map((entry) => (
                  <article key={entry.id} className="live-journal-log-item">
                    <header>
                      <span className="live-journal-log-tag">{entry.setupTag}</span>
                      <span className={`live-journal-log-bias is-${entry.bias}`}>{entry.bias.toUpperCase()}</span>
                      <small>{entry.symbol} · {entry.timeframe}</small>
                      <time>{formatSavedTime(entry.savedAt)}</time>
                      <button
                        type="button"
                        onClick={() => onDeleteJournalEntry(entry.id)}
                        aria-label="حذف یادداشت"
                        title="حذف از تاریخچه محلی"
                      >
                        ×
                      </button>
                    </header>
                    <p>{entry.text}</p>
                  </article>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
