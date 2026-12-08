"use client";

import { useState, type ReactNode } from "react";
import { TerminalIcon } from "./TerminalIcon";

type Props = { accountConnected: boolean; onOpenTradingStatus: () => void; footer?: ReactNode };
type PositionTab = "Positions" | "Orders" | "Trade History" | "Journal";

export function TerminalPositionsPanel({ accountConnected, onOpenTradingStatus, footer }: Props) {
  const [activeTab, setActiveTab] = useState<PositionTab>("Positions");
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
              <thead><tr><th>نماد</th><th>نوع</th><th>حجم</th><th>قیمت ورود</th><th>قیمت فعلی</th><th>SL</th><th>TP</th><th>P/L</th><th>وضعیت</th></tr></thead>
              <tbody><tr><td colSpan={9}><div className="reference-position-empty"><span className="reference-position-status-dot"/><span>{accountConnected ? `No synchronized ${activeTab.toLowerCase()} are available from the connected account.` : "MT5 account not connected · live positions unavailable"}</span></div></td></tr></tbody>
            </table>
          ) : (
            <div className="reference-position-empty reference-tab-empty"><TerminalIcon name={activeTab === "Trade History" ? "clock" : "journal"} size={16}/><span>{activeTab === "Trade History" ? "No broker trade history synchronized." : "Trade journal is staged for a later phase."}</span></div>
          )}
        </div>
        {footer}
      </div>

      <div className="reference-account-panel" dir="rtl" aria-label="خلاصه حساب">
        <div className="reference-account-topline"><strong>Account Summary</strong><button type="button" onClick={onOpenTradingStatus} title="Account connection status" aria-label="Account connection status"><TerminalIcon name="maximize" size={13}/></button></div>
        <div className="reference-account-metrics">
          <div className="reference-account-metric-grid" dir="ltr">
            {(["Equity", "Balance", "Margin", "Free Margin"] as const).map((label) => <div key={label}><span>{label}</span><strong>—</strong></div>)}
          </div>
          <svg className="reference-account-sparkline" viewBox="0 0 220 44" preserveAspectRatio="none" role="img" aria-label={accountConnected ? "Account equity trend unavailable" : "Account equity trend unavailable because MT5 is not connected"}>
            <defs>
              <linearGradient id="qt-account-spark-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#36D49B" stopOpacity="0.34" />
                <stop offset="1" stopColor="#36D49B" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <polygon points="2,43 2,36 22,31 44,34 68,25 90,28 114,17 136,22 158,13 180,16 202,7 218,10 218,43" fill="url(#qt-account-spark-grad)" opacity=".65" />
            <path d="M2 36 22 31 44 34 68 25 90 28 114 17 136 22 158 13 180 16 202 7 218 10" fill="none" stroke="#36D49B" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity=".68" />
          </svg>
        </div>
      </div>
    </section>
  );
}
