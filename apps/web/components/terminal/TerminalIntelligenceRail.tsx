import type { Dataset, StrategySignalMarker, SystemStatus } from "@/lib/types";
import { TerminalIcon } from "./TerminalIcon";

type Props = {
  dataset: Dataset | null;
  signals: StrategySignalMarker[];
  strategyName: string;
  systemStatus: SystemStatus | null;
  isCalculating: boolean;
  canCalculate: boolean;
  onCalculate: () => void;
  onNotice: (message: string) => void;
};

const priceFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 });

function timestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }).format(date);
}

export function TerminalIntelligenceRail({ dataset, signals, strategyName, systemStatus, isCalculating, canCalculate, onCalculate, onNotice }: Props) {
  const latestSignals = [...signals].reverse().slice(0, 3);
  const newsConnected = false;

  return (
    <aside className="terminal-intelligence-rail reference-intelligence-rail" id="intelligence-panel" aria-label="Smart signals and news">
      <section className="terminal-rail-card terminal-signals-card reference-signals-card" id="signal-center">
        <div className="terminal-rail-heading"><h2>Smart Signals <i className="reference-heading-caret">⌄</i></h2><button type="button" onClick={onCalculate} disabled={!canCalculate || isCalculating}>See All <TerminalIcon name="chevron" size={12}/></button></div>
        {latestSignals.length ? (
          <div className="reference-signal-list">
            {latestSignals.map((signal, index) => {
              const direction = signal.direction === 1 ? "buy" : signal.direction === -1 ? "sell" : "neutral";
              const label = signal.direction === 1 ? "Buy" : signal.direction === -1 ? "Sell" : "Exit";
              return (
                <article className={`reference-signal-card is-${direction}`} key={`${signal.execution_time_utc}-${signal.code}-${index}`}>
                  <div className="reference-signal-card-top">
                    <strong><TerminalIcon name={direction === "buy" ? "arrow-up" : direction === "sell" ? "arrow-down" : "minus"} size={20}/>{label}</strong>
                    <span>{signal.direction === 0 ? "EXIT" : "SIGNAL"}</span>
                  </div>
                  <div className="reference-signal-subtitle">{dataset?.symbol ?? "XAUUSD"} · {dataset?.timeframe ?? "—"} · {strategyName}</div>
                  <p>{signal.reason || signal.code}</p>
                  <div className="reference-signal-prices"><span>Execution: <b>{priceFormatter.format(Number(signal.execution_price))}</b></span><span>{timestamp(signal.execution_time_utc)}</span></div>
                  <div className="reference-signal-meta"><span>میزان اطمینان <b>Not calibrated</b></span><span>SL / TP <b>Not provided</b></span></div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="reference-signal-list is-empty">
            {["Primary setup", "Secondary setup", "Watchlist setup"].map((slot) => (
              <article className="reference-signal-card is-neutral reference-signal-empty-card" key={slot}>
                <div className="reference-signal-card-top"><strong><TerminalIcon name="activity" size={19}/>No active signal</strong><span>NOT RUN</span></div>
                <div className="reference-signal-subtitle">{dataset?.symbol ?? "XAUUSD"} · {dataset?.timeframe ?? "—"} · {strategyName}</div>
                <p>{slot} · No signal marker has been returned by the strategy engine.</p>
                <div className="reference-signal-prices"><span>Entry: <b>—</b> · SL: <b>—</b> · TP: <b>—</b></span><span>—</span></div>
                <div className="reference-signal-meta"><span>میزان اطمینان <b>در دسترس نیست</b></span><span>ریسک به بازده <b>در دسترس نیست</b></span></div>
              </article>
            ))}
          </div>
        )}
        <div className="reference-rail-source"><span className="reference-source-dot"/> Quant Engine · {signals.length ? `${signals.length} returned markers` : "awaiting strategy run"}</div>
      </section>

      <section className="terminal-rail-card terminal-news-card reference-news-card" id="news-intelligence-panel">
        <div className="terminal-rail-heading"><h2>News &amp; Sentiment</h2><button type="button" onClick={() => onNotice("News and calendar are paused until a licensed provider is configured.")}>See All <TerminalIcon name="chevron" size={12}/></button></div>
        <div className="reference-news-empty-row"><span className="reference-news-icon"><TerminalIcon name="news" size={22}/></span><div><strong>News feed not connected</strong><p>Headlines and source timestamps will appear after a licensed news provider is configured.</p></div><small>—</small></div>
        <div className="reference-news-empty-row"><span className="reference-news-icon is-blue"><TerminalIcon name="calendar" size={22}/></span><div><strong>Economic events</strong><p>Calendar events are not ingested into market sentiment yet.</p></div><small>—</small></div>
        <div className="reference-sentiment-row"><strong>Sentiment</strong><span>در دسترس نیست</span></div>
        <div className="reference-sentiment-track"><i/></div>
        <div className="reference-news-foot">No sentiment percentage is inferred without sourced news data.</div>
        <div className="reference-provider-status"><span>News provider</span><b>{newsConnected ? "Connected" : "Not connected"}</b></div>
      </section>

      <div className="reference-intelligence-foot"><span>Data quality</span><b>{dataset?.quality_status ?? "No dataset"}</b><span>Feed</span><b>{systemStatus?.mt5_agent === "AVAILABLE" ? "MT5 agent available" : "Not synchronized"}</b></div>
    </aside>
  );
}
