"use client";

import { useId, useMemo, useState, type PointerEvent, type WheelEvent } from "react";
import type { Dataset, MarketBar } from "@/lib/types";
import {
  buildDailyProfileHistory,
  buildTPOProfile,
  buildVolumeProfile,
  compareVolumeProfiles,
  normalizeVolumeBars,
  type BuildProfileOptions,
  type VolumeProfileResult,
  type VolumeProfileType,
} from "@/lib/volume-profile-engine";

type Props = {
  datasets: Dataset[];
  dataset: Dataset | null;
  bars: MarketBar[];
  volumeSource: "real_volume" | "tick_volume" | null;
  isLoadingBars: boolean;
  isReadOnly: boolean;
  onSelectDataset: (id: string) => void;
  onSelectTimeframe: (timeframe: string) => void;
};

type PageTab = "overview" | "distribution" | "profiles" | "levels" | "history" | "comparison" | "settings";
type ConfigTab = "tools" | "settings" | "profiles";
type Session = "asia" | "london" | "new-york";
type ColorPalette = "classic" | "spectrum" | "violet";
type ChartToolMode = "crosshair" | "pan";

type ProfileFlags = {
  poc: boolean;
  vah: boolean;
  val: boolean;
  hvn: boolean;
  lvn: boolean;
  developingPoc: boolean;
  developingValueArea: boolean;
  showValueArea: boolean;
};

const NAV_ITEMS: Array<{ id: PageTab; label: string; short: string }> = [
  { id: "overview", label: "نمای کلی", short: "کلی" },
  { id: "distribution", label: "توزیع حجم", short: "توزیع" },
  { id: "profiles", label: "پروفایل‌های چندگانه", short: "چندگانه" },
  { id: "levels", label: "مناطق کلیدی", short: "سطوح" },
  { id: "history", label: "تحلیل تاریخی", short: "تاریخی" },
  { id: "comparison", label: "مقایسه پروفایل‌ها", short: "مقایسه" },
  { id: "settings", label: "تنظیمات", short: "تنظیمات" },
];

const PROFILE_TYPES: Array<{ value: VolumeProfileType; label: string; description: string }> = [
  { value: "session", label: "پروفایل سشن", description: "حجم جلسه معاملاتی جاری بر اساس ساعت UTC" },
  { value: "daily", label: "روزانه", description: "پروفایل آخرین روز موجود در Dataset" },
  { value: "weekly", label: "هفتگی", description: "پروفایل آخرین هفته موجود در Dataset" },
  { value: "monthly", label: "ماهانه", description: "پروفایل آخرین ماه موجود در Dataset" },
  { value: "fixed_range", label: "بازه ثابت", description: "محدوده زمانی انتخاب‌شده توسط کاربر" },
  { value: "visible_range", label: "محدوده قابل مشاهده", description: "پروفایل فقط برای کندل‌های داخل نمای فعلی" },
  { value: "composite", label: "ترکیبی", description: "تجمیع تمام بازه انتخاب‌شده" },
  { value: "anchored", label: "لنگر‌شده", description: "از زمان لنگر تا آخرین کندل" },
];

const SESSIONS: Array<{ id: Session; label: string; time: string; color: string }> = [
  { id: "asia", label: "آسیا", time: "۰۰:۰۰ تا ۰۹:۰۰ UTC", color: "#A78BFA" },
  { id: "london", label: "لندن", time: "۰۸:۰۰ تا ۱۷:۰۰ UTC", color: "#22D3EE" },
  { id: "new-york", label: "نیویورک", time: "۱۳:۰۰ تا ۲۲:۰۰ UTC", color: "#F59E0B" },
];

const fmt = (value: number | null | undefined, digits = 2) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

const fmtFa = (value: number | null | undefined, digits = 0) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat("fa-IR", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

const compact = (value: number | null | undefined) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value);

const percent = (value: number | null | undefined, digits = 1) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)}٪`;

function VpIcon({
  name,
  size = 17,
}: {
  name:
    | "chart"
    | "layers"
    | "settings"
    | "database"
    | "clock"
    | "refresh"
    | "chevron"
    | "filter"
    | "target"
    | "activity"
    | "download"
    | "calendar"
    | "info"
    | "expand"
    | "check"
    | "alert"
    | "crosshair"
    | "hand"
    | "zoomIn"
    | "zoomOut"
    | "tag"
    | "bars";
  size?: number;
}) {
  const paths: Record<typeof name, string> = {
    chart: "M3 3v18h18M6 15l4-5 4 3 6-8",
    layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
    settings:
      "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm7.4 4a7.7 7.7 0 0 0-.1-1.5l1.5-1.2-1.5-2.6-1.9.7a7.3 7.3 0 0 0-2.6-1.5L14.5 4h-3l-.3 1.9a7.3 7.3 0 0 0-2.6 1.5l-1.9-.7-1.5 2.6 1.5 1.2a7.7 7.7 0 0 0 0 3l-1.5 1.2 1.5 2.6 1.9-.7a7.3 7.3 0 0 0 2.6 1.5l.3 1.9h3l.3-1.9a7.3 7.3 0 0 0 2.6-1.5l1.9.7 1.5-2.6-1.5-1.2a7.7 7.7 0 0 0 .1-1.5Z",
    database: "M12 3c5 0 9 1.3 9 3s-4 3-9 3-9-1.3-9-3 4-3 9-3Zm-9 3v12c0 1.7 4 3 9 3s9-1.3 9-3V6M3 12c0 1.7 4 3 9 3s9-1.3 9-3",
    clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2",
    refresh: "M20 7v5h-5M4 17v-5h5M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5A7 7 0 0 0 18.5 15",
    chevron: "m9 18 6-6-6-6",
    filter: "M4 6h16M7 12h10m-7 6h4",
    target: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-5a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-5h.01",
    activity: "M3 12h4l3-8 4 16 3-8h4",
    download: "M12 4v12m-5-5 5 5 5-5M4 20h16",
    calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
    info: "M12 11v6m0-10h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    expand: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",
    check: "m5 12 4 4L19 6",
    alert: "M12 3 2 21h20L12 3Zm0 6v5m0 3h.01",
    crosshair: "M12 3v4m0 10v4M3 12h4m10 0h4M12 12h.01",
    hand: "M18 11V6a2 2 0 0 0-4 0v4m0-5a2 2 0 0 0-4 0v6m0-4a2 2 0 0 0-4 0v7a6 6 0 0 0 12 0v-5a2 2 0 0 0-2-2Z",
    zoomIn: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35M11 8v6M8 11h6",
    zoomOut: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35M8 11h6",
    tag: "M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82ZM7 7h.01",
    bars: "M5 20v-7m5 7V7m5 13v-10m5 10V4",
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

function CardTitle({ title, detail, action }: { title: string; detail?: string; action?: string }) {
  return (
    <div className="vp-card-title">
      <div>
        <h3>{title}</h3>
        {detail ? <small>{detail}</small> : null}
      </div>
      {action ? <span>{action}</span> : null}
    </div>
  );
}

function Toggle({ checked, onChange, label, disabled = false }: { checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <div className={`vp-toggle-row${disabled ? " is-disabled" : ""}`}>
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={`vp-switch${checked ? " is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <i />
      </button>
    </div>
  );
}

function MiniSparkline({ values, color = "#22D3EE" }: { values: number[]; color?: string }) {
  const uid = useId().replace(/:/g, "");
  if (values.length < 2) return <div className="vp-sparkline-empty" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 100;
    const y = 30 - ((value - min) / span) * 23;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const points = coords.join(" ");
  return (
    <svg className="vp-sparkline" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`vp-spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.42" />
          <stop offset="1" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={`0,34 ${points} 100,34`} fill={`url(#vp-spark-${uid})`} />
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.9" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CircularMetric({ value, label, strengthLabel }: { value: number; label: string; strengthLabel: string }) {
  const uid = useId().replace(/:/g, "");
  const clamped = Math.max(0, Math.min(100, value));
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 260 / 360;
  const arcLength = circumference * arcFraction;
  const activeLength = arcLength * (clamped / 100);

  return (
    <div className="vp-circular-metric">
      <div className="vp-gauge-wrap">
        <svg viewBox="0 0 120 104" aria-hidden="true">
          <defs>
            <linearGradient id={`vp-arc-${uid}`} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#2878FF" />
              <stop offset="0.52" stopColor="#14E5C0" />
              <stop offset="1" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
          <circle
            cx="60"
            cy="58"
            r={radius}
            fill="none"
            stroke="rgba(99, 122, 205, 0.20)"
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${circumference}`}
            transform="rotate(140 60 58)"
          />
          <circle
            cx="60"
            cy="58"
            r={radius}
            fill="none"
            stroke={`url(#vp-arc-${uid})`}
            strokeWidth="9.5"
            strokeLinecap="round"
            strokeDasharray={`${activeLength} ${circumference}`}
            transform="rotate(140 60 58)"
            className="vp-gauge-active"
          />
        </svg>
        <div className="vp-gauge-center">
          <strong>{fmtFa(clamped, 0)}٪</strong>
          <small>{strengthLabel}</small>
        </div>
      </div>
      <span className="vp-gauge-caption">{label}</span>
    </div>
  );
}

function MiniAreaChart({ values, color = "#22D3EE" }: { values: number[]; color?: string }) {
  const uid = useId().replace(/:/g, "");
  if (values.length < 2) return <div className="vp-chart-empty">داده تاریخی کافی نیست</div>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = values.map((value, index) => `${((index / (values.length - 1)) * 100).toFixed(2)},${(86 - ((value - min) / span) * 68).toFixed(2)}`);
  const points = coords.join(" ");
  return (
    <svg className="vp-mini-area" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="نمودار تغییرات پروفایل">
      <defs>
        <linearGradient id={`vp-area-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity=".38" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" x2="100" y1="22" y2="22" stroke="rgba(125,148,225,0.16)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      <line x1="0" x2="100" y1="54" y2="54" stroke="rgba(125,148,225,0.16)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      <line x1="0" x2="100" y1="86" y2="86" stroke="rgba(125,148,225,0.2)" vectorEffect="non-scaling-stroke" />
      <polygon points={`0,94 ${points} 100,94`} fill={`url(#vp-area-${uid})`} />
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function getSpectrumBinColor(ratio: number, inValue: boolean): string {
  if (ratio > 0.78) return "#FF5E7E";
  if (ratio > 0.56) return "#FFB547";
  if (ratio > 0.36) return "#14D5C0";
  if (inValue) return "#38BDF8";
  return "#4F46E5";
}

function VolumeProfileChart({
  bars,
  profile,
  flags,
  profileWidth,
  histogramOpacity,
  showProfile,
  showVolumeLabels,
  colorPalette,
  currentPrice,
  symbol,
  timeframe,
  onToggleFlag,
  onToggleLabels,
  onVisibleRangeChange,
  onResetView,
}: {
  bars: MarketBar[];
  profile: VolumeProfileResult;
  flags: ProfileFlags;
  profileWidth: number;
  histogramOpacity: number;
  showProfile: boolean;
  showVolumeLabels: boolean;
  colorPalette: ColorPalette;
  currentPrice: number | null;
  symbol: string;
  timeframe: string;
  onToggleFlag: (key: keyof ProfileFlags, value: boolean) => void;
  onToggleLabels: (value: boolean) => void;
  onVisibleRangeChange: (start: number, end: number) => void;
  onResetView: () => void;
}) {
  const initialCount = Math.min(120, bars.length);
  const initialStart = Math.max(0, bars.length - initialCount);
  const [visibleCount, setVisibleCount] = useState(initialCount);
  const [visibleStart, setVisibleStart] = useState(initialStart);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hoverProfileIndex, setHoverProfileIndex] = useState<number | null>(null);
  const [hoverPriceY, setHoverPriceY] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ x: number; start: number } | null>(null);
  const [toolMode, setToolMode] = useState<ChartToolMode>("crosshair");

  const visibleBars = bars.slice(visibleStart, visibleStart + visibleCount);
  const hasDevelopingBar = visibleBars[visibleBars.length - 1]?.is_closed === false;
  const uid = useId().replace(/:/g, "");

  const priceMin = visibleBars.length ? Math.min(...visibleBars.map((bar) => Number(bar.low))) : 0;
  const priceMax = visibleBars.length ? Math.max(...visibleBars.map((bar) => Number(bar.high))) : 1;
  const padding = Math.max((priceMax - priceMin) * 0.09, Math.abs(priceMax) * 0.00012, 0.01);
  const min = priceMin - padding;
  const max = priceMax + padding;
  const span = max - min || 1;
  const plot = { left: 22, right: 775, top: 24, bottom: 312 };
  const histogram = { left: 792, right: 952 };
  const yFor = (price: number) => plot.bottom - ((price - min) / span) * (plot.bottom - plot.top);
  const candleWidth = Math.max(2.6, Math.min(8.5, ((plot.right - plot.left) / Math.max(1, visibleBars.length)) * 0.64));
  const hoverBar = hoverIndex === null ? null : visibleBars[hoverIndex] ?? null;
  const displayBar = hoverBar ?? visibleBars[visibleBars.length - 1] ?? null;
  const displayDelta = displayBar ? Number(displayBar.close) - Number(displayBar.open) : 0;
  const displayDeltaPct = displayBar && Number(displayBar.open) > 0 ? (displayDelta / Number(displayBar.open)) * 100 : 0;

  const maxProfileVolume = Math.max(1, ...profile.bins.map((bin) => bin.volume));
  const visibleProfileBins = showProfile ? profile.bins.filter((bin) => bin.price >= min && bin.price <= max) : [];
  const hoverProfileBin = hoverProfileIndex === null ? null : visibleProfileBins[hoverProfileIndex] ?? null;
  const maxVolume = Math.max(
    1,
    ...visibleBars.map((bar) =>
      profile.source === "real_volume" ? Number(bar.real_volume ?? 0) : profile.source === "tick_volume" ? Number(bar.tick_volume ?? 0) : 0,
    ),
  );
  const profileBarHeight = profile.rowStep ? Math.max(2.4, Math.min(9.5, (profile.rowStep / span) * (plot.bottom - plot.top) * 0.88)) : 4.5;

  const applyZoom = (factor: number) => {
    const next = Math.max(24, Math.min(Math.max(24, bars.length), Math.round(visibleCount * factor)));
    const center = visibleStart + visibleCount / 2;
    const nextStart = Math.max(0, Math.min(bars.length - next, Math.round(center - next / 2)));
    setVisibleCount(next);
    setVisibleStart(nextStart);
    onVisibleRangeChange(nextStart, nextStart + next);
    setHoverIndex(null);
  };

  const handleWheel = (event: WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    applyZoom(event.deltaY < 0 ? 0.82 : 1.22);
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    (event.currentTarget as SVGSVGElement).setPointerCapture(event.pointerId);
    setDrag({ x: event.clientX, start: visibleStart });
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const localX = ((event.clientX - rect.left) / rect.width) * 1050;
    const localY = ((event.clientY - rect.top) / rect.height) * 390;

    if (drag) {
      const delta = event.clientX - drag.x;
      const deltaBars = Math.round((delta / rect.width) * visibleCount * -1);
      const next = Math.max(0, Math.min(bars.length - visibleCount, drag.start + deltaBars));
      if (next !== visibleStart) {
        setVisibleStart(next);
        onVisibleRangeChange(next, next + visibleCount);
      }
      return;
    }

    setHoverPriceY(localY >= plot.top && localY <= plot.bottom ? localY : null);

    if (localX >= histogram.left && localX <= histogram.right && showProfile) {
      const priceAtPointer = max - ((localY - plot.top) / (plot.bottom - plot.top)) * span;
      let closest = -1;
      let distance = Number.POSITIVE_INFINITY;
      visibleProfileBins.forEach((bin, index) => {
        const candidate = Math.abs(bin.price - priceAtPointer);
        if (candidate < distance) {
          distance = candidate;
          closest = index;
        }
      });
      setHoverProfileIndex(closest >= 0 ? closest : null);
      setHoverIndex(null);
      return;
    }

    if (localX < plot.left || localX > plot.right || !visibleBars.length) {
      setHoverIndex(null);
      setHoverProfileIndex(null);
      return;
    }
    const index = Math.min(visibleBars.length - 1, Math.max(0, Math.floor(((localX - plot.left) / (plot.right - plot.left)) * visibleBars.length)));
    setHoverIndex(index);
    setHoverProfileIndex(null);
  };

  const handlePointerUp = () => setDrag(null);
  const handlePointerLeave = () => {
    setHoverIndex(null);
    setHoverProfileIndex(null);
    setHoverPriceY(null);
  };

  const resetView = () => {
    const count = Math.min(120, bars.length);
    const start = Math.max(0, bars.length - count);
    setVisibleCount(count);
    setVisibleStart(start);
    onVisibleRangeChange(start, start + count);
    setHoverIndex(null);
    onResetView();
  };

  const hoverPrice = hoverPriceY !== null ? max - ((hoverPriceY - plot.top) / (plot.bottom - plot.top)) * span : null;

  return (
    <div className="vp-chart-frame">
      <aside className="vp-chart-tool-dock" aria-label="ابزارهای نمودار">
        <button
          type="button"
          className={toolMode === "crosshair" ? "is-active" : ""}
          onClick={() => setToolMode("crosshair")}
          title="نشانگر متقاطع"
          aria-label="نشانگر متقاطع"
        >
          <VpIcon name="crosshair" size={16} />
        </button>
        <button
          type="button"
          className={toolMode === "pan" ? "is-active" : ""}
          onClick={() => setToolMode("pan")}
          title="جابه‌جایی نمودار"
          aria-label="جابه‌جایی نمودار"
        >
          <VpIcon name="hand" size={16} />
        </button>
        <i className="vp-dock-divider" />
        <button
          type="button"
          className={flags.showValueArea ? "is-active" : ""}
          onClick={() => onToggleFlag("showValueArea", !flags.showValueArea)}
          title="نمایش ناحیه Value Area"
          aria-label="نمایش ناحیه Value Area"
        >
          <VpIcon name="layers" size={16} />
        </button>
        <button
          type="button"
          className={flags.poc ? "is-active" : ""}
          onClick={() => onToggleFlag("poc", !flags.poc)}
          title="نمایش خط POC"
          aria-label="نمایش خط POC"
        >
          <VpIcon name="target" size={16} />
        </button>
        <button
          type="button"
          className={showVolumeLabels ? "is-active" : ""}
          onClick={() => onToggleLabels(!showVolumeLabels)}
          title="نمایش برچسب‌های قیمت"
          aria-label="نمایش برچسب‌های قیمت"
        >
          <VpIcon name="tag" size={16} />
        </button>
        <i className="vp-dock-divider" />
        <button type="button" onClick={() => applyZoom(0.8)} title="بزرگ‌نمایی" aria-label="بزرگ‌نمایی">
          <VpIcon name="zoomIn" size={16} />
        </button>
        <button type="button" onClick={() => applyZoom(1.25)} title="کوچک‌نمایی" aria-label="کوچک‌نمایی">
          <VpIcon name="zoomOut" size={16} />
        </button>
        <button type="button" onClick={resetView} title="بازنشانی نما" aria-label="بازنشانی نما">
          <VpIcon name="refresh" size={15} />
        </button>
      </aside>

      <section className="vp-chart-card vp-glass-card" aria-label="نمودار اصلی و پروفایل حجم">
        <div className="vp-chart-head">
          <div className="vp-chart-instrument">
            <strong>
              {symbol} · {timeframe} · {profile.marketType === "futures" ? "Futures" : "FX Spot"}
            </strong>
            {displayBar ? (
              <div className="vp-hover-ohlc">
                <span>
                  O: <b>{fmt(Number(displayBar.open))}</b>
                </span>
                <span>
                  H: <b>{fmt(Number(displayBar.high))}</b>
                </span>
                <span>
                  L: <b>{fmt(Number(displayBar.low))}</b>
                </span>
                <span>
                  C: <b>{fmt(Number(displayBar.close))}</b>
                </span>
                <em className={displayDelta >= 0 ? "is-up" : "is-down"}>
                  {displayDelta >= 0 ? "+" : "−"}
                  {fmt(Math.abs(displayDelta))} ({displayDelta >= 0 ? "+" : "−"}
                  {Math.abs(displayDeltaPct).toFixed(2)}%)
                </em>
              </div>
            ) : null}
          </div>
          <div className="vp-chart-head-meta">
            <span className="vp-chart-provenance">{showProfile ? profile.sourceLabel : "پروفایل غیرفعال"}</span>
            <button type="button" className="vp-icon-button" onClick={resetView} title="بازنشانی نمای نمودار" aria-label="بازنشانی نمای نمودار">
              <VpIcon name="refresh" size={14} />
            </button>
          </div>
        </div>

        {!visibleBars.length ? (
          <div className="vp-chart-empty-state">
            <VpIcon name="chart" size={30} />
            <strong>داده‌ای برای رسم نمودار وجود ندارد</strong>
            <span>یک Dataset معتبر انتخاب کنید.</span>
          </div>
        ) : (
          <div className={`vp-chart-svg-wrap${toolMode === "pan" ? " is-pan" : ""}`}>
            <svg
              viewBox="0 0 1050 390"
              preserveAspectRatio="xMidYMid meet"
              className="vp-chart-svg"
              role="img"
              aria-label="نمودار کندلی قیمت به همراه توزیع حجم بر اساس قیمت"
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={handlePointerLeave}
            >
              <defs>
                <linearGradient id={`vp-hist-classic-${uid}`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor="#2A4BD7" stopOpacity=".58" />
                  <stop offset=".62" stopColor="#268CFF" stopOpacity=".92" />
                  <stop offset="1" stopColor="#4BE1FF" stopOpacity=".96" />
                </linearGradient>
                <linearGradient id={`vp-hist-violet-${uid}`} x1="0" x2="1" y1="0" y2="0">
                  <stop offset="0" stopColor="#5B21B6" stopOpacity=".58" />
                  <stop offset=".65" stopColor="#8B5CF6" stopOpacity=".92" />
                  <stop offset="1" stopColor="#38BDF8" stopOpacity=".96" />
                </linearGradient>
                <linearGradient id={`vp-value-area-${uid}`} x1="0" x2="1">
                  <stop offset="0" stopColor="#6D28D9" stopOpacity=".06" />
                  <stop offset=".45" stopColor="#7C3AED" stopOpacity=".19" />
                  <stop offset="1" stopColor="#4F46E5" stopOpacity=".28" />
                </linearGradient>
                <clipPath id={`vp-plot-clip-${uid}`}>
                  <rect x={plot.left} y={plot.top} width={plot.right - plot.left} height={plot.bottom - plot.top} />
                </clipPath>
                <clipPath id={`vp-volume-clip-${uid}`}>
                  <rect x={plot.left} y={plot.bottom + 4} width={plot.right - plot.left} height="45" />
                </clipPath>
              </defs>

              {Array.from({ length: 7 }, (_, index) => {
                const y = plot.top + (index / 6) * (plot.bottom - plot.top);
                const price = max - (index / 6) * span;
                return (
                  <g key={`grid-${index}`}>
                    <line x1={plot.left} x2={histogram.right} y1={y} y2={y} stroke="rgba(96, 140, 224, 0.14)" strokeDasharray="3 4" />
                    <text x="1040" y={y + 3.5} textAnchor="end" className="vp-axis-label">
                      {fmt(price)}
                    </text>
                  </g>
                );
              })}

              {Array.from({ length: 9 }, (_, index) => {
                const x = plot.left + (index / 8) * (plot.right - plot.left);
                return <line key={`vgrid-${index}`} x1={x} x2={x} y1={plot.top} y2={plot.bottom} stroke="rgba(96, 140, 224, 0.09)" strokeDasharray="3 5" />;
              })}

              {showProfile && flags.showValueArea && profile.valueArea && profile.valueArea.high >= min && profile.valueArea.low <= max ? (
                <rect
                  x={plot.left}
                  y={Math.max(plot.top, yFor(profile.valueArea.high))}
                  width={histogram.right - plot.left}
                  height={Math.max(0, Math.min(plot.bottom, yFor(profile.valueArea.low)) - Math.max(plot.top, yFor(profile.valueArea.high)))}
                  fill={`url(#vp-value-area-${uid})`}
                />
              ) : null}

              <g clipPath={`url(#vp-plot-clip-${uid})`}>
                {visibleBars.map((bar, index) => {
                  const high = Number(bar.high);
                  const low = Number(bar.low);
                  const open = Number(bar.open);
                  const close = Number(bar.close);
                  const x = plot.left + ((index + 0.5) / visibleBars.length) * (plot.right - plot.left);
                  const up = close >= open;
                  const color = up ? "#00D8A4" : "#FF4C6A";
                  const bodyTop = yFor(Math.max(open, close));
                  const bodyBottom = yFor(Math.min(open, close));
                  return (
                    <g key={`${bar.timestamp_utc}-${index}`}>
                      <line x1={x} x2={x} y1={yFor(high)} y2={yFor(low)} stroke={color} strokeWidth="1.2" />
                      <rect x={x - candleWidth / 2} y={bodyTop} width={candleWidth} height={Math.max(1.8, bodyBottom - bodyTop)} fill={color} rx="0.8" />
                    </g>
                  );
                })}
              </g>

              <g clipPath={`url(#vp-volume-clip-${uid})`}>
                {visibleBars.map((bar, index) => {
                  const close = Number(bar.close);
                  const open = Number(bar.open);
                  const up = close >= open;
                  const x = plot.left + ((index + 0.5) / visibleBars.length) * (plot.right - plot.left);
                  const volume = profile.source === "real_volume" ? Number(bar.real_volume ?? 0) : profile.source === "tick_volume" ? Number(bar.tick_volume ?? 0) : 0;
                  const volumeHeight = Math.max(1.5, (volume / maxVolume) * 42);
                  return (
                    <rect
                      key={`volume-${bar.timestamp_utc}-${index}`}
                      x={x - candleWidth / 2}
                      y={plot.bottom + 5 + (42 - volumeHeight)}
                      width={candleWidth}
                      height={volumeHeight}
                      fill={up ? "rgba(0, 216, 164, 0.72)" : "rgba(255, 76, 106, 0.72)"}
                      rx="0.6"
                    />
                  );
                })}
              </g>

              {visibleProfileBins.map((bin) => {
                const ratio = bin.volume / maxProfileVolume;
                const width = ratio * (histogram.right - histogram.left - 6);
                const y = yFor(bin.price);
                const isPoc = profile.poc !== null && Math.abs(bin.price - profile.poc) <= (profile.rowStep ?? 0) / 2;
                const inValue = profile.valueArea ? bin.price >= profile.valueArea.low && bin.price <= profile.valueArea.high : false;
                const scaledWidth = width * Math.max(0.55, Math.min(1.4, profileWidth / 100));
                const fill = isPoc
                  ? "#FFB547"
                  : colorPalette === "spectrum"
                    ? getSpectrumBinColor(ratio, inValue)
                    : colorPalette === "violet"
                      ? inValue
                        ? `url(#vp-hist-violet-${uid})`
                        : "#3F389C"
                      : inValue
                        ? `url(#vp-hist-classic-${uid})`
                        : "#2E4E9C";
                return (
                  <rect
                    key={`profile-${bin.index}`}
                    x={histogram.right - scaledWidth}
                    y={y - profileBarHeight / 2}
                    width={Math.max(1.5, scaledWidth)}
                    height={profileBarHeight}
                    fill={fill}
                    opacity={(isPoc ? 0.98 : inValue ? 0.88 : 0.48) * (histogramOpacity / 100)}
                    rx="1.1"
                  />
                );
              })}

              <g>
                {showProfile && flags.hvn
                  ? profile.hvn
                      .filter((node) => node.price >= min && node.price <= max)
                      .map((node) => <line key={`hvn-${node.binIndex}`} x1={plot.left} x2={plot.right} y1={yFor(node.price)} y2={yFor(node.price)} stroke="#22D3EE" strokeWidth="1.2" strokeOpacity="0.32" strokeDasharray="2 5" />)
                  : null}
                {showProfile && flags.lvn
                  ? profile.lvn
                      .filter((node) => node.price >= min && node.price <= max)
                      .map((node) => <line key={`lvn-${node.binIndex}`} x1={plot.left} x2={plot.right} y1={yFor(node.price)} y2={yFor(node.price)} stroke="#A855F7" strokeWidth="1.1" strokeOpacity="0.28" strokeDasharray="2 5" />)
                  : null}
                {showProfile && flags.vah && profile.valueArea && profile.valueArea.high >= min && profile.valueArea.high <= max ? (
                  <g>
                    <line x1={plot.left} x2={histogram.right} y1={yFor(profile.valueArea.high)} y2={yFor(profile.valueArea.high)} stroke="#22D3EE" strokeWidth="1.25" strokeDasharray="5 3" />
                    {showVolumeLabels ? (
                      <g>
                        <rect x={histogram.left + 2} y={yFor(profile.valueArea.high) - 8.5} width="46" height="17" rx="4" fill="rgba(8, 122, 165, 0.92)" stroke="#22D3EE" strokeOpacity="0.65" />
                        <text x={histogram.left + 25} y={yFor(profile.valueArea.high) + 3.2} textAnchor="middle" className="vp-level-cyan">
                          VAH
                        </text>
                      </g>
                    ) : null}
                  </g>
                ) : null}
                {showProfile && flags.val && profile.valueArea && profile.valueArea.low >= min && profile.valueArea.low <= max ? (
                  <g>
                    <line x1={plot.left} x2={histogram.right} y1={yFor(profile.valueArea.low)} y2={yFor(profile.valueArea.low)} stroke="#A855F7" strokeWidth="1.25" strokeDasharray="5 3" />
                    {showVolumeLabels ? (
                      <g>
                        <rect x={histogram.left + 2} y={yFor(profile.valueArea.low) - 8.5} width="46" height="17" rx="4" fill="rgba(91, 33, 182, 0.9)" stroke="#A855F7" strokeOpacity="0.65" />
                        <text x={histogram.left + 25} y={yFor(profile.valueArea.low) + 3.2} textAnchor="middle" className="vp-level-purple">
                          VAL
                        </text>
                      </g>
                    ) : null}
                  </g>
                ) : null}
                {showProfile && flags.poc && profile.poc !== null && profile.poc >= min && profile.poc <= max ? (
                  <g>
                    <line x1={plot.left} x2={histogram.right} y1={yFor(profile.poc)} y2={yFor(profile.poc)} stroke="#FFB547" strokeWidth="1.6" />
                    {showVolumeLabels ? (
                      <g>
                        <rect x={histogram.left + 2} y={yFor(profile.poc) - 9.5} width="98" height="19" rx="5" fill="#1D4ED8" stroke="#60A5FA" strokeOpacity=".85" />
                        <text x={histogram.left + 51} y={yFor(profile.poc) + 3.5} textAnchor="middle" className="vp-level-label">
                          POC · {fmt(profile.poc)}
                        </text>
                      </g>
                    ) : null}
                  </g>
                ) : null}
                {showProfile && flags.developingPoc && hasDevelopingBar && profile.poc !== null && profile.poc >= min && profile.poc <= max ? (
                  <line x1={plot.left} x2={histogram.right} y1={yFor(profile.poc)} y2={yFor(profile.poc)} stroke="#F97316" strokeWidth="1.5" strokeDasharray="2 4" />
                ) : null}
                {showProfile && flags.developingValueArea && hasDevelopingBar && profile.valueArea && profile.valueArea.high >= min && profile.valueArea.high <= max ? (
                  <line x1={plot.left} x2={histogram.right} y1={yFor(profile.valueArea.high)} y2={yFor(profile.valueArea.high)} stroke="#F97316" strokeWidth="1.2" strokeDasharray="2 5" />
                ) : null}
                {showProfile && flags.developingValueArea && hasDevelopingBar && profile.valueArea && profile.valueArea.low >= min && profile.valueArea.low <= max ? (
                  <line x1={plot.left} x2={histogram.right} y1={yFor(profile.valueArea.low)} y2={yFor(profile.valueArea.low)} stroke="#F97316" strokeWidth="1.2" strokeDasharray="2 5" />
                ) : null}
                {currentPrice !== null && currentPrice >= min && currentPrice <= max ? (
                  <line x1={plot.left} x2={histogram.right} y1={yFor(currentPrice)} y2={yFor(currentPrice)} stroke="#00D8A4" strokeWidth="1.15" strokeDasharray="3 3" />
                ) : null}
                {hoverIndex !== null ? (
                  <line
                    x1={plot.left + ((hoverIndex + 0.5) / visibleBars.length) * (plot.right - plot.left)}
                    x2={plot.left + ((hoverIndex + 0.5) / visibleBars.length) * (plot.right - plot.left)}
                    y1={plot.top}
                    y2={plot.bottom + 49}
                    stroke="#DCE8FF"
                    strokeOpacity="0.45"
                    strokeDasharray="3 3"
                  />
                ) : null}
                {hoverPriceY !== null ? (
                  <line x1={plot.left} x2={histogram.right} y1={hoverPriceY} y2={hoverPriceY} stroke="#DCE8FF" strokeOpacity="0.32" strokeDasharray="3 3" />
                ) : null}
              </g>

              <line x1={plot.left} x2={histogram.right} y1={plot.bottom + 49} y2={plot.bottom + 49} stroke="rgba(126,151,226,.22)" />
              {visibleBars
                .filter((_, index) => index % Math.max(1, Math.ceil(visibleBars.length / 8)) === 0)
                .map((bar) => {
                  const index = visibleBars.indexOf(bar);
                  const x = plot.left + ((index + 0.5) / visibleBars.length) * (plot.right - plot.left);
                  const date = new Date(bar.timestamp_utc);
                  const label = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "UTC" });
                  return (
                    <text key={`time-${bar.timestamp_utc}`} x={x} y="379" textAnchor="middle" className="vp-axis-label">
                      {label}
                    </text>
                  );
                })}

              {showVolumeLabels && currentPrice !== null && currentPrice >= min && currentPrice <= max ? (
                <g>
                  <rect x="958" y={yFor(currentPrice) - 10} width="84" height="20" rx="5" fill="#00C49A" />
                  <text x="1000" y={yFor(currentPrice) + 3.8} textAnchor="middle" className="vp-price-tag">
                    {fmt(currentPrice)}
                  </text>
                </g>
              ) : null}

              {hoverPrice !== null && hoverPriceY !== null ? (
                <g>
                  <rect x="958" y={hoverPriceY - 9} width="84" height="18" rx="4" fill="#1E3A8A" stroke="#60A5FA" strokeOpacity="0.7" />
                  <text x="1000" y={hoverPriceY + 3.4} textAnchor="middle" className="vp-level-label">
                    {fmt(hoverPrice)}
                  </text>
                </g>
              ) : null}

              <rect x={plot.left} y={plot.top} width={plot.right - plot.left} height={plot.bottom - plot.top} fill="none" stroke="rgba(117,157,234,.22)" />
            </svg>

            <div className="vp-chart-controls">
              <span>برای بزرگ‌نمایی از چرخ ماوس و برای جابه‌جایی از کشیدن نمودار استفاده کنید.</span>
              <div>
                <button type="button" onClick={() => applyZoom(0.8)} aria-label="بزرگ‌نمایی">+</button>
                <button type="button" onClick={() => applyZoom(1.25)} aria-label="کوچک‌نمایی">−</button>
                <button type="button" onClick={resetView}>نمای کامل</button>
              </div>
            </div>

            {hoverProfileBin ? (
              <div className="vp-chart-tooltip">
                <strong>جزئیات حجم در قیمت</strong>
                <span>بازه: {fmt(hoverProfileBin.priceLow)} – {fmt(hoverProfileBin.priceHigh)}</span>
                <span>حجم: {compact(hoverProfileBin.volume)}</span>
                <span>سهم کل: {percent(hoverProfileBin.percentageOfTotal)}</span>
                <span>طبقه‌بندی: {hoverProfileBin.nodeType.toUpperCase()}</span>
              </div>
            ) : hoverBar ? (
              <div className="vp-chart-tooltip">
                <strong>{new Date(hoverBar.timestamp_utc).toLocaleString("fa-IR", { timeZone: "UTC" })}</strong>
                <span>باز: {fmt(Number(hoverBar.open))} · بالا: {fmt(Number(hoverBar.high))}</span>
                <span>پایین: {fmt(Number(hoverBar.low))} · بسته: {fmt(Number(hoverBar.close))}</span>
                <span>
                  حجم:{" "}
                  {compact(
                    profile.source === "real_volume"
                      ? Number(hoverBar.real_volume ?? 0)
                      : profile.source === "tick_volume"
                        ? Number(hoverBar.tick_volume ?? 0)
                        : 0,
                  )}
                </span>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}

function VolumeDistributionBars({ profile }: { profile: VolumeProfileResult }) {
  const bins = [...profile.bins]
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 8)
    .sort((a, b) => a.price - b.price);
  const max = Math.max(1, ...bins.map((bin) => bin.volume));
  const minPrice = bins[0]?.price;
  const maxPrice = bins[bins.length - 1]?.price;
  return (
    <div className="vp-distribution-wrap">
      <div className="vp-distribution-list">
        {bins.map((bin) => (
          <div className="vp-distribution-row" key={bin.index}>
            <span>{fmt(bin.price)}</span>
            <div>
              <i
                style={{
                  width: `${(bin.volume / max) * 100}%`,
                  background:
                    bin.nodeType === "hvn"
                      ? "linear-gradient(90deg, #3B82F6, #22D3EE)"
                      : bin.nodeType === "lvn"
                        ? "linear-gradient(90deg, #6D28D9, #A855F7)"
                        : "linear-gradient(90deg, #4338CA, #38BDF8)",
                }}
              />
            </div>
            <b>{percent(bin.percentageOfTotal, 1)}</b>
          </div>
        ))}
      </div>
      {bins.length >= 2 ? (
        <div className="vp-chart-axis-row">
          <span>{fmt(minPrice)}</span>
          <span>{fmt((Number(minPrice) + Number(maxPrice)) / 2)}</span>
          <span>{fmt(maxPrice)}</span>
        </div>
      ) : null}
    </div>
  );
}

function VolumeProfilePage({ datasets, dataset, bars, volumeSource, isLoadingBars, isReadOnly, onSelectDataset, onSelectTimeframe }: Props) {
  const [activeTab, setActiveTab] = useState<PageTab>("overview");
  const [configTab, setConfigTab] = useState<ConfigTab>("tools");
  const [profileType, setProfileType] = useState<VolumeProfileType>("visible_range");
  const [session, setSession] = useState<Session>("london");
  const [valueAreaPercentage, setValueAreaPercentage] = useState(70);
  const [rowSizeTicks, setRowSizeTicks] = useState(4);
  const [customRowSize, setCustomRowSize] = useState(0.1);
  const [targetBins, setTargetBins] = useState(96);
  const [profileWidth, setProfileWidth] = useState(100);
  const [histogramOpacity, setHistogramOpacity] = useState(88);
  const [showProfile, setShowProfile] = useState(true);
  const [showVolumeLabels, setShowVolumeLabels] = useState(true);
  const [colorPalette, setColorPalette] = useState<ColorPalette>("classic");
  const [sourceMode, setSourceMode] = useState<"auto" | "real_volume" | "tick_volume">("auto");
  const [visibleRange, setVisibleRange] = useState<{ datasetId: string; start: number; end: number }>({
    datasetId: "",
    start: 0,
    end: 120,
  });
  const [fixedStart, setFixedStart] = useState("");
  const [fixedEnd, setFixedEnd] = useState("");
  const [anchorTime, setAnchorTime] = useState("");
  const [flags, setFlags] = useState<ProfileFlags>({
    poc: true,
    vah: true,
    val: true,
    hvn: true,
    lvn: true,
    developingPoc: false,
    developingValueArea: false,
    showValueArea: true,
  });
  const [configSaved, setConfigSaved] = useState(false);
  const [profileRevision, setProfileRevision] = useState(0);
  const [showTpo, setShowTpo] = useState(false);
  const [tpoBracketMinutes, setTpoBracketMinutes] = useState(30);
  const [compareDaily, setCompareDaily] = useState(true);
  const [compareWeekly, setCompareWeekly] = useState(true);
  const [compareMonthly, setCompareMonthly] = useState(false);
  const [notice, setNotice] = useState("");

  const timeframeOptions = useMemo(() => {
    const symbol = dataset?.symbol ?? "XAUUSD";
    const available = datasets.filter((item) => item.symbol === symbol);
    return ["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"].filter((timeframe) =>
      available.some((item) => item.timeframe.toUpperCase() === timeframe),
    );
  }, [datasets, dataset?.symbol]);

  const selectedSource = sourceMode === "auto" ? volumeSource : sourceMode;
  const normalizedBars = useMemo(() => normalizeVolumeBars(bars, selectedSource), [bars, selectedSource]);
  const effectiveVisibleRange = useMemo(
    () =>
      visibleRange.datasetId === (dataset?.id ?? "")
        ? { start: visibleRange.start, end: visibleRange.end }
        : { start: Math.max(0, normalizedBars.length - 120), end: normalizedBars.length },
    [visibleRange, dataset?.id, normalizedBars.length],
  );

  const profileOptions: BuildProfileOptions = useMemo(
    () => ({
      type: profileType,
      source: selectedSource,
      valueAreaPercentage,
      rowSizeTicks,
      customRowSize: rowSizeTicks === 0 ? customRowSize : null,
      targetBins,
      session,
      visibleRange: effectiveVisibleRange,
      fixedRange: fixedStart && fixedEnd ? { startTime: fixedStart, endTime: fixedEnd } : undefined,
      anchorTime: anchorTime || undefined,
      marketType:
        dataset?.symbol?.toUpperCase().startsWith("GC") || dataset?.symbol?.toUpperCase().startsWith("MGC")
          ? "futures"
          : dataset?.symbol?.toUpperCase().startsWith("XAU")
            ? "spot"
            : "unknown",
    }),
    [profileType, selectedSource, valueAreaPercentage, rowSizeTicks, customRowSize, targetBins, session, effectiveVisibleRange, fixedStart, fixedEnd, anchorTime, dataset?.symbol],
  );

  const profile = useMemo(() => {
    void profileRevision;
    return buildVolumeProfile(bars, profileOptions);
  }, [bars, profileOptions, profileRevision]);

  const latestNormalized = normalizedBars[normalizedBars.length - 1];
  const hasDevelopingBar = latestNormalized ? bars[latestNormalized.index]?.is_closed === false : false;
  const history = useMemo(
    () => buildDailyProfileHistory(bars, { source: selectedSource, valueAreaPercentage, rowSizeTicks, targetBins }, 30),
    [bars, selectedSource, valueAreaPercentage, rowSizeTicks, targetBins],
  );
  const tpo = useMemo(
    () => buildTPOProfile(bars, { source: selectedSource, rowSizeTicks, customRowSize: rowSizeTicks === 0 ? customRowSize : null, valueAreaPercentage, bracketMinutes: tpoBracketMinutes }),
    [bars, selectedSource, rowSizeTicks, customRowSize, valueAreaPercentage, tpoBracketMinutes],
  );
  const current = normalizedBars[normalizedBars.length - 1]?.close ?? null;
  const pricePosition =
    profile.poc === null || current === null
      ? "داده موجود نیست"
      : profile.valueArea && current > profile.valueArea.high
        ? "توزیع غالب صعودی · بالای Value Area"
        : profile.valueArea && current < profile.valueArea.low
          ? "توزیع غالب نزولی · پایین Value Area"
          : Math.abs(current - profile.poc) <= (profile.rowStep ?? 0) / 2
            ? "تعادل در نقطه کنترل (POC)"
            : current > profile.poc
              ? "تمایل خرید · بالاتر از POC"
              : "تمایل فروش · پایین‌تر از POC";

  const profileLabel = PROFILE_TYPES.find((item) => item.value === profileType)?.label ?? "پروفایل";
  const valueWidth = profile.valueArea ? profile.valueArea.high - profile.valueArea.low : null;
  const totalSessionVolume = profile.source === "unavailable" ? null : profile.totalVolume;
  const volumeAtPocShare = profile.totalVolume > 0 && profile.pocVolume !== null ? (profile.pocVolume / profile.totalVolume) * 100 : null;
  const daily = useMemo(() => buildVolumeProfile(bars, { type: "daily", source: selectedSource, valueAreaPercentage, rowSizeTicks, targetBins }), [bars, selectedSource, valueAreaPercentage, rowSizeTicks, targetBins]);
  const weekly = useMemo(() => buildVolumeProfile(bars, { type: "weekly", source: selectedSource, valueAreaPercentage, rowSizeTicks, targetBins }), [bars, selectedSource, valueAreaPercentage, rowSizeTicks, targetBins]);
  const monthly = useMemo(() => buildVolumeProfile(bars, { type: "monthly", source: selectedSource, valueAreaPercentage, rowSizeTicks, targetBins }), [bars, selectedSource, valueAreaPercentage, rowSizeTicks, targetBins]);
  const sessionProfiles = useMemo(
    () => SESSIONS.map((item) => ({ ...item, profile: buildVolumeProfile(bars, { type: "session", session: item.id, source: selectedSource, valueAreaPercentage, rowSizeTicks, targetBins }) })),
    [bars, selectedSource, valueAreaPercentage, rowSizeTicks, targetBins],
  );
  const compareRows = useMemo(
    () =>
      compareVolumeProfiles([
        ...(compareDaily ? [{ label: "روزانه", result: daily }] : []),
        ...(compareWeekly ? [{ label: "هفتگی", result: weekly }] : []),
        ...(compareMonthly ? [{ label: "ماهانه", result: monthly }] : []),
      ]),
    [compareDaily, compareWeekly, compareMonthly, daily, weekly, monthly],
  );

  const toggleFlag = (key: keyof ProfileFlags, value: boolean) => setFlags((currentFlags) => ({ ...currentFlags, [key]: value }));
  const applySettings = () => {
    setProfileRevision((value) => value + 1);
    setConfigSaved(true);
    setNotice("تنظیمات پروفایل اعمال شد.");
    window.setTimeout(() => setNotice(""), 2800);
  };
  const resetSettings = () => {
    setValueAreaPercentage(70);
    setRowSizeTicks(4);
    setTargetBins(96);
    setProfileWidth(100);
    setHistogramOpacity(88);
    setShowVolumeLabels(true);
    setColorPalette("classic");
    setFlags({ poc: true, vah: true, val: true, hvn: true, lvn: true, developingPoc: false, developingValueArea: false, showValueArea: true });
    setNotice("تنظیمات به مقادیر پیش‌فرض بازگشت.");
    window.setTimeout(() => setNotice(""), 2800);
  };
  const selectProfileType = (value: VolumeProfileType) => {
    setProfileType(value);
    setActiveTab("overview");
  };
  // Keep the chart's index domain identical to the engine's sorted, validated OHLC domain.
  const visibleChartBars = useMemo(() => normalizedBars.map((bar) => bars[bar.index]).filter((bar): bar is MarketBar => Boolean(bar)), [normalizedBars, bars]);

  const strengthValue = profile.valueArea?.percentage ?? valueAreaPercentage;
  const strengthLabel = strengthValue >= 72 ? "بسیار قوی" : strengthValue >= 60 ? "متعادل" : "ضعیف";

  const profileSummary = (
    <div className="vp-card vp-profile-summary vp-glass-card">
      <CardTitle title="خلاصه پروفایل" detail={profileLabel} />
      <div className="vp-summary-levels">
        <div>
          <span>VPOC</span>
          <b>{fmt(profile.poc)}</b>
        </div>
        <div>
          <span>VAH</span>
          <b>{fmt(profile.valueArea?.high)}</b>
        </div>
        <div>
          <span>VAL</span>
          <b>{fmt(profile.valueArea?.low)}</b>
        </div>
      </div>
      <div className={`vp-summary-status ${profile.pricePosition.includes("above") ? "is-bullish" : profile.pricePosition.includes("below") ? "is-bearish" : "is-neutral"}`}>
        <span className={profile.pricePosition.includes("above") ? "is-bullish" : profile.pricePosition.includes("below") ? "is-bearish" : "is-neutral"} />
        <strong>{pricePosition}</strong>
      </div>
      <div className="vp-summary-meta">
        <small className="vp-source-note">{profile.sourceLabel}</small>
        <small className="vp-source-note">تفکیک خرید و فروش: در منبع فعلی موجود نیست</small>
      </div>
    </div>
  );

  const lowerOverview = (
    <div className="vp-lower-grid">
      <section className="vp-card vp-glass-card vp-history-card">
        <CardTitle title="مهاجرت POC در تاریخ" detail="روزانه · ۳۰ دوره اخیر" />
        <MiniAreaChart values={history.map((item) => item.poc)} color="#22D3EE" />
        <div className="vp-chart-axis-row">
          <span>{history[0]?.date ?? "—"}</span>
          <span>{history[history.length - 1]?.date ?? "—"}</span>
        </div>
      </section>
      <section className="vp-card vp-glass-card">
        <CardTitle title="مناطق کلیدی حجم" detail="گره‌های HVN / LVN" />
        <div className="vp-level-table">
          <div className="vp-table-head">
            <span>نوع</span>
            <span>قیمت</span>
            <span>حجم نسبی</span>
          </div>
          {[...profile.hvn.slice(0, 2), ...profile.lvn.slice(0, 2)].map((node) => (
            <div className="vp-table-row" key={`${node.type}-${node.binIndex}`}>
              <span>
                <i className={node.type === "hvn" ? "is-hvn" : "is-lvn"} />
                {node.type === "hvn" ? "HVN" : "LVN"}
              </span>
              <b>{fmt(node.price)}</b>
              <span>{percent(node.relativeVolume * 100, 0)}</span>
            </div>
          ))}
          {!profile.hvn.length && !profile.lvn.length ? <div className="vp-empty-inline">گره حجمی کافی شناسایی نشد.</div> : null}
        </div>
      </section>
      <section className="vp-card vp-glass-card">
        <CardTitle title="توزیع حجم بر اساس قیمت" detail="سطوح پرتراکم" />
        <VolumeDistributionBars profile={profile} />
      </section>
      {profileSummary}
    </div>
  );

  const renderTabContent = () => {
    if (activeTab === "overview") return lowerOverview;
    if (activeTab === "distribution")
      return (
        <div className="vp-tab-detail-grid">
          <section className="vp-card vp-glass-card">
            <CardTitle title="توزیع کامل حجم در قیمت" detail={`${fmtFa(profile.bins.length)} ردیف قیمت · ${profile.sourceLabel}`} />
            <VolumeDistributionBars profile={profile} />
          </section>
          <section className="vp-card vp-glass-card">
            <CardTitle title="جدول Volume at Price" />
            <div className="vp-level-table vp-bin-table">
              <div className="vp-table-head">
                <span>قیمت</span>
                <span>حجم</span>
                <span>سهم کل</span>
                <span>گره</span>
              </div>
              {profile.bins
                .slice()
                .sort((a, b) => b.price - a.price)
                .slice(0, 24)
                .map((bin) => (
                  <div className="vp-table-row" key={bin.index}>
                    <b>{fmt(bin.price)}</b>
                    <span>{compact(bin.volume)}</span>
                    <span>{percent(bin.percentageOfTotal, 1)}</span>
                    <span>{bin.nodeType === "hvn" ? "HVN" : bin.nodeType === "lvn" ? "LVN" : "—"}</span>
                  </div>
                ))}
            </div>
          </section>
        </div>
      );
    if (activeTab === "profiles")
      return (
        <div className="vp-profile-comparison-grid">
          {sessionProfiles.map((item) => (
            <section className="vp-card vp-glass-card" key={item.id}>
              <CardTitle title={`پروفایل ${item.label}`} detail={item.time} />
              <div className="vp-profile-kpis">
                <div>
                  <small>حجم کل</small>
                  <b>{item.profile.source === "unavailable" ? "—" : compact(item.profile.totalVolume)}</b>
                </div>
                <div>
                  <small>POC</small>
                  <b>{fmt(item.profile.poc)}</b>
                </div>
                <div>
                  <small>VAH / VAL</small>
                  <b>
                    {fmt(item.profile.valueArea?.high)} / {fmt(item.profile.valueArea?.low)}
                  </b>
                </div>
              </div>
              <VolumeDistributionBars profile={item.profile} />
              <small className="vp-source-note">{item.profile.sourceLabel}</small>
            </section>
          ))}
        </div>
      );
    if (activeTab === "levels")
      return (
        <div className="vp-tab-detail-grid">
          <section className="vp-card vp-glass-card">
            <CardTitle title="سطوح ارزش و نقدینگی" detail="سطوح استخراج‌شده از پروفایل فعلی" />
            <div className="vp-key-level-list">
              <div className="is-poc">
                <span>نقطه کنترل حجم · POC</span>
                <strong>{fmt(profile.poc)}</strong>
                <small>حجم ردیف: {compact(profile.pocVolume)}</small>
              </div>
              <div className="is-vah">
                <span>سقف محدوده ارزش · VAH</span>
                <strong>{fmt(profile.valueArea?.high)}</strong>
                <small>درصد هدف: {fmtFa(valueAreaPercentage)}٪</small>
              </div>
              <div className="is-val">
                <span>کف محدوده ارزش · VAL</span>
                <strong>{fmt(profile.valueArea?.low)}</strong>
                <small>عرض محدوده: {fmt(valueWidth)}</small>
              </div>
            </div>
          </section>
          <section className="vp-card vp-glass-card">
            <CardTitle title="گره‌های حجم بالا و پایین" />
            <div className="vp-node-columns">
              <div>
                <h4>گره‌های حجم بالا · HVN</h4>
                {profile.hvn.map((node) => (
                  <p key={node.binIndex}>
                    <b>{fmt(node.price)}</b>
                    <span>{percent(node.relativeVolume * 100)}</span>
                  </p>
                ))}
                {!profile.hvn.length ? <small>موردی شناسایی نشد.</small> : null}
              </div>
              <div>
                <h4>گره‌های حجم پایین · LVN</h4>
                {profile.lvn.map((node) => (
                  <p key={node.binIndex}>
                    <b>{fmt(node.price)}</b>
                    <span>{percent(node.relativeVolume * 100)}</span>
                  </p>
                ))}
                {!profile.lvn.length ? <small>موردی شناسایی نشد.</small> : null}
              </div>
            </div>
          </section>
        </div>
      );
    if (activeTab === "history")
      return (
        <div className="vp-history-detail">
          <section className="vp-card vp-glass-card">
            <CardTitle title="تغییرات تاریخی POC / VAH / VAL" detail="پروفایل روزانه؛ هر نقطه از همان روز محاسبه شده است" />
            <div className="vp-history-legend">
              <span><i className="poc" /> POC</span>
              <span><i className="vah" /> VAH</span>
              <span><i className="val" /> VAL</span>
            </div>
            <MiniAreaChart values={history.map((item) => item.poc)} color="#FFB547" />
            <div className="vp-migration-table">
              {history
                .slice(-15)
                .reverse()
                .map((item) => (
                  <div key={item.date}>
                    <span>{new Date(`${item.date}T00:00:00Z`).toLocaleDateString("fa-IR", { timeZone: "UTC" })}</span>
                    <b>{fmt(item.poc)}</b>
                    <span>{fmt(item.vah)}</span>
                    <span>{fmt(item.val)}</span>
                  </div>
                ))}
            </div>
          </section>
        </div>
      );
    if (activeTab === "comparison")
      return (
        <div className="vp-comparison-detail">
          <section className="vp-card vp-glass-card">
            <CardTitle title="مقایسه پروفایل روزانه، هفتگی و ماهانه" detail="اعداد از Dataset انتخاب‌شده محاسبه می‌شوند" />
            <div className="vp-compare-selects">
              <Toggle label="روزانه" checked={compareDaily} onChange={setCompareDaily} />
              <Toggle label="هفتگی" checked={compareWeekly} onChange={setCompareWeekly} />
              <Toggle label="ماهانه" checked={compareMonthly} onChange={setCompareMonthly} />
            </div>
            <div className="vp-compare-table">
              <div>
                <b>پروفایل</b>
                <b>POC</b>
                <b>VAH</b>
                <b>VAL</b>
                <b>تمرکز ۳ ردیف برتر</b>
              </div>
              {compareRows.map((row) => (
                <div key={row.label}>
                  <span>{row.label}</span>
                  <b>{fmt(row.poc)}</b>
                  <span>{fmt(row.vah)}</span>
                  <span>{fmt(row.val)}</span>
                  <span>{percent(row.concentration)}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="vp-card vp-glass-card">
            <CardTitle title="مقایسه جلسات معاملاتی" />
            <div className="vp-session-compare">
              {sessionProfiles.map((item) => (
                <div key={item.id}>
                  <span style={{ color: item.color }}>{item.label}</span>
                  <b>{fmt(item.profile.poc)}</b>
                  <small>{item.profile.source === "unavailable" ? "—" : compact(item.profile.totalVolume)}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      );
    return (
      <div className="vp-settings-workspace">
        <section className="vp-card vp-glass-card">
          <CardTitle title="تنظیمات محاسبات پروفایل" />
          <div className="vp-settings-grid">
            <label>
              درصد Value Area
              <select value={valueAreaPercentage} onChange={(event) => setValueAreaPercentage(Number(event.target.value))}>
                {[50, 68, 70, 75, 80].map((value) => (
                  <option value={value} key={value}>
                    {fmtFa(value)}٪
                  </option>
                ))}
              </select>
            </label>
            <label>
              اندازه ردیف
              <select value={rowSizeTicks} onChange={(event) => setRowSizeTicks(Number(event.target.value))}>
                <option value={1}>۱ تیک</option>
                <option value={2}>۲ تیک</option>
                <option value={4}>۴ تیک</option>
                <option value={8}>۸ تیک</option>
                <option value={0}>سفارشی</option>
              </select>
            </label>
            {rowSizeTicks === 0 ? (
              <label>
                اندازه سفارشی
                <input type="number" min="0.00001" step="0.01" value={customRowSize} onChange={(event) => setCustomRowSize(Math.max(0.00001, Number(event.target.value)))} />
              </label>
            ) : null}
            <label>
              تعداد ردیف‌ها
              <input type="number" min="24" max="180" value={targetBins} onChange={(event) => setTargetBins(Math.max(24, Math.min(180, Number(event.target.value))))} />
            </label>
            <label>
              عرض Histogram
              <input type="range" min="55" max="140" value={profileWidth} onChange={(event) => setProfileWidth(Number(event.target.value))} />
              <small>{fmtFa(profileWidth)}٪</small>
            </label>
            <label>
              شفافیت Histogram
              <input type="range" min="25" max="100" value={histogramOpacity} onChange={(event) => setHistogramOpacity(Number(event.target.value))} />
              <small>{fmtFa(histogramOpacity)}٪</small>
            </label>
          </div>
        </section>
        <section className="vp-card vp-glass-card">
          <CardTitle title="لایه‌های قابل نمایش" />
          <div className="vp-settings-toggles">
            <Toggle label="نمایش POC" checked={flags.poc} onChange={(value) => toggleFlag("poc", value)} />
            <Toggle label="نمایش VAH" checked={flags.vah} onChange={(value) => toggleFlag("vah", value)} />
            <Toggle label="نمایش VAL" checked={flags.val} onChange={(value) => toggleFlag("val", value)} />
            <Toggle label="نمایش Value Area" checked={flags.showValueArea} onChange={(value) => toggleFlag("showValueArea", value)} />
            <Toggle label="نمایش HVN" checked={flags.hvn} onChange={(value) => toggleFlag("hvn", value)} />
            <Toggle label="نمایش LVN" checked={flags.lvn} onChange={(value) => toggleFlag("lvn", value)} />
          </div>
        </section>
      </div>
    );
  };

  return (
    <div className="vp-page" dir="rtl" data-read-only={isReadOnly ? "true" : "false"}>
      <div className="vp-page-toolbar vp-glass-card">
        <div className="vp-page-context">
          <span className="vp-breadcrumb-dot" />
          <div>
            <strong>پروفایل حجم</strong>
            <small>تحلیل توزیع معاملات بر اساس محور قیمت</small>
          </div>
        </div>
        <div className="vp-page-nav" role="tablist" aria-label="بخش‌های پروفایل حجم">
          {NAV_ITEMS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={activeTab === item.id} className={activeTab === item.id ? "is-active" : ""} onClick={() => setActiveTab(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="vp-primary-button"
          onClick={() => {
            setConfigTab("settings");
            setActiveTab("settings");
          }}
        >
          <VpIcon name="bars" size={15} /> تحلیل پروفایل +
        </button>
      </div>

      <div className="vp-kpi-grid">
        <section className="vp-kpi-card vp-kpi-poc">
          <div className="vp-kpi-icon">
            <VpIcon name="target" size={24} />
          </div>
          <div className="vp-kpi-content">
            <span>نقطه کنترل حجم · POC</span>
            <strong>{fmt(profile.poc)}</strong>
            <small className="is-accent-purple">سهم از کل حجم: {percent(volumeAtPocShare)}</small>
          </div>
          <MiniSparkline values={history.map((item) => item.poc)} color="#A855F7" />
        </section>

        <section className="vp-kpi-card vp-kpi-value">
          <div className="vp-kpi-icon">
            <VpIcon name="layers" size={24} />
          </div>
          <div className="vp-kpi-content">
            <span>محدوده ارزش · VAH / VAL</span>
            <strong>
              {fmt(profile.valueArea?.low)} – {fmt(profile.valueArea?.high)}
            </strong>
            <small className="is-accent-cyan">عرض محدوده: {fmt(valueWidth)}</small>
          </div>
          <MiniSparkline values={profile.bins.slice(-24).map((bin) => bin.volume)} color="#38BDF8" />
        </section>

        <section className="vp-kpi-card vp-kpi-shape">
          <div className="vp-kpi-icon">
            <VpIcon name="activity" size={24} />
          </div>
          <div className="vp-kpi-content">
            <span>ساختار توزیع حجم</span>
            <strong>{profile.shapeLabel}</strong>
            <small className="is-accent-green">
              {fmtFa(profile.hvn.length)} HVN · {fmtFa(profile.lvn.length)} LVN
            </small>
          </div>
          <MiniSparkline values={profile.bins.slice(-24).map((bin) => bin.volume)} color="#00D8A4" />
        </section>

        <section className="vp-kpi-card vp-kpi-total">
          <div className="vp-kpi-icon">
            <VpIcon name="database" size={24} />
          </div>
          <div className="vp-kpi-content">
            <span>حجم کل پروفایل</span>
            <strong>{compact(totalSessionVolume)}</strong>
            <small className="is-accent-blue">
              {fmtFa(profile.validVolumeBars)} کندل · {profile.source === "unavailable" ? "بدون حجم" : profile.source === "real_volume" ? "حجم واقعی" : "تیک بروکر"}
            </small>
          </div>
          <MiniSparkline values={normalizedBars.slice(-24).map((bar) => bar.volume ?? 0)} color="#3B82F6" />
        </section>
      </div>

      <div className="vp-main-grid">
        <div className="vp-main-left">
          <div className="vp-chart-toolbar vp-glass-card">
            <div className="vp-chart-tool-leading">
              <span className="vp-live-dot" />
              <strong>{dataset?.symbol ?? "XAUUSD"}</strong>
              <small>{dataset?.name ?? "Dataset انتخاب‌شده"}</small>
            </div>
            <div className="vp-timeframes" aria-label="انتخاب تایم‌فریم">
              {["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"].map((tf) => (
                <button
                  key={tf}
                  type="button"
                  className={dataset?.timeframe.toUpperCase() === tf ? "is-active" : ""}
                  disabled={!timeframeOptions.includes(tf)}
                  onClick={() => onSelectTimeframe(tf)}
                  title={timeframeOptions.includes(tf) ? `تغییر به ${tf}` : `Dataset تایم‌فریم ${tf} در دسترس نیست`}
                >
                  {tf.replace("M", "m").replace("H", "h").replace("D", "D").replace("W", "W")}
                </button>
              ))}
            </div>
            <label className="vp-dataset-select">
              <span>مجموعه‌داده</span>
              <select value={dataset?.id ?? ""} onChange={(event) => onSelectDataset(event.target.value)} disabled={!datasets.length}>
                {datasets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.symbol} · {item.timeframe} · {item.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="vp-secondary-button"
              onClick={() => {
                setActiveTab("settings");
                setConfigTab("settings");
              }}
            >
              <VpIcon name="settings" size={14} /> تنظیمات نمودار
            </button>
          </div>

          {isLoadingBars ? (
            <div className="vp-state-card vp-glass-card">
              <span className="vp-loading-ring" />
              <strong>در حال دریافت داده‌های بازار…</strong>
            </div>
          ) : bars.length ? (
            <VolumeProfileChart
              key={`${dataset?.id ?? "none"}-${bars.length}`}
              bars={visibleChartBars}
              profile={profile}
              flags={flags}
              profileWidth={profileWidth}
              histogramOpacity={histogramOpacity}
              showProfile={showProfile}
              showVolumeLabels={showVolumeLabels}
              colorPalette={colorPalette}
              currentPrice={current}
              symbol={dataset?.symbol ?? "XAUUSD"}
              timeframe={dataset?.timeframe ?? "M1"}
              onToggleFlag={toggleFlag}
              onToggleLabels={setShowVolumeLabels}
              onVisibleRangeChange={(start, end) => setVisibleRange({ datasetId: dataset?.id ?? "", start, end })}
              onResetView={() => setVisibleRange({ datasetId: dataset?.id ?? "", start: Math.max(0, normalizedBars.length - 120), end: normalizedBars.length })}
            />
          ) : (
            <div className="vp-state-card vp-glass-card">
              <VpIcon name="database" size={30} />
              <strong>داده‌ای برای محاسبه پروفایل حجم وجود ندارد</strong>
              <span>از بالای صفحه یک Dataset معتبر انتخاب یا داده تاریخی وارد کنید.</span>
            </div>
          )}

          {profile.source !== "unavailable" ? (
            <div className={`vp-provenance-banner ${profile.source === "tick_volume" ? "is-warning" : "is-info"}`}>
              <VpIcon name="info" size={15} />
              <span>{profile.sourceLabel}</span>
              <b>{profile.marketType === "futures" ? "بازار آتی" : profile.marketType === "spot" ? "بازار نقدی" : "نوع بازار نامشخص"}</b>
            </div>
          ) : (
            <div className="vp-provenance-banner is-warning">
              <VpIcon name="alert" size={15} />
              <span>در Dataset انتخاب‌شده حجم واقعی یا تیک قابل استفاده موجود نیست؛ پروفایل ساخته نشده است.</span>
            </div>
          )}

          {notice ? (
            <div className="vp-inline-notice" role="status">
              {notice}
            </div>
          ) : null}

          {renderTabContent()}
        </div>

        <aside className="vp-config-rail">
          <section className="vp-config-panel vp-glass-card">
            <div className="vp-config-tabs" role="tablist" aria-label="تنظیمات پروفایل">
              <button type="button" role="tab" aria-selected={configTab === "tools"} className={configTab === "tools" ? "is-active" : ""} onClick={() => setConfigTab("tools")}>
                ابزارها
              </button>
              <button type="button" role="tab" aria-selected={configTab === "settings"} className={configTab === "settings" ? "is-active" : ""} onClick={() => setConfigTab("settings")}>
                تنظیمات
              </button>
              <button type="button" role="tab" aria-selected={configTab === "profiles"} className={configTab === "profiles" ? "is-active" : ""} onClick={() => setConfigTab("profiles")}>
                پروفایل‌ها
              </button>
            </div>

            {configTab === "tools" ? (
              <div className="vp-config-body">
                <Toggle label="پروفایل حجمی" checked={showProfile} onChange={setShowProfile} />

                <div className="vp-config-section">
                  <div className="vp-config-label-row">
                    <span>نوع پروفایل</span>
                  </div>
                  <div className="vp-quick-pills">
                    {[
                      { value: "visible_range" as const, label: "نمای فعال" },
                      { value: "session" as const, label: "سشن" },
                      { value: "daily" as const, label: "روزانه" },
                    ].map((quick) => (
                      <button
                        key={quick.value}
                        type="button"
                        className={profileType === quick.value ? "is-active" : ""}
                        onClick={() => selectProfileType(quick.value)}
                      >
                        {quick.label}
                      </button>
                    ))}
                  </div>
                  <label>
                    <select aria-label="نوع پروفایل" value={profileType} onChange={(event) => selectProfileType(event.target.value as VolumeProfileType)}>
                      {PROFILE_TYPES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <small>{PROFILE_TYPES.find((item) => item.value === profileType)?.description}</small>
                </div>

                {profileType === "session" ? (
                  <div className="vp-config-section">
                    <label>
                      جلسه معاملاتی
                      <select value={session} onChange={(event) => setSession(event.target.value as Session)}>
                        {SESSIONS.map((item) => (
                          <option value={item.id} key={item.id}>
                            {item.label} · {item.time}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}

                {profileType === "fixed_range" || profileType === "composite" ? (
                  <div className="vp-config-section vp-date-fields">
                    <label>
                      شروع بازه
                      <input type="datetime-local" value={fixedStart} onChange={(event) => setFixedStart(event.target.value)} />
                    </label>
                    <label>
                      پایان بازه
                      <input type="datetime-local" value={fixedEnd} onChange={(event) => setFixedEnd(event.target.value)} />
                    </label>
                  </div>
                ) : null}

                {profileType === "anchored" ? (
                  <div className="vp-config-section">
                    <label>
                      زمان لنگر
                      <input type="datetime-local" value={anchorTime} onChange={(event) => setAnchorTime(event.target.value)} />
                    </label>
                  </div>
                ) : null}

                <div className="vp-config-section">
                  <label>
                    محاسبه بر اساس
                    <select value={sourceMode} onChange={(event) => setSourceMode(event.target.value as typeof sourceMode)}>
                      <option value="auto">منبع پیش‌فرض Dataset</option>
                      <option value="real_volume" disabled={!bars.some((bar) => Number(bar.real_volume) > 0)}>
                        حجم گزارش‌شده بروکر
                      </option>
                      <option value="tick_volume" disabled={!bars.some((bar) => Number(bar.tick_volume) > 0)}>
                        حجم تیک بروکر
                      </option>
                    </select>
                  </label>
                </div>

                <div className="vp-config-section vp-config-inline">
                  <label>
                    اندازه ردیف
                    <select value={rowSizeTicks} onChange={(event) => setRowSizeTicks(Number(event.target.value))}>
                      <option value={1}>۱ تیک</option>
                      <option value={2}>۲ تیک</option>
                      <option value={4}>۴ تیک</option>
                      <option value={8}>۸ تیک</option>
                      <option value={0}>سفارشی</option>
                    </select>
                  </label>
                  <label>
                    تعداد سطوح
                    <input type="number" min="24" max="180" value={targetBins} onChange={(event) => setTargetBins(Math.max(24, Math.min(180, Number(event.target.value))))} />
                  </label>
                </div>

                {rowSizeTicks === 0 ? (
                  <div className="vp-config-section">
                    <label>
                      اندازه سفارشی قیمت
                      <input type="number" min="0.00001" step="0.01" value={customRowSize} onChange={(event) => setCustomRowSize(Math.max(0.00001, Number(event.target.value)))} />
                    </label>
                  </div>
                ) : null}

                <div className="vp-config-section">
                  <div className="vp-config-label-row">
                    <span>رنگ‌بندی</span>
                    <small>{colorPalette === "spectrum" ? "طیف حرارتی" : colorPalette === "violet" ? "بنفش-آبی" : "کلاسیک"}</small>
                  </div>
                  <div className="vp-spectrum-picker" role="group" aria-label="انتخاب طیف رنگی پروفایل">
                    <button
                      type="button"
                      className={`vp-swatch vp-swatch-classic${colorPalette === "classic" ? " is-active" : ""}`}
                      onClick={() => setColorPalette("classic")}
                      title="آبی فیروزه‌ای کلاسیک"
                      aria-label="طیف آبی فیروزه‌ای"
                    />
                    <button
                      type="button"
                      className={`vp-swatch vp-swatch-spectrum${colorPalette === "spectrum" ? " is-active" : ""}`}
                      onClick={() => setColorPalette("spectrum")}
                      title="طیف حرارتی کامل"
                      aria-label="طیف حرارتی کامل"
                    />
                    <button
                      type="button"
                      className={`vp-swatch vp-swatch-violet${colorPalette === "violet" ? " is-active" : ""}`}
                      onClick={() => setColorPalette("violet")}
                      title="طیف بنفش نئون"
                      aria-label="طیف بنفش نئون"
                    />
                  </div>
                </div>

                <div className="vp-config-section">
                  <div className="vp-config-label-row">
                    <label htmlFor="vp-value-area">درصد محدوده ارزش</label>
                    <strong>{fmtFa(valueAreaPercentage)}٪</strong>
                  </div>
                  <input id="vp-value-area" type="range" min="50" max="90" step="1" value={valueAreaPercentage} onChange={(event) => setValueAreaPercentage(Number(event.target.value))} />
                </div>

                <div className="vp-config-toggles">
                  <Toggle label="POC (قیمت تعادلی)" checked={flags.poc} onChange={(value) => toggleFlag("poc", value)} />
                  <Toggle label="Value Area" checked={flags.showValueArea} onChange={(value) => toggleFlag("showValueArea", value)} />
                  <Toggle
                    label="نمایش VAH / VAL"
                    checked={flags.vah && flags.val}
                    onChange={(value) => {
                      toggleFlag("vah", value);
                      toggleFlag("val", value);
                    }}
                  />
                  <Toggle
                    label="مناطق حجم بالا (HVN / LVN)"
                    checked={flags.hvn && flags.lvn}
                    onChange={(value) => {
                      toggleFlag("hvn", value);
                      toggleFlag("lvn", value);
                    }}
                  />
                </div>

                <button type="button" className="vp-apply-button" onClick={applySettings}>
                  <VpIcon name="check" size={15} /> اعمال تنظیمات
                </button>
                <button type="button" className="vp-reset-button" onClick={resetSettings}>
                  بازنشانی پیش‌فرض‌ها
                </button>
              </div>
            ) : configTab === "settings" ? (
              <div className="vp-config-body">
                <div className="vp-config-section">
                  <div className="vp-config-label-row">
                    <label htmlFor="vp-profile-width">عرض پروفایل</label>
                    <strong>{fmtFa(profileWidth)}٪</strong>
                  </div>
                  <input id="vp-profile-width" type="range" min="55" max="140" value={profileWidth} onChange={(event) => setProfileWidth(Number(event.target.value))} />
                </div>
                <div className="vp-config-section">
                  <div className="vp-config-label-row">
                    <label htmlFor="vp-hist-opacity">شفافیت Histogram</label>
                    <strong>{fmtFa(histogramOpacity)}٪</strong>
                  </div>
                  <input id="vp-hist-opacity" type="range" min="25" max="100" value={histogramOpacity} onChange={(event) => setHistogramOpacity(Number(event.target.value))} />
                </div>
                <div className="vp-config-section">
                  <label>
                    تعداد Bin هدف
                    <input type="number" min="24" max="180" value={targetBins} onChange={(event) => setTargetBins(Math.max(24, Math.min(180, Number(event.target.value))))} />
                  </label>
                </div>
                <div className="vp-config-toggles">
                  <Toggle label="POC در حال توسعه" checked={flags.developingPoc} disabled={!hasDevelopingBar} onChange={(value) => toggleFlag("developingPoc", value)} />
                  <Toggle label="Value Area در حال توسعه" checked={flags.developingValueArea} disabled={!hasDevelopingBar} onChange={(value) => toggleFlag("developingValueArea", value)} />
                  <Toggle label="نمایش برچسب‌های قیمتی" checked={showVolumeLabels} onChange={setShowVolumeLabels} />
                  <Toggle label="نمایش TPO" checked={showTpo} onChange={setShowTpo} />
                </div>
                <button type="button" className="vp-apply-button" onClick={applySettings}>
                  <VpIcon name="check" size={15} /> ذخیره تنظیمات نمایش
                </button>
              </div>
            ) : (
              <div className="vp-config-body">
                <div className="vp-saved-profile-list">
                  {PROFILE_TYPES.map((item) => (
                    <button type="button" key={item.value} className={profileType === item.value ? "is-active" : ""} onClick={() => selectProfileType(item.value)}>
                      <span>{item.label}</span>
                      <VpIcon name="chevron" size={14} />
                    </button>
                  ))}
                </div>
                <p className="vp-config-footnote">پروفایل انتخاب‌شده از Dataset فعلی محاسبه می‌شود. برای ترکیب چند پروفایل، تب مقایسه را باز کنید.</p>
              </div>
            )}
          </section>

          <section className="vp-quality-card vp-glass-card">
            <CardTitle title="سهم حجم در محدوده ارزش" detail="قدرت حجم و تمرکز" />
            <CircularMetric value={strengthValue} label="هدف Value Area" strengthLabel={strengthLabel} />
            <div className="vp-quality-foot">
              <span>حجم داخل VA</span>
              <b>{percent(profile.valueArea?.percentage, 1)}</b>
            </div>
            <div className="vp-quality-foot">
              <span>تمرکز سه ردیف برتر</span>
              <b>{percent(profile.concentration, 1)}</b>
            </div>
          </section>
        </aside>
      </div>

      {showTpo ? (
        <section className="vp-tpo-panel vp-glass-card">
          <div>
            <div>
              <h3>پروفایل زمانی بازار · TPO</h3>
              <small>هر بازه زمانی برای هر سطح قیمت فقط یک‌بار شمرده می‌شود؛ مستقل از حجم معاملات.</small>
            </div>
            <div className="vp-tpo-actions">
              <label>
                طول بازه
                <select value={tpoBracketMinutes} onChange={(event) => setTpoBracketMinutes(Number(event.target.value))}>
                  <option value={15}>۱۵ دقیقه</option>
                  <option value={30}>۳۰ دقیقه</option>
                  <option value={60}>۱ ساعت</option>
                  <option value={120}>۲ ساعت</option>
                </select>
              </label>
              <button type="button" onClick={() => setShowTpo(false)}>
                بستن
              </button>
            </div>
          </div>
          <div className="vp-tpo-values">
            <span>
              ‏TPO POC <b>{fmt(tpo.poc)}</b>
            </span>
            <span>
              ‏TPO VAH <b>{fmt(tpo.vah)}</b>
            </span>
            <span>
              ‏TPO VAL <b>{fmt(tpo.val)}</b>
            </span>
            <span>
              تعداد TPO <b>{fmtFa(tpo.totalTpo)}</b>
            </span>
          </div>
        </section>
      ) : null}
      {configSaved ? (
        <span className="vp-saved-state" aria-live="polite">
          تنظیمات پروفایل اعمال شده است
        </span>
      ) : null}
    </div>
  );
}

export { VolumeProfilePage };
