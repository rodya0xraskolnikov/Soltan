"use client";

import { useState } from "react";
import { TerminalIcon } from "./TerminalIcon";

type Props = { accountConnected: boolean; onOpenTradingStatus: () => void };
type PositionTab = "Positions" | "Orders" | "Trade History" | "Journal";

export function TerminalPositionsPanel({ accountConnected, onOpenTradingStatus }: Props) {
  const [activeTab, setActiveTab] = useState<PositionTab>("Positions");
  const tabs: PositionTab[] = ["Positions", "Orders", "Trade History", "Journal"];

  return (
    <section className="reference-bottom-workspace" aria-label="Trading positions and account workspace">
      <div className="reference-positions-panel">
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
      </div>

      <div className="reference-account-panel" aria-label="خلاصه حساب">
        <div className="reference-account-topline"><span/><button type="button" onClick={onOpenTradingStatus} title="Account connection status" aria-label="Account connection status"><TerminalIcon name="maximize" size={13}/></button></div>
        <div className="reference-account-metrics">
          {(["Equity", "Balance", "Margin", "Free Margin"] as const).map((label) => <div key={label}><span>{label}</span><strong>—</strong></div>)}
          <svg className="reference-account-sparkline" viewBox="0 0 80 30" role="img" aria-label={accountConnected ? "Account equity trend unavailable" : "Account equity trend unavailable because MT5 is not connected"}>
            <defs>
              <linearGradient id="qt-account-spark-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#10B981" stopOpacity="0.28" />
                <stop offset="1" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points="1,30 1,25 9,21 14,23 21,17 27,19 35,10 43,14 50,7 58,11 65,5 72,9 79,2 79,30" fill="url(#qt-account-spark-grad)" opacity=".35" />
            <path d="M1 25 9 21 14 23 21 17 27 19 35 10 43 14 50 7 58 11 65 5 72 9 79 2" fill="none" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity=".32" />
          </svg>
        </div>
      </div>
    </section>
  );
}
