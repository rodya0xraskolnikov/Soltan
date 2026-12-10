"use client";

import { useState, type ReactNode } from "react";
import { TerminalIcon } from "./TerminalIcon";

type Props = { accountConnected: boolean; onOpenTradingStatus: () => void; footer?: ReactNode; equityHistory?: number[]; previewMode?: boolean };
type PositionTab = "Positions" | "Orders" | "Trade History" | "Journal";

export function TerminalPositionsPanel({ accountConnected, onOpenTradingStatus, footer, equityHistory = [], previewMode = false }: Props) {
  const [activeTab, setActiveTab] = useState<PositionTab>("Positions");
  const validEquityHistory = equityHistory.filter((value) => Number.isFinite(value));
  const equityPath = validEquityHistory.length > 1 ? (() => {
    const min = Math.min(...validEquityHistory);
    const max = Math.max(...validEquityHistory);
    const span = max - min || 1;
    return validEquityHistory.map((value, index) => `${(index / (validEquityHistory.length - 1)) * 216 + 2},${38 - ((value - min) / span) * 30}`).join(" ");
  })() : "";
  const useIllustrativeValues = previewMode && !accountConnected && validEquityHistory.length < 2;
  const displayEquityPath = equityPath || (useIllustrativeValues ? "2,38 18,37 34,36 50,34 66,30 82,31 98,24 114,26 130,16 146,18 162,15 178,21 194,17 210,8 218,3" : "");
  const tabs: PositionTab[] = ["Positions", "Orders", "Trade History", "Journal"];

  return (
    <section className="reference-bottom-workspace" dir="ltr" aria-label="Trading positions and account workspace">
      <div className="reference-positions-panel" dir="rtl">
        <div className="reference-bottom-tabs">
          {tabs.map((tab) => <button type="button" key={tab} onClick={() => setActiveTab(tab)} className={activeTab === tab ? "is-active" : ""}>
            {tab}{tab === "Positions" || tab === "Orders" ? <span>({tab === "Positions" ? "0" : "0"})</span> : null}
          </button>)}
          <span className="reference-tabs-spacer" />
          <button type="button" className="reference-subtle-icon" title="Refresh positions" onClick={onOpenTradingStatus}><TerminalIcon name="chevron-down" size={14} /></button>
        </div>
        <div className="reference-position-table-wrap">
          {activeTab === "Positions" || activeTab === "Orders" ? (
            <table className="reference-position-table">
              <thead><tr><th>نماد</th><th>نوع</th><th>حجم</th><th>ورود</th><th>فعلی</th><th>SL</th><th>TP</th><th>P/L</th><th>وضعیت</th></tr></thead>
              <tbody><tr className="reference-position-empty-row"><td colSpan={9}><span className="sr-only">{accountConnected ? `No synchronized ${activeTab.toLowerCase()} are available from the connected account.` : "MT5 account not connected · live positions unavailable"}</span></td></tr></tbody>
            </table>
          ) : (
            <div className="reference-position-empty reference-tab-empty"><TerminalIcon name={activeTab === "Trade History" ? "clock" : "journal"} size={16}/><span>{activeTab === "Trade History" ? "No broker trade history synchronized." : "Trade journal is staged for a later phase."}</span></div>
          )}
        </div>
        {footer}
      </div>

      <div className="reference-account-panel" dir="rtl" aria-label="خلاصه حساب">
        <div className="reference-account-topline"><strong>Account Summary</strong><span className={accountConnected ? "is-connected" : "is-disconnected"}>{accountConnected ? "Connected" : "Not connected"}</span></div>
        <div className="reference-account-metrics">
          <div className="reference-account-metric-grid" dir="ltr" aria-label="Broker account metrics">
            {(["Equity", "Balance", "Margin", "Free Margin"] as const).map((label, index) => <div key={label}><span>{label}</span><strong>{useIllustrativeValues && index === 0 ? "4,012.29" : "—"}</strong></div>)}
          </div>
          {displayEquityPath ? (
            <svg className="reference-account-sparkline" viewBox="0 0 220 44" preserveAspectRatio="none" role="img" aria-label={useIllustrativeValues ? "Illustrative account curve; not real account performance" : "Account equity history from synchronized account data"}>
              <defs>
                <linearGradient id="qt-account-spark-grad" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#36D49B" stopOpacity=".30" />
                  <stop offset="1" stopColor="#36D49B" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <polygon points={`2,43 ${displayEquityPath} 218,43`} fill="url(#qt-account-spark-grad)" />
              <polyline points={displayEquityPath} fill="none" stroke="#36D49B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <div className="reference-account-sparkline-empty" role="note">{accountConnected ? "Equity history unavailable" : "Account equity history unavailable"}</div>
          )}
        </div>
      </div>
    </section>
  );
}
