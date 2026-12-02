"use client";

import { useMemo, useState } from "react";
import type { Dataset, LiveQuote, MarketBar, Mt5SnapshotStatus, SystemStatus } from "@/lib/types";
import { useAuthLogout, type AuthUser } from "@/components/AppAuthGate";
import { useThemePreference } from "@/components/ThemeProvider";
import { TerminalIcon } from "./TerminalIcon";
import { faLabel } from "@/lib/i18n-fa";

type FeedState = "DISCONNECTED" | "CONNECTING" | "CONNECTED" | "ERROR";

type Props = {
  selectedDataset: Dataset | null;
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
const timeFormatter = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

function numeric(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function getLondonSession(): { time: string; timezone: string; session: string; active: boolean } {
  const now = new Date();
  const london = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const hour = Number(london.find((part) => part.type === "hour")?.value ?? 0);
  const session = hour >= 13 && hour < 17 ? "London / NY overlap" : hour >= 8 && hour < 13 ? "London" : hour >= 17 && hour < 22 ? "New York" : hour >= 0 && hour < 8 ? "Asia" : "Off-session";
  const offset = -now.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "−";
  const absoluteOffset = Math.abs(offset);
  const timezone = `UTC${sign}${Math.floor(absoluteOffset / 60)}${absoluteOffset % 60 ? `:${String(absoluteOffset % 60).padStart(2, "0")}` : ""}`;
  return { time: timeFormatter.format(now), timezone, session, active: session !== "Off-session" };
}

function computeMarketRegime(bars: MarketBar[]): { label: string; tone: "bullish" | "bearish" | "neutral" | "unavailable"; detail: string } {
  if (bars.length < 8) {
    return { label: "در انتظار داده", tone: "unavailable", detail: "تاریخچه کافی برای محاسبه روند موجود نیست" };
  }
  const closes = bars.slice(-48).map((bar) => Number(bar.close)).filter((v) => Number.isFinite(v));
  if (closes.length < 8) {
    return { label: "در انتظار داده", tone: "unavailable", detail: "داده قیمت معتبر نیست" };
  }
  const shortSlice = closes.slice(-8);
  const shortAvg = shortSlice.reduce((sum, v) => sum + v, 0) / shortSlice.length;
  const longAvg = closes.reduce((sum, v) => sum + v, 0) / closes.length;
  const latest = closes[closes.length - 1];
  const spreadPct = ((shortAvg - longAvg) / Math.max(1e-6, longAvg)) * 100;
  const priceVsShort = ((latest - shortAvg) / Math.max(1e-6, shortAvg)) * 100;
  const score = spreadPct * 0.7 + priceVsShort * 0.3;

  if (score > 0.04) {
    return { label: "صعودی", tone: "bullish", detail: "میانگین کوتاه‌مدت بالاتر از تعادل" };
  }
  if (score < -0.04) {
    return { label: "نزولی", tone: "bearish", detail: "میانگین کوتاه‌مدت پایین‌تر از تعادل" };
  }
  return { label: "رِنج / متعادل", tone: "neutral", detail: "نوسان متعادل پیرامون میانگین" };
}

function GoldBarsMark() {
  return (
    <svg viewBox="0 0 48 42" className="reference-gold-bars" aria-hidden="true">
      <defs>
        <linearGradient id="qt-bar-gold" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#FFE99B" />
          <stop offset=".48" stopColor="#EEAB24" />
          <stop offset="1" stopColor="#A86509" />
        </linearGradient>
      </defs>
      <path d="m4 27 11-7 11 7-11 7Z" fill="#9B5D0A" />
      <path d="m4 27 11 7v6L4 33Z" fill="#D58A12" />
      <path d="m15 34 11-7v6l-11 7Z" fill="url(#qt-bar-gold)" />
      <path d="m18 18 11-7 11 7-11 7Z" fill="#FFE08A" />
      <path d="m18 18 11 7v7l-11-7Z" fill="#D98F11" />
      <path d="m29 25 11-7v7l-11 7Z" fill="url(#qt-bar-gold)" />
      <path d="m2 14 9-6 10 6-10 6Z" fill="#FFE08A" />
      <path d="m2 14 9 6v7l-9-7Z" fill="#D98F12" />
      <path d="m11 20 10-6v7l-10 6Z" fill="url(#qt-bar-gold)" />
    </svg>
  );
}

function RegimeSignalBars({ tone }: { tone: "bullish" | "bearish" | "neutral" | "unavailable" }) {
  const color = tone === "bullish" ? "#00D6A0" : tone === "bearish" ? "#FF526D" : tone === "neutral" ? "#FFB547" : "#6E80AA";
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

export function TerminalMarketHeader({ selectedDataset, bars, liveQuote, feedState, mt5Status, systemStatus, user, isRefreshing, onRefresh }: Props) {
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
  const price = isLive ? numeric(liveQuote?.last) ?? quoteBid : numeric(latestBar?.close);
  const bid = isLive ? quoteBid : null;
  const ask = isLive ? quoteAsk : null;
  const spread = isLive ? numeric(liveQuote?.spread_price) : numeric(latestBar?.spread);
  const previousClose = numeric(bars.length > 1 ? bars[bars.length - 2]?.close : null);
  const change = price !== null && previousClose !== null ? price - previousClose : null;
  const changePct = change !== null && previousClose ? (change / previousClose) * 100 : null;
  const session = getLondonSession();
  const mt5Available = mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE";
  const regime = useMemo(() => computeMarketRegime(bars), [bars]);
  const alertCount = (systemStatus?.database !== "CONNECTED" ? 1 : 0) + (!mt5Available ? 1 : 0);

  return (
    <header className="terminal-market-header" dir="rtl">
      <div className="terminal-instrument-block">
        <GoldBarsMark />
        <div>
          <strong>{selectedDataset?.symbol ?? "XAUUSD"}</strong>
          <span>{!selectedDataset || selectedDataset.symbol === "XAUUSD" ? "طلای نقدی · Gold Spot" : "ابزار بازار"}</span>
        </div>
        <span className="terminal-symbol-chevron" aria-hidden="true">⌄</span>
      </div>

      <div
        className="terminal-price-block"
        title={isLive ? "قیمت لحظه‌ای متصل" : selectedDataset ? "قیمت پایانی آخرین کندل مجموعه‌داده (غیرزنده)" : "داده‌ای انتخاب نشده است"}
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

      <div className="terminal-quote-group" aria-label="Bid ask spread">
        <div>
          <span>خرید (Bid)</span>
          <strong>{bid === null ? "—" : priceFormatter.format(bid)}</strong>
        </div>
        <div>
          <span>فروش (Ask)</span>
          <strong>{ask === null ? "—" : priceFormatter.format(ask)}</strong>
        </div>
        <div>
          <span>اسپرد</span>
          <strong>{spread === null ? "—" : priceFormatter.format(spread)}</strong>
        </div>
      </div>

      <div className="terminal-session-block">
        <span className={`terminal-session-dot${session.active ? "" : " is-muted"}`} />
        <div>
          <strong>{faLabel(session.session)} · سشن</strong>
          <span>{session.time} ({session.timezone})</span>
        </div>
      </div>

      <div className="terminal-regime-block" title={regime.detail}>
        <div className="terminal-regime-copy">
          <span>رژیم بازار</span>
          <strong className={`is-${regime.tone}`}>{regime.label}</strong>
        </div>
        <RegimeSignalBars tone={regime.tone} />
      </div>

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
            <div>
              <strong>{user?.username ?? "Trader"}</strong>
              <small>{user?.role ?? (mt5Available ? "Snapshot available" : "Workspace")}</small>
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
