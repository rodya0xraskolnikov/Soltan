"use client";

import type { LiveQuote, Mt5SnapshotStatus, SystemStatus } from "@/lib/types";
import { formatQuoteAge, toFiniteNumber, type FeedState } from "@/lib/live-trading-logic";
import { TerminalIcon } from "../TerminalIcon";

type LiveSystemFooterProps = {
  feedState: FeedState;
  liveQuote: LiveQuote | null;
  mt5Status: Mt5SnapshotStatus | null;
  systemStatus: SystemStatus | null;
  previewMode: boolean;
  onRefresh?: () => void;
};

function dotTone(value: string | null | undefined): "good" | "warning" | "bad" | "muted" {
  const normalized = (value ?? "").toUpperCase();
  if (["CONNECTED", "HEALTHY", "AVAILABLE", "SNAPSHOT_AVAILABLE", "OK"].some((token) => normalized.includes(token))) {
    return "good";
  }
  if (["ERROR", "DISCONNECTED", "FAILED", "UNAVAILABLE"].some((token) => normalized.includes(token))) {
    return "bad";
  }
  if (["STALE", "CONNECTING", "DELAYED", "DISABLED"].some((token) => normalized.includes(token))) {
    return "warning";
  }
  return "muted";
}

export function LiveSystemFooter({
  feedState,
  liveQuote,
  mt5Status,
  systemStatus,
  previewMode,
  onRefresh,
}: LiveSystemFooterProps) {
  const wsState = previewMode ? "warning" : feedState === "CONNECTED" ? "good" : feedState === "CONNECTING" ? "warning" : feedState === "ERROR" ? "bad" : "muted";
  const mt5Tone = mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE" ? "good" : dotTone(systemStatus?.mt5_agent);
  const dbTone = dotTone(systemStatus?.database);
  const apiTone = systemStatus ? "good" : "muted";
  const quoteAge = toFiniteNumber(liveQuote?.age_seconds);
  const utcLabel = liveQuote?.timestamp_utc
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "UTC",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(new Date(liveQuote.timestamp_utc)) + " UTC"
    : "—";

  return (
    <footer className="live-system-footer" aria-label="وضعیت لحظه‌ای سامانه معاملاتی">
      <div>
        <i className={`qt-exec-status-dot is-${wsState}`} aria-hidden="true" />
        <span>WebSocket: {previewMode ? "Preview Demo" : feedState === "CONNECTED" ? "Live" : feedState}</span>
      </div>
      <span className="live-footer-sep" aria-hidden="true" />
      <div>
        <i className={`qt-exec-status-dot is-${mt5Tone}`} aria-hidden="true" />
        <span>
          MT5 Bridge:{" "}
          {mt5Status?.snapshot_state === "SNAPSHOT_AVAILABLE"
            ? "Snapshot"
            : mt5Status?.snapshot_state === "NO_SNAPSHOT"
              ? "Disconnected"
              : mt5Status?.snapshot_state ?? "Read-Only / Disconnected"}
        </span>
      </div>
      <span className="live-footer-sep" aria-hidden="true" />
      <div>
        <i className={`qt-exec-status-dot is-${dbTone}`} aria-hidden="true" />
        <span>PostgreSQL: {systemStatus?.database ?? "Not reported"}</span>
      </div>
      <span className="live-footer-sep" aria-hidden="true" />
      <div>
        <i className={`qt-exec-status-dot is-${apiTone}`} aria-hidden="true" />
        <span>API: {systemStatus ? "Healthy" : "Not reported"}</span>
      </div>
      <span className="live-footer-sep" aria-hidden="true" />
      <div>
        <TerminalIcon name="clock" size={12} />
        <span>Last Update: {utcLabel}</span>
      </div>
      <span className="live-footer-sep" aria-hidden="true" />
      <div>
        <TerminalIcon name="database" size={12} />
        <span>Data Age: {quoteAge !== null ? formatQuoteAge(quoteAge) : "—"}</span>
      </div>
      {onRefresh ? (
        <button type="button" className="live-footer-refresh" onClick={onRefresh} aria-label="به‌روزرسانی وضعیت سامانه" title="به‌روزرسانی داده‌ها">
          <TerminalIcon name="refresh" size={13} />
        </button>
      ) : null}
      <strong className="live-footer-readonly-pill">
        {previewMode ? "READ-ONLY EXECUTION · PREVIEW" : "READ-ONLY EXECUTION"}
      </strong>
    </footer>
  );
}
