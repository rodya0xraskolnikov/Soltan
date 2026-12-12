"use client";

import type { CandlePoint } from "@/lib/market-analysis";

export type MaIconName =
  | "home" | "close" | "settings" | "save" | "expand" | "shield" | "trend" | "wave"
  | "drop" | "link" | "arrow-up" | "arrow-down" | "arrows" | "lightbulb" | "check"
  | "warning" | "info" | "star" | "calendar" | "chart" | "clock" | "external" | "layers"
  | "reset" | "target" | "database";

export function MaIcon({ name, size = 15 }: { name: MaIconName; size?: number }) {
  const paths: Record<MaIconName, string> = {
    home: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6",
    close: "M18 6 6 18M6 6l12 12",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
    save: "M5 3h12l4 4v14H3V3h2Zm2 0v6h9V3M7 21v-8h10v8",
    expand: "M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M3 8l6-5M21 8l-6-5M3 16l6 5M21 16l-6 5",
    shield: "M12 3 20 6v5c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6zM9 12l2 2 4-5",
    trend: "M3 17 9 11l4 4 8-9M15 6h6v6",
    wave: "M2 12h4l3-7 5 14 3-7h5",
    drop: "M12 2.8S5.5 10 5.5 14.7a6.5 6.5 0 0 0 13 0C18.5 10 12 2.8 12 2.8Z",
    link: "M10 13.5a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7M14 10.5a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 20.6l1.7-1.7",
    "arrow-up": "M12 19V5m-7 7 7-7 7 7",
    "arrow-down": "M12 5v14m7-7-7 7-7-7",
    arrows: "M5 8h14m-5-5 5 5-5 5M19 16H5m5-5-5 5 5 5",
    lightbulb: "M9 18h6m-5 4h4m-6-7a7 7 0 1 1 8 0c-.8.6-1 1.3-1 2H9c0-.7-.2-1.4-1-2Z",
    check: "m5 12 4 4L19 6",
    warning: "M12 3 2 21h20L12 3Zm0 6v5m0 3h.01",
    info: "M12 11v6m0-10h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    star: "m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z",
    calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
    chart: "M3 3v18h18M6 15l4-5 4 3 6-8",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 2",
    external: "M14 4h6v6m-11 5L20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6",
    layers: "m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5",
    reset: "M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5",
    target: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-6a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-4h.01",
    database: "M12 3C7 3 3 4.8 3 7s4 4 9 4 9-1.8 9-4-4-4-9-4ZM3 7v5c0 2.2 4 4 9 4s9-1.8 9-4V7m-18 5v5c0 2.2 4 4 9 4s9-1.8 9-4v-5",
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

export function BullHeadIcon() {
  return (
    <svg viewBox="0 0 48 48" width="39" height="39" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 17C10 15 7 11 6 6c5 1 10 3 13 8M33 17c5-2 8-6 9-11-5 1-10 3-13 8" />
      <path d="M15 14c-2 4-4 8-4 13 0 9 5 15 13 17 8-2 13-8 13-17 0-5-2-9-4-13-3 2-6 3-9 3s-6-1-9-3Z" />
      <path d="M18 24h.01M30 24h.01M20 33c2.5 2 5.5 2 8 0M24 28v2" />
    </svg>
  );
}

export function Sparkline({
  values,
  tone = "green",
  fill = false,
  title,
}: {
  values: number[];
  tone?: "green" | "blue" | "red";
  fill?: boolean;
  title?: string;
}) {
  if (values.length < 2) {
    return (
      <span className="ma-sparkline ma-chart-unavailable" title={title}>
        —
      </span>
    );
  }
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const points = values
    .map((value, index) => `${(index / (values.length - 1)) * 96 + 2},${29 - ((value - low) / span) * 25}`)
    .join(" ");
  const color = tone === "red" ? "#F43F5E" : tone === "blue" ? "#22D3EE" : "#10B981";
  return (
    <svg className={`ma-sparkline is-${tone}`} viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      {title ? <title>{title}</title> : null}
      {fill ? <polygon points={`2,33 ${points} 98,33`} fill={color} opacity=".12" /> : null}
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function MiniCandles({ candles, label }: { candles: CandlePoint[]; label: string }) {
  const visible = candles.slice(-34);
  if (visible.length < 2) {
    return (
      <div className="ma-mini-empty">
        <MaIcon name="chart" size={19} />
        <span>دیتاست {label} موجود نیست</span>
      </div>
    );
  }
  const low = Math.min(...visible.map((bar) => bar.low));
  const high = Math.max(...visible.map((bar) => bar.high));
  const pad = (high - low || 1) * 0.08;
  const min = low - pad;
  const max = high + pad;
  const height = 112;
  const plotTop = 7;
  const plotHeight = 98;
  const step = 248 / visible.length;
  const y = (price: number) => plotTop + ((max - price) / (max - min || 1)) * plotHeight;
  return (
    <svg className="ma-mini-candles" viewBox={`0 0 256 ${height}`} preserveAspectRatio="none" role="img" aria-label={`نمودار کندل ${label}`}>
      {[0.2, 0.4, 0.6, 0.8].map((ratio) => (
        <line key={ratio} x1="0" x2="256" y1={plotTop + plotHeight * ratio} y2={plotTop + plotHeight * ratio} className="ma-chart-gridline" />
      ))}
      {visible.map((bar, index) => {
        const x = 4 + index * step + step / 2;
        const up = bar.close >= bar.open;
        const top = y(Math.max(bar.open, bar.close));
        const bottom = y(Math.min(bar.open, bar.close));
        const bodyHeight = Math.max(2, bottom - top);
        return (
          <g key={`${bar.time}-${index}`} className={up ? "is-up" : "is-down"}>
            <title>{`${new Date(bar.time).toISOString().replace("T", " ").slice(0, 16)} UTC · O ${bar.open.toFixed(2)} · H ${bar.high.toFixed(2)} · L ${bar.low.toFixed(2)} · C ${bar.close.toFixed(2)}`}</title>
            <line x1={x} x2={x} y1={y(bar.high)} y2={y(bar.low)} className="ma-candle-wick" />
            <rect x={x - Math.max(1.5, step * 0.29)} y={top} width={Math.max(3, step * 0.58)} height={bodyHeight} rx=".7" className="ma-candle-body" />
          </g>
        );
      })}
    </svg>
  );
}

export function Donut({ value, size = 74, color = "#10B981", label }: { value: number | null; size?: number; color?: string; label?: string }) {
  if (value === null) return <div className="ma-donut-empty">—</div>;
  const radius = size * 0.37;
  const circumference = 2 * Math.PI * radius;
  const safe = Math.max(0, Math.min(100, value));
  return (
    <div className="ma-donut-wrap" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(safe)} percent ${label ?? "value"}`}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(76,103,160,.22)" strokeWidth={size * 0.115} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={size * 0.115}
          strokeDasharray={`${(circumference * safe) / 100} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          strokeLinecap="round"
        />
      </svg>
      <strong>{Math.round(safe)}%</strong>
    </div>
  );
}

export function HalfGauge({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <div className="ma-gauge-empty">داده احساسات بازار در دسترس نیست</div>;
  const safe = Math.max(0, Math.min(100, value));
  const radius = 55;
  const circumference = Math.PI * radius;
  const progress = (circumference * safe) / 100;
  return (
    <div className="ma-half-gauge">
      <svg viewBox="0 0 140 82" role="img" aria-label={`${label} ${safe} percent`}>
        <defs>
          <linearGradient id="ma-gauge-gradient" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#10B981" />
            <stop offset="68%" stopColor="#22D3EE" />
            <stop offset="86%" stopColor="#F5C451" />
            <stop offset="100%" stopColor="#F43F5E" />
          </linearGradient>
        </defs>
        <path d="M15 70 A55 55 0 0 1 125 70" fill="none" stroke="rgba(76,103,160,.24)" strokeWidth="13" strokeLinecap="round" />
        <path
          d="M15 70 A55 55 0 0 1 125 70"
          fill="none"
          stroke="url(#ma-gauge-gradient)"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={`${progress} ${circumference}`}
        />
      </svg>
      <strong>{Math.round(safe)}%</strong>
      <span>{label}</span>
    </div>
  );
}

export function CardHeader({
  title,
  action,
  onAction,
  icon,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  icon?: MaIconName;
}) {
  return (
    <div className="ma-card-header">
      <h2>
        {icon ? (
          <span className="ma-card-icon">
            <MaIcon name={icon} size={14} />
          </span>
        ) : null}
        {title}
      </h2>
      {action ? (
        <button type="button" onClick={onAction}>
          {action} <span>←</span>
        </button>
      ) : null}
    </div>
  );
}
