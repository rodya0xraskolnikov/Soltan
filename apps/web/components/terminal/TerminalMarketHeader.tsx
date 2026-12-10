"use client";

import { useMemo, useState } from "react";
import type { Dataset, LiveQuote, MarketBar, Mt5SnapshotStatus, SystemStatus } from "@/lib/types";
import { useAuthLogout, type AuthUser } from "@/components/AppAuthGate";
import { useThemePreference } from "@/components/ThemeProvider";
import { TerminalIcon } from "./TerminalIcon";
import { computeMarketRegime } from "@/lib/terminal-analytics";

type FeedState = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";

type Props = {
  selectedDataset: Dataset | null;
  previewMode?: boolean;
  bars: MarketBar[];
  liveQuote: LiveQuote | null;
  feedState: FeedState;
  mt5Status: Mt5SnapshotStatus | null;
  systemStatus: SystemStatus | null;
  user: AuthUser | null;
  isRefreshing: boolean;
  onRefresh: () => void;
};

const priceFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 });
const timeFormatter = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function numeric(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function getLocalMinutes(timeZone: string, now: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

function getLondonSession(): { time: string; session: string; active: boolean } {
  const now = new Date();
  const londonMinutes = getLocalMinutes("Europe/London", now);
  const newYorkMinutes = getLocalMinutes("America/New_York", now);
  const londonActive = londonMinutes >= 8 * 60 && londonMinutes < 17 * 60;
  const newYorkActive = newYorkMinutes >= 8 * 60 && newYorkMinutes < 17 * 60;
  const session = londonActive && newYorkActive
    ? "London / NY"
    : londonActive
      ? "London"
      : newYorkActive
        ? "New York"
        : now.getUTCHours() < 8
          ? "Asia"
          : "Off-session";
  return { time: timeFormatter.format(now), session, active: londonActive || newYorkActive };
}

function GoldBarsMark() {
  return (
    <svg viewBox="0 0 48 42" className="reference-gold-bars" aria-hidden="true">
      <defs>
        <linearGradient id="qt-bar-gold" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#FEF08A" />
          <stop offset=".5" stopColor="#F5C451" />
          <stop offset="1" stopColor="#9A6408" />
        </linearGradient>
      </defs>
      <path d="m4 27 11-7 11 7-11 7Z" fill="#925A0A" />
      <path d="m4 27 11 7v6L4 33Z" fill="#D99B1E" />
      <path d="m15 34 11-7v6l-11 7Z" fill="url(#qt-bar-gold)" />
      <path d="m18 18 11-7 11 7-11 7Z" fill="#FDE68A" />
      <path d="m18 18 11 7v7l-11-7Z" fill="#D99B1E" />
      <path d="m29 25 11-7v7l-11 7Z" fill="url(#qt-bar-gold)" />
      <path d="m2 14 9-6 10 6-10 6Z" fill="#FEF08A" />
      <path d="m2 14 9 6v7l-9-7Z" fill="#D99B1E" />
      <path d="m11 20 10-6v7l-10 6Z" fill="url(#qt-bar-gold)" />
    </svg>
  );
}

function RegimeSignalBars({ tone }: { tone: "bullish" | "bearish" | "neutral" | "unavailable" }) {
  const color = tone === "bullish" ? "#10B981" : tone === "bearish" ? "#F43F5E" : tone === "neutral" ? "#F5C451" : "#64748B";
  const heights = tone === "bearish" ? [20, 15, 10, 6] : tone === "neutral" ? [11, 15, 13, 15] : [6, 11, 16, 21];
  return (
    <svg className="terminal-regime-bars" viewBox="0 0 28 24" aria-hidden="true">
      {heights.map((height, index) => (
        <rect
          key={index}
          x={index * 7 + 1}
          y={23 - height}
          width="4.5"
          height={height}
          rx="1.5"
          fill={color}
          opacity={0.45 + index * 0.18}
        />
      ))}
    </svg>
  );
}

export function TerminalMarketHeader({ selectedDataset, bars, liveQuote, feedState, mt5Status, systemStatus, user, isRefreshing, onRefresh, previewMode = false }: Props) {
  const { theme, toggleTheme } = useThemePreference();
  const logout = useAuthLogout();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try { await logout(); } catch { /* AuthGate exposes the session error. */ }
    finally { setIsLoggingOut(false); }
  };

  const quoteBid = numeric(liveQuote?.bid);
  const quoteAsk = numeric(liveQuote?.ask);
  const quoteAge = numeric(liveQuote?.age_seconds);
  const isLive = Boolean(
    feedState === "CONNECTED" && liveQuote?.state === "QUOTE_AVAILABLE" &&
    quoteBid !== null && quoteAsk !== null && quoteBid > 0 && quoteAsk >= quoteBid &&
    quoteAge !== null && quoteAge >= 0 && quoteAge <= 5,
  );
  const latestBar = [...bars].reverse().find((bar) => bar.is_closed === true) ?? bars[bars.length - 1] ?? null;
  const useIllustrativeValues = previewMode;
  const price = useIllustrativeValues ? 2710.8051 : isLive ? numeric(liveQuote?.last) ?? quoteBid : numeric(latestBar?.close);
  const bid = useIllustrativeValues ? 2710.52 : isLive ? quoteBid : null;
  const ask = useIllustrativeValues ? 2710.87 : isLive ? quoteAsk : null;
  const spread = useIllustrativeValues ? 0.35 : isLive ? numeric(liveQuote?.spread_price) : numeric(latestBar?.spread);
  const previousClose = numeric(bars.length > 1 ? bars[bars.length - 2]?.close : null);
  const change = useIllustrativeValues ? 11.39 : price !== null && previousClose !== null ? price - previousClose : null;
  const changePct = useIllustrativeValues ? 0.42 : change !== null && previousClose ? (change / previousClose) * 100 : null;
  const session = useIllustrativeValues ? { time: "14:32", session: "London / NY", active: true } : getLondonSession();
  const mt5Available = mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE";
  const baseRegime = useMemo(() => computeMarketRegime(bars), [bars]);
  const regime = useIllustrativeValues ? { ...baseRegime, tone: "bullish" as const, label: "Bullish", detail: "Illustrative reference preview; not a live market regime." } : baseRegime;
  const alertCount = (systemStatus?.database !== "CONNECTED" ? 1 : 0) + (!mt5Available ? 1 : 0);

  return (
    <header className="terminal-market-header" dir="rtl">
      <div className="terminal-instrument-block">
        <GoldBarsMark />
        <div>
          <strong>{useIllustrativeValues ? "XAUUSD" : selectedDataset?.symbol ?? "XAUUSD"}</strong>
          <span>{useIllustrativeValues || !selectedDataset || selectedDataset.symbol === "XAUUSD" ? "Spot Gold" : "Market Instrument"}</span>
        </div>
        <span className="terminal-symbol-chevron" aria-hidden="true">⌄</span>
      </div>

      <div
        className="terminal-price-block"
        title={useIllustrativeValues ? "Illustrative reference value; not a live quote" : isLive ? "قیمت لحظه‌ای متصل" : selectedDataset ? "قیمت پایانی آخرین کندل مجموعه‌داده (غیرزنده)" : "داده‌ای انتخاب نشده است"}
      >
        <strong className="terminal-live-price">{price === null ? "—" : priceFormatter.format(price)}</strong>
        <span className={`terminal-price-change${change === null ? " is-muted" : change >= 0 ? " is-positive" : " is-negative"}`}>
          {change === null ? (
            isLive ? "Live quote" : "Dataset close"
          ) : (
            <>
              <span className="terminal-price-value">
                {`${change >= 0 ? "+" : "−"}${priceFormatter.format(Math.abs(change))} (${changePct !== null ? `${changePct >= 0 ? "+" : "−"}${Math.abs(changePct).toFixed(2)}%` : "—"})`}
              </span>
              <i className={`terminal-price-triangle${change < 0 ? " is-down" : ""}`} aria-hidden="true" />
            </>
          )}
        </span>
      </div>

      <div className="terminal-regime-block" title={regime.detail}>
        <div className="terminal-regime-copy">
          <span>{useIllustrativeValues ? "Regime:" : "رژیم بازار:"}</span>
          <strong className={`is-${regime.tone}`}>{regime.label}</strong>
        </div>
        <RegimeSignalBars tone={regime.tone} />
      </div>

      <div className="terminal-session-block">
        <span className={`terminal-session-dot${session.active ? "" : " is-muted"}`} />
        <div>
          <strong>{session.session}</strong>
          <span>{session.time} UTC</span>
        </div>
      </div>

      <div className="terminal-quote-group" aria-label="Bid ask spread">
        <div className={`terminal-quote-pill is-bid${bid !== null ? " is-live" : ""}`}>
          <span>Bid</span>
          <strong>{bid === null ? "—" : priceFormatter.format(bid)}</strong>
        </div>
        <div className={`terminal-quote-pill is-ask${ask !== null ? " is-live" : ""}`}>
          <span>Ask</span>
          <strong>{ask === null ? "—" : priceFormatter.format(ask)}</strong>
        </div>
        <div className={`terminal-quote-pill is-spread${spread !== null ? " is-live" : ""}`}>
          <span>Spread</span>
          <strong>{spread === null ? "—" : priceFormatter.format(spread)}</strong>
        </div>
      </div>

      <div className="terminal-header-spacer" aria-hidden="true" />

      <div className="terminal-header-actions">
        <div className="reference-header-popover-wrap">
          <button
            className="terminal-icon-button reference-bell-button"
            type="button"
            onClick={() => { setStatusOpen((value) => !value); setProfileOpen(false); }}
            aria-label="Notifications"
            title="اعلان‌های سیستم"
          >
            <TerminalIcon name="bell" size={18} />
            {alertCount > 0 ? <span className="reference-bell-badge">{alertCount}</span> : null}
          </button>
          {statusOpen ? (
            <div className="reference-header-popover">
              <strong>اعلان‌های سیستم</strong>
              <p>{systemStatus?.database === "CONNECTED" && systemStatus?.mt5_agent === "AVAILABLE" ? "No active service alerts." : "One or more services are not fully connected."}</p>
              <button type="button" onClick={() => { onRefresh(); setStatusOpen(false); }} disabled={isRefreshing}>به‌روزرسانی وضعیت</button>
            </div>
          ) : null}
        </div>
        <div className="reference-header-popover-wrap">
          <button
            className="terminal-user-chip reference-user-button"
            type="button"
            onClick={() => { setProfileOpen((value) => !value); setStatusOpen(false); }}
            aria-expanded={profileOpen}
          >
            <span className="reference-user-avatar" aria-hidden="true" />
            <div className="reference-user-meta">
              <strong>{user?.username ?? "Trader"}</strong>
              <i aria-hidden="true">·</i>
              <small>{user?.role ?? "workspace"}</small>
            </div>
            <b>⌄</b>
          </button>
          {profileOpen ? (
            <div className="reference-header-popover reference-profile-popover">
              <strong>{user?.username ?? "QuantumTrade"}</strong>
              <button
                type="button"
                onClick={toggleTheme}
                aria-pressed={theme === "light"}
                aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              >
                Switch to {theme === "dark" ? "light" : "dark"} theme
              </button>
              <button type="button" onClick={() => void handleLogout()} disabled={isLoggingOut}>
                {isLoggingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
