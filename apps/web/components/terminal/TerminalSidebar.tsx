"use client";

import { useState } from "react";
import { TerminalIcon, type TerminalIconName } from "./TerminalIcon";
import { faLabel } from "@/lib/i18n-fa";

const navigation: Array<{ id: string; label: string; icon: TerminalIconName; disabled?: boolean }> = [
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
  { id: "strategy-tools", label: "Optimization Lab", icon: "target" },
  { id: "paper-trading", label: "Paper Trading", icon: "terminal" },
  { id: "risk-management", label: "Risk Management", icon: "risk" },
  { id: "metatrader", label: "Performance Analysis", icon: "analytics" },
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

export type SystemStatusItem = {
  id: string;
  label: string;
  ready: boolean;
};

export function getSystemStatusItems({
  apiReady,
  databaseReady,
  mt5Ready,
  marketFeedState = "DISCONNECTED",
}: {
  apiReady: boolean;
  databaseReady: boolean;
  mt5Ready: boolean;
  marketFeedState?: "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";
}): SystemStatusItem[] {
  const feedLabel =
    marketFeedState === "CONNECTED"
      ? "Live quote transport connected"
      : marketFeedState === "CONNECTING"
        ? "Market feed connecting"
        : marketFeedState === "ERROR"
          ? "Market feed error"
          : "Market feed disconnected";
  return [
    { id: "feed", label: feedLabel, ready: marketFeedState === "CONNECTED" },
    { id: "mt5", label: mt5Ready ? "MT5 market snapshot available" : "MT5 snapshot unavailable", ready: mt5Ready },
    { id: "api", label: apiReady ? "API services online" : "API services unavailable", ready: apiReady },
    { id: "db", label: databaseReady ? "Database online" : "Database unavailable", ready: databaseReady },
  ];
}

function BrandMark() {
  return (
    <svg className="reference-brand-image" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="qt-crystal-halo" cx="50%" cy="48%" r="50%">
          <stop offset="0" stopColor="rgba(232, 199, 124, 0.28)" />
          <stop offset="0.6" stopColor="rgba(215, 185, 111, 0.08)" />
          <stop offset="1" stopColor="rgba(215, 185, 111, 0)" />
        </radialGradient>
        <linearGradient id="qt-crystal-stroke" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F3DC9B" />
          <stop offset="0.5" stopColor="#E8C77C" />
          <stop offset="1" stopColor="#C4A054" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill="url(#qt-crystal-halo)" />
      <polygon points="24,5 41,19 24,43 7,19" fill="rgba(232, 199, 124, 0.06)" stroke="url(#qt-crystal-stroke)" strokeWidth="1.25" strokeLinejoin="round" />
      <polygon points="24,5 32.5,20.5 24,43 15.5,20.5" fill="rgba(232, 199, 124, 0.08)" stroke="#E8C77C" strokeWidth="1" strokeLinejoin="round" />
      <polyline points="7,19 15.5,20.5 32.5,20.5 41,19" fill="none" stroke="#F3DC9B" strokeWidth="1.1" strokeLinejoin="round" />
      <line x1="24" y1="5" x2="24" y2="43" stroke="rgba(243, 220, 155, 0.58)" strokeWidth="0.95" />
      <line x1="7" y1="19" x2="24" y2="27" stroke="rgba(232, 199, 124, 0.45)" strokeWidth="0.8" />
      <line x1="41" y1="19" x2="24" y2="27" stroke="rgba(232, 199, 124, 0.45)" strokeWidth="0.8" />
    </svg>
  );
}

export function TerminalSidebar({ onNavigation, activeItem: controlledActiveItem }: Props) {
  const [internalActiveItem, setInternalActiveItem] = useState("dashboard");
  const activeItem = controlledActiveItem ?? internalActiveItem;
  const handleNavigation = (id: string) => {
    if (controlledActiveItem === undefined) setInternalActiveItem(id);
    onNavigation?.(id);
  };
  const primaryNav = navigation.slice(0, 18);
  const secondaryNav = navigation.slice(18);

  return (
    <>
      <div className="reference-top-brand" aria-label="QuantumTrade brand">
        <BrandMark />
        <div><strong>QuantumTrade</strong><small>Geometric Trading terminal</small></div>
      </div>

      <aside className="terminal-sidebar" aria-label="ناوبری کوانتوم‌ترید">
        <nav className="terminal-navigation" aria-label="ناوبری اصلی">
          {primaryNav.map((item) => (
            <button
              type="button"
              className={`terminal-nav-item${activeItem === item.id ? " is-active" : ""}${item.disabled ? " is-muted" : ""}`}
              key={item.id}
              onClick={() => handleNavigation(item.id)}
              disabled={item.disabled}
              aria-disabled={item.disabled || undefined}
              aria-current={activeItem === item.id ? "page" : undefined}
              title={faLabel(item.label)}
            >
              <TerminalIcon name={item.icon} size={15} />
              <span>{faLabel(item.label)}</span>
            </button>
          ))}
          <div className="terminal-nav-divider" role="separator" />
          {secondaryNav.map((item) => (
            <button
              type="button"
              className={`terminal-nav-item${activeItem === item.id ? " is-active" : ""}${item.disabled ? " is-muted" : ""}`}
              key={item.id}
              onClick={() => handleNavigation(item.id)}
              disabled={item.disabled}
              aria-disabled={item.disabled || undefined}
              aria-current={activeItem === item.id ? "page" : undefined}
              title={faLabel(item.label)}
            >
              <TerminalIcon name={item.icon} size={15} />
              <span>{faLabel(item.label)}</span>
            </button>
          ))}
        </nav>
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
