import type { SVGProps } from "react";

export type TerminalIconName =
  | "dashboard" | "activity" | "chart" | "analytics" | "ict" | "price" | "volume" | "profile"
  | "flow" | "footprint" | "heatmap" | "news" | "calendar" | "sentiment" | "strategy"
  | "signals" | "brain" | "backtest" | "optimize" | "paper" | "terminal" | "journal"
  | "risk" | "settings" | "search" | "bell" | "sun" | "moon" | "refresh" | "chevron"
  | "shield" | "database" | "clock" | "external" | "arrow-up" | "arrow-down" | "minus" | "layers" | "power"
  | "crosshair" | "trendline" | "channels" | "pitchfork" | "rectangle" | "measure" | "text" | "plus-circle"
  | "ruler" | "zoom-in" | "zoom-out" | "star" | "magnet" | "undo" | "redo" | "pencil" | "pen" | "wave"
  | "check" | "close" | "download" | "save" | "trend" | "alert"
  | "eye" | "lock" | "trash" | "hline"
  | "polyline" | "brush" | "lasso" | "layout" | "maximize" | "chevron-down" | "target"
  | "camera" | "compare" | "fib" | "long-pos" | "short-pos" | "sliders";

const paths: Record<TerminalIconName, string> = {
  dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  activity: "M3 12h4l3-7 4 14 3-7h4",
  chart: "M3 3v18h18 M7 14l4-4 4 3 6-8",
  analytics: "M4 19V5 M4 19h17 M8 16l3-5 3 2 5-7",
  ict: "M12 3v18 M3 12h18 M5 5l14 14 M19 5 5 19",
  price: "M4 18 9 13l3 3 8-9 M15 7h5v5",
  volume: "M4 20V9h3v11z M10 20V4h3v16z M16 20v-8h3v8z",
  profile: "M4 5h16 M4 9h12 M4 13h16 M4 17h10 M4 21h7",
  flow: "M4 7h11l-3-3 M20 17H9l3 3 M15 7l5 10",
  footprint: "M5 4h14v16H5z M8 8h3m2 0h3M8 12h3m2 0h3M8 16h3m2 0h3",
  heatmap: "M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z",
  news: "M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5",
  calendar: "M4 5h16v16H4z M8 3v4m8-4v4M4 10h16",
  sentiment: "M12 3v18 M3 12h18 M7 8c2-3 8-3 10 0M7 16c2 3 8 3 10 0",
  strategy: "M4 5h16M4 12h10M4 19h16M17 9l3 3-3 3",
  signals: "M4 18 9 13l3 3 8-9 M15 7h5v5",
  brain: "M9 4a3 3 0 0 0-5 2 4 4 0 0 0 0 7 4 4 0 0 0 5 6m6-15a3 3 0 0 1 5 2 4 4 0 0 1 0 7 4 4 0 0 1-5 6M9 4v16m6-16v16M9 9h6m-6 6h6",
  backtest: "M4 19V5 M4 19h17 M8 16l3-5 3 2 5-7",
  optimize: "M4 6h16 M4 12h16 M4 18h16 M8 3v6m8 0v6m-4 0v6",
  paper: "M4 4h16v16H4z M8 8h8M8 12h8M8 16h4",
  terminal: "M4 4h16v6H4z M4 14h16v6H4z M8 7h.01M8 17h.01M12 7h4M12 17h4",
  journal: "M6 3h12v18H6z M9 7h6M9 11h6M9 15h4",
  risk: "M12 3 21 20H3L12 3z M12 9v5m0 3h.01",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.8 1.8 0 0 0-1.9.1l-.2.1h-3.6l-.1-.2a1.8 1.8 0 0 0-1.6-1l-.3.1-3.1-1.8.1-.2a1.7 1.7 0 0 0-.1-1.9l-.1-.2v-3.6l.2-.1a1.8 1.8 0 0 0 1-1.6l-.1-.3 1.8-3.1.2.1a1.7 1.7 0 0 0 1.9-.1l.2-.1h3.6l.1.2a1.8 1.8 0 0 0 1.6 1l.3-.1 3.1 1.8-.1.2a1.7 1.7 0 0 0 .1 1.9l.1.2v3.6z",
  search: "m20 20-4.3-4.3M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z",
  bell: "M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  sun: "M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
  moon: "M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5z",
  refresh: "M20 7v5h-5 M4 17v-5h5 M5.5 9a7 7 0 0 1 11.6-2L20 12 M4 12l2.9 5A7 7 0 0 0 18.5 15",
  chevron: "m9 18 6-6-6-6",
  shield: "M12 3 20 6v5c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6z M9 12l2 2 4-5",
  database: "M12 3c5 0 9 1.3 9 3s-4 3-9 3-9-1.3-9-3 4-3 9-3z M3 6v12c0 1.7 4 3 9 3s9-1.3 9-3V6 M3 12c0 1.7 4 3 9 3s9-1.3 9-3",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
  external: "M14 4h6v6m-1-5-9 9 M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6",
  "arrow-up": "M12 19V5m-6 6 6-6 6 6",
  "arrow-down": "M12 5v14m-6-6 6 6 6-6",
  minus: "M5 12h14",
  layers: "m12 3 9 5-9 5-9-5 9-5z M3 12l9 5 9-5M3 16l9 5 9-5",
  power: "M12 2v10 M5.2 5.2a9.5 9.5 0 1 0 13.6 0",
  crosshair: "M12 2v20M2 12h20M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  trendline: "M4 19 19 4M11 4h8v8",
  channels: "m3 17 6-10 6 10 6-10M3 21l6-10 6 10 6-10",
  pitchfork: "M12 3v18M4 8l8 4 8-4M4 8v8m16-8v8",
  rectangle: "M4 5h16v14H4zM4 9h4M16 5v4",
  measure: "M4 18 18 4M6 13l5 5M9 10l3 3M12 7l3 3M15 4l5 5",
  text: "M4 5h16M12 5v14M8 19h8",
  "plus-circle": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8v8M8 12h8",
  ruler: "M3 17 17 3l4 4L7 21zM8 12l2 2m2-6 2 2m2-6 2 2",
  "zoom-in": "M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM16 16l5 5M10.5 7v7m-3.5-3.5h7",
  "zoom-out": "M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM16 16l5 5M7 10.5h7",
  star: "m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  lock: "M6 11h12v9H6zM8 11V7a4 4 0 0 1 8 0v4",
  trash: "M4 6h16M9 6V4h6v2M7 6v14h10V6",
  hline: "M3 12h18M12 12m-2.2 0a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0",
  magnet: "M6 4v8a6 6 0 0 0 12 0V4M6 8h5m2 0h5M6 4h5v7H6zM13 4h5v7h-5z",
  undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-2",
  redo: "m15 14 5-5-5-5m5 5H10a6 6 0 0 0 0 12h2",
  pencil: "m4 20 4-.8L19 8l-3-3L5 16zM14 7l3 3",
  pen: "m4 20 4-.8L19 8l-3-3L5 16zM16 5l3 3M4 20l-1 1",
  wave: "M2 12c3-9 5-9 8 0s5 9 8 0 5-9 8 0",
  polyline: "m3 17 5-10 5 6 8-9M16 4h5v5",
  brush: "m4 16 9-12 4 3-9 12H4zM3 19c3-2 5 0 5 2H3zM13 5l4 3",
  lasso: "M4 11c0-4 4-7 9-7s8 3 8 7-4 7-9 7H8l-3 3v-5c-1-1-1-3-1-5z",
  layout: "M3 3h18v18H3zM3 9h18M9 9v12",
  maximize: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",
  "chevron-down": "m6 9 6 6 6-6",
  check: "m5 12 4 4L19 6",
  close: "M18 6 6 18M6 6l12 12",
  download: "M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2",
  save: "M5 3h12l4 4v14H3V3h2Zm2 0v6h9V3M7 21v-8h10v8",
  trend: "M3 17 9 11l4 4 8-9M15 6h6v6",
  alert: "M12 3 2 21h20L12 3Zm0 6v5m0 3h.01",
  target: "M12 3v3m0 12v3M3 12h3m12 0h3M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  camera: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  compare: "M3 17l5-5 4 4 9-9 M3 10l5 4 4-6 9 6",
  fib: "M3 6h18 M3 10.5h18 M3 15h18 M3 19h18 M5 19L19 6",
  "long-pos": "M4 13h16 M7 17V7m0 0-2.5 2.5M7 7l2.5 2.5 M13 6h6v7h-6z M13 13h6v5h-6z",
  "short-pos": "M4 11h16 M7 7v10m0 0-2.5-2.5M7 17l2.5-2.5 M13 6h6v5h-6z M13 11h6v7h-6z",
  sliders: "M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-4h4m4 6h4",
};

export function TerminalIcon({ name, size = 16, ...props }: SVGProps<SVGSVGElement> & { name: TerminalIconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d={paths[name]} />
    </svg>
  );
}
