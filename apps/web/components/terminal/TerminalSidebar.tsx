"use client";

import { useState } from "react";
import { TerminalIcon, type TerminalIconName } from "./TerminalIcon";
import { faLabel } from "@/lib/i18n-fa";

const navigation: Array<{ id: string; label: string; icon: TerminalIconName }> = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard" },
  { id: "live-trading", label: "Live Trading", icon: "activity" },
  { id: "advanced-chart", label: "Advanced Chart", icon: "chart" },
  { id: "market-analysis", label: "Market Analysis", icon: "analytics" },
  { id: "ict-analysis", label: "ICT Analysis", icon: "ict" },
  { id: "price-action", label: "Price Action", icon: "price" },
  { id: "volume-profile", label: "Volume Profile", icon: "volume" },
  { id: "market-profile", label: "Market Profile", icon: "profile" },
  { id: "order-flow", label: "Order Flow", icon: "flow" },
  { id: "footprint", label: "Footprint", icon: "footprint" },
  { id: "liquidity-heatmap", label: "Liquidity Heatmap", icon: "heatmap" },
  { id: "news-intelligence", label: "News Intelligence", icon: "news" },
  { id: "economic-calendar", label: "Economic Calendar", icon: "calendar" },
  { id: "market-sentiment", label: "Market Sentiment", icon: "sentiment" },
  { id: "strategy-center", label: "Strategy Center", icon: "strategy" },
  { id: "signal-center", label: "Signal Center", icon: "signals" },
  { id: "backtesting", label: "Backtesting", icon: "backtest" },
  { id: "optimization", label: "Optimization", icon: "optimize" },
  { id: "paper-trading", label: "Paper Trading", icon: "paper" },
  { id: "metatrader", label: "MetaTrader 5", icon: "terminal" },
  { id: "trade-journal", label: "Trade Journal", icon: "journal" },
  { id: "risk-management", label: "Risk Management", icon: "risk" },
  { id: "ai-analyst", label: "AI Analyst", icon: "brain" },
  { id: "settings", label: "Settings", icon: "settings" },
];

type Props = {
  apiReady: boolean;
  databaseReady: boolean;
  mt5Ready: boolean;
  marketFeedState?: "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";
  onNavigation?: (id: string) => void;
  activeItem?: string;
};

function BrandMark() {
  return (
    <svg className="reference-brand-image" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="qt-mark-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#B79AFF"/><stop offset="1" stopColor="#6D42F5"/></linearGradient>
        <linearGradient id="qt-mark-left" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7D50FF"/><stop offset="1" stopColor="#4B22C8"/></linearGradient>
        <linearGradient id="qt-mark-right" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8C5BFF"/><stop offset="1" stopColor="#32168F"/></linearGradient>
      </defs>
      <path d="M24 2 37 9.4 24 16.8 11 9.4Z" fill="url(#qt-mark-top)"/>
      <path d="M11 9.4 24 16.8V32L11 24.5Z" fill="url(#qt-mark-left)"/>
      <path d="M37 9.4 24 16.8V32L37 24.5Z" fill="url(#qt-mark-right)"/>
      <path d="M11 20 24 27.5 11 35 2 29.8Z" fill="url(#qt-mark-top)"/>
      <path d="M2 29.8 11 35V45L2 39.8Z" fill="url(#qt-mark-left)"/>
      <path d="M24 27.5 11 35V45L24 37.5Z" fill="url(#qt-mark-right)"/>
      <path d="M37 20 46 25.2 33 32.7 24 27.5Z" fill="url(#qt-mark-top)"/>
      <path d="M24 27.5 33 32.7V42.7L24 37.5Z" fill="url(#qt-mark-left)"/>
      <path d="M46 25.2 33 32.7V42.7L46 35.2Z" fill="url(#qt-mark-right)"/>
      <path d="M24 2V16.8" stroke="rgba(255,255,255,.35)" strokeWidth=".7"/>
    </svg>
  );
}

export function TerminalSidebar({ apiReady, databaseReady, mt5Ready, marketFeedState = "DISCONNECTED", onNavigation, activeItem: controlledActiveItem }: Props) {
  const [internalActiveItem, setInternalActiveItem] = useState("dashboard");
  const activeItem = controlledActiveItem ?? internalActiveItem;
  const handleNavigation = (id: string) => {
    if (controlledActiveItem === undefined) setInternalActiveItem(id);
    onNavigation?.(id);
  };
  const coreServicesReady = apiReady && databaseReady;
  const feedStatus = marketFeedState === "CONNECTED" ? "Live quote transport connected" : marketFeedState === "CONNECTING" ? "Market feed connecting" : marketFeedState === "ERROR" ? "Market feed error" : "Market feed disconnected";

  return (
    <>
      <div className="reference-top-brand" aria-label="QuantumTrade brand">
        <BrandMark />
        <div><strong>QuantumTrade</strong><small>هوشمندانه‌تر معامله کنید؛ بهتر سود بگیرید.</small></div>
      </div>

      <aside className="terminal-sidebar" aria-label="ناوبری کوانتوم‌ترید">
        <nav className="terminal-navigation" aria-label="ناوبری اصلی">
          {navigation.map((item) => (
            <button
              type="button"
              className={`terminal-nav-item${activeItem === item.id ? " is-active" : ""}`}
              key={item.id}
              onClick={() => handleNavigation(item.id)}
              aria-current={activeItem === item.id ? "page" : undefined}
              title={faLabel(item.label)}
            >
              <TerminalIcon name={item.icon} size={16} />
              <span>{faLabel(item.label)}</span>
            </button>
          ))}
        </nav>

        <div className="terminal-sidebar-bottom">
          <div className="terminal-system-card">
            <div className="terminal-system-title"><strong>وضعیت سیستم</strong><i className={coreServicesReady ? "is-good" : "is-warning"} /></div>
            <div className="terminal-system-row"><i className={marketFeedState === "CONNECTED" ? "is-good" : "is-warning"} /><span>{faLabel(feedStatus)}</span></div>
            <div className="terminal-system-row"><i className={mt5Ready ? "is-good" : "is-warning"} /><span>{faLabel(mt5Ready ? "MT5 market snapshot available" : "MT5 snapshot unavailable")}</span></div>
            <div className="terminal-system-row"><i className={apiReady ? "is-good" : "is-warning"} /><span>{faLabel(apiReady ? "API services online" : "API services unavailable")}</span></div>
            <div className="terminal-system-row"><i className={databaseReady ? "is-good" : "is-warning"} /><span>{faLabel(databaseReady ? "Database online" : "Database unavailable")}</span></div>
          </div>
        </div>
      </aside>

      <nav className="terminal-mobile-nav" aria-label="ناوبری سریع">
        {[
          { id: "dashboard", label: "Home", icon: "dashboard" as const },
          { id: "ict-analysis", label: "ICT", icon: "ict" as const },
          { id: "market-analysis", label: "Market", icon: "analytics" as const },
          { id: "advanced-chart", label: "Chart", icon: "chart" as const },
          { id: "signal-center", label: "Signals", icon: "signals" as const },
          { id: "backtesting", label: "Backtest", icon: "backtest" as const },
        ].map((item) => <button type="button" key={item.id} className={activeItem === item.id ? "is-active" : ""} aria-current={activeItem === item.id ? "page" : undefined} onClick={() => handleNavigation(item.id)}><TerminalIcon name={item.icon} size={17}/><span>{faLabel(item.label)}</span></button>)}
      </nav>
    </>
  );
}
